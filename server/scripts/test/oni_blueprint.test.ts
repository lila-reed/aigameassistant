/** Offline tests for Oni blueprint validation, repetition, and projection. */
import { blueprintResult, presentBlueprint } from '../ai_game_helper/lila_oni_mcp/blueprint_library.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBlueprint, projectBlueprint, repeatBlueprint } from '../ai_game_helper/lila_oni_mcp/blueprint.js';

/** Create a small valid blueprint used as the test fixture. */
function fixture(): Record<string, unknown> {
  return {
    format: 'oni.blueprint.v1',
    size: [4, 3],
    notes: { title: 'Test', function: '', construction: '', startup: '', remarks: '' },
    items: [
      { kind: 'matter', x: 0, y: 0, element: 'Water', massKg: 1, temperatureK: 300, disease: 'FoodPoisoning', diseaseCount: 0 },
      { kind: 'building', x: 1, y: 1, prefab: 'Battery', layer: 'Building', materials: ['Copper'], footprint: [[0, 0], [1, 0]], orientation: 'Right', connections: 1, ports: [{ x: 0, y: 0, medium: 'power', direction: 'input' }], settings: { capacity: 100 }, state: 'active', contents: [{ element: 'Water', massKg: 0.5, temperatureK: 290 }] },
    ],
    markers: [{ number: 4, x: 3, y: 2, note: 'end' }],
  };
}

/** Assert that a callback throws a validation error. */
function invalid(callback: () => unknown, pattern?: RegExp): void {
  assert.throws(callback, pattern ?? /Invalid blueprint/);
}

test('parses a valid JSON string and returns normalized blueprint data', () => {
  const blueprint = parseBlueprint(JSON.stringify(fixture()));
  assert.equal(blueprint.format, 'oni.blueprint.v1');
  assert.deepEqual(blueprint.size, [4, 3]);
  assert.equal(blueprint.items.length, 2);
  assert.equal(blueprint.markers[0].number, 4);
  assert.deepEqual(blueprint.items[1].kind === 'building' ? blueprint.items[1].footprint : [], [[0, 0], [1, 0]]);
});

test('rejects malformed root fields, dimensions, and coordinate values', () => {
  const wrongFormat = fixture(); wrongFormat.format = 'other';
  invalid(() => parseBlueprint(wrongFormat), /format/);
  for (const size of [[0, 1], [513, 1], [1.5, 2], [1]]) {
    const data = fixture(); data.size = size;
    invalid(() => parseBlueprint(data), /size/);
  }
  for (const coordinate of [-1, 4, 1.2, '1']) {
    const data = fixture(); (data.items as Record<string, unknown>[])[0].x = coordinate;
    invalid(() => parseBlueprint(data), /items\[0\]\.x/);
  }
  invalid(() => parseBlueprint('{'), /invalid JSON/);
  invalid(() => parseBlueprint(' '.repeat(1_048_577)), /exceeds/);
});

test('rejects missing notes, overlong strings, invalid matter, and invalid nested contents', () => {
  const noNotes = fixture(); delete noNotes.notes;
  invalid(() => parseBlueprint(noNotes), /notes/);
  const longTitle = fixture(); (longTitle.notes as Record<string, unknown>).title = 'x'.repeat(81);
  invalid(() => parseBlueprint(longTitle), /notes\.title/);
  const negativeMass = fixture(); (negativeMass.items as Record<string, unknown>[])[0].massKg = -1;
  invalid(() => parseBlueprint(negativeMass), /massKg/);
  const badContent = fixture(); (((badContent.items as Record<string, unknown>[])[1].contents as Record<string, unknown>[])[0]).temperatureK = Number.NaN;
  invalid(() => parseBlueprint(badContent), /temperatureK/);
});

test('rejects item and marker limits, out-of-bounds footprints, and duplicate anchors or marker numbers', () => {
  const duplicateAnchor = fixture();
  (duplicateAnchor.items as unknown[]).push({ kind: 'wall', x: 1, y: 1, prefab: 'Tile', layer: 'Building', materials: [], footprint: [[0, 0]] });
  invalid(() => parseBlueprint(duplicateAnchor), /duplicate structure/);
  const badFootprint = fixture();
  ((badFootprint.items as Record<string, unknown>[])[1].footprint as number[][])[1] = [3, 0];
  invalid(() => parseBlueprint(badFootprint), /outside blueprint bounds/);
  const duplicateMarker = fixture();
  (duplicateMarker.markers as unknown[]).push({ number: 4, x: 1, y: 1, note: 'duplicate' });
  invalid(() => parseBlueprint(duplicateMarker), /duplicate marker/);
  const tooManyItems = fixture(); tooManyItems.items = Array(4097).fill((fixture().items as unknown[])[0]);
  invalid(() => parseBlueprint(tooManyItems), /maximum/);
  const tooManyMarkers = fixture(); tooManyMarkers.markers = Array(100).fill({ number: 1, x: 0, y: 0, note: '' });
  invalid(() => parseBlueprint(tooManyMarkers), /maximum/);
});

test('repeats in rows and columns, translates every coordinate, and assigns unique marker numbers', () => {
  const repeated = repeatBlueprint(parseBlueprint(fixture()), 2, 2, 1, 2);
  assert.deepEqual(repeated.size, [9, 8]);
  assert.equal(repeated.items.length, 8);
  assert.deepEqual(repeated.markers.map(({ number }) => number), [4, 1, 2, 3]);
  assert.deepEqual(repeated.markers.map(({ x, y }) => [x, y]), [[3, 2], [8, 2], [3, 7], [8, 7]]);
  assert.deepEqual(repeated.items.filter((item) => item.kind === 'matter').map(({ x, y }) => [x, y]), [[0, 0], [5, 0], [0, 5], [5, 5]]);
  invalid(() => repeatBlueprint(parseBlueprint(fixture()), 129, 1), /dimensions/);
  invalid(() => repeatBlueprint(parseBlueprint(fixture()), 10, 10), /count exceeds/);
});

test('projects to absolute coordinates and includes bounds, footprint occupancy, and reconstruction data', () => {
  const projection = projectBlueprint(parseBlueprint(fixture()), -8, 22);
  assert.deepEqual(projection.origin, [-8, 22]);
  assert.deepEqual(projection.constraints.bounds, { minX: -8, minY: 22, maxX: -5, maxY: 24 });
  assert.deepEqual(projection.items.map(({ x, y }) => [x, y]), [[-8, 22], [-7, 23]]);
  assert.deepEqual(projection.markers.map(({ x, y }) => [x, y]), [[-5, 24]]);
  assert.deepEqual(projection.constraints.occupiedCells, [
    { x: -7, y: 23, layer: 'Building', itemIndex: 1 },
    { x: -6, y: 23, layer: 'Building', itemIndex: 1 },
  ]);
  assert.deepEqual(projection.constraints.reconstruction, { sourceOrigin: [-8, 22], size: [4, 3] });
});

const EXAMPLE = 'electrolyzer_open';
const CURRENT = parseBlueprint(readFileSync(new URL(
  '../../config/agents/game_helper/oni_library/blueprints/electrolyzer_open.json',import.meta.url),'utf8'));

/** Exercise the CLI using the same JSON the game accepts. */
test('CLI emits repeatable portable blueprints, changes only requested materials and never mutates the source', () => {
  const file=fileURLToPath(new URL('./oni_blueprint_cli.ts',import.meta.url));
  const output=execFileSync(process.execPath,['--import','tsx',file,'--material','Copper=Iron','--columns','2','--rows','1','--gap-x','1'],{
    input:JSON.stringify(fixture()),encoding:'utf8',
  });
  const sheet=parseBlueprint(output);
  assert.deepEqual(sheet.size,[9,3]);
  assert.deepEqual(sheet.markers.map(m=>m.number),[4,1]);
  for(const item of sheet.items) {
    if(item.kind==='matter') assert.equal(item.element,'Water');
    else {
      assert.deepEqual(item.materials,['Iron']);
      assert.equal(item.contents?.[0].element,'Water');
    }
  }
});

test('invalid and duplicate matter, settings, ports and markers cannot pass the interchange validator', () => {
  const bp=parseBlueprint(fixture());
  invalid(()=>parseBlueprint({...bp,items:[bp.items[0],bp.items[0]]}),/duplicate matter/);
  invalid(()=>parseBlueprint({...bp,items:[],markers:[]}),/empty/);
  invalid(()=>parseBlueprint({...bp,markers:[...bp.markers,{...bp.markers[0],number:8}]}),/overlapping/);
  for(const patch of [{settings:{raw:{}}},{ports:[{}]},{orientation:[]},{contents:[{}]},{externalId:10}]) {
    invalid(()=>parseBlueprint({...bp,items:[{...bp.items[1],...patch}]}),/items/);
  }
});

test('library search is read-only, bounded and resolves identical shared versions without using a path from the model', async () => {
  let reads=0;
  const lookup=(args:Record<string,unknown>)=>blueprintResult(args,{call:async(name,params)=>{
    reads++;
    assert.equal(name,'oni_blueprint');
    assert.deepEqual(params,{});
    return {ok:true,data:CURRENT};
  }});
  for(const args of [{id:'../practice'},{op:'list',id:'unauthorized'},{op:'save'},{op:'import'},{op:'project',x:-1,y:0},{op:'items',limit:65}])
    assert.equal((await lookup(args)).ok,false);
  const result=await lookup({op:'list',query:'电解'});
  assert.equal(result.ok,true);
  const entry=(result.data as {entries:{id:string;version:string}[]}).entries.find(item=>item.id===EXAMPLE);
  assert.ok(entry);
  const detail=await lookup({op:'read',id:EXAMPLE});
  assert.equal((detail.data as {version:string}).version,entry.version);
  assert.equal(reads,0);
  const shared=await lookup({query:'电解'});
  assert.equal((shared.data as {version:string}).version,entry.version);
  assert.equal(reads,1);
  const layout=await lookup({op:'project',x:40,y:60,id:EXAMPLE});
  const resultMap=layout.data as {networks:Record<string, number[][]>;devices:{entries:{prefab:string;x:number;y:number}[]}};
  assert.ok(resultMap.devices.entries.some(d=>d.prefab==='GasFilter' && d.x===49 && d.y===67));
  assert.ok(resultMap.networks.GasConduit.some(([x,y,mask])=>x===49 && y===67 && mask===4));
  for(const [op,params] of [['items',{}],['project',{x:40,y:60,kind:'pipe'}]] as const) {
    let offset:number|null=0;
    const rows:unknown[]=[];
    do {
      const reply=await lookup({op,id:EXAMPLE,offset,limit:64,...params});
      assert.ok(reply.ok && JSON.stringify(reply.data).length<=12000);
      const page=reply.data as {entries:unknown[];nextOffset:number|null};
      rows.push(...page.entries);
      assert.ok(page.nextOffset===null || page.nextOffset>offset);
      offset=page.nextOffset;
    } while(offset!==null);
    const expected=op==='items'?CURRENT.items:projectBlueprint(CURRENT,40,60).items.filter(i=>i.kind==='pipe');
    assert.deepEqual(rows,expected);
  }
});

test('present validates each source, defaults to the discussion attachment, and returns only a compact receipt', async () => {
  const discussion=parseBlueprint(fixture());
  let presented:unknown;
  let sharedCalls=0;
  const transport={call:async(_name:string,_args:Record<string,unknown>)=>{
    sharedCalls++;
    return {ok:true,data:CURRENT};
  }};
  const submit=(args:Record<string,unknown>)=>presentBlueprint(args,transport,AbortSignal.timeout(5000),discussion,bp=>{presented=bp;});
  const attached=await submit({op:'present'});
  assert.equal(attached.ok,true);
  assert.equal((attached.data as {source:string}).source,'discussion');
  assert.deepEqual(presented,discussion);
  assert.equal(sharedCalls,0);
  const library=await submit({op:'present',id:EXAMPLE});
  assert.equal(library.ok,true);
  assert.equal((library.data as {source:string}).source,'library');
  assert.equal((library.data as {id:string}).id,EXAMPLE);
  const shared=await submit({op:'present',source:'shared'});
  assert.equal(shared.ok,true);
  assert.equal((shared.data as {source:string}).source,'shared');
  assert.equal(sharedCalls,1);
  const inline=await submit({op:'present',blueprint:fixture()});
  assert.equal(inline.ok,true);
  assert.equal((inline.data as {source:string}).source,'inline');
  assert.doesNotMatch(JSON.stringify(inline.data),/Copper|FoodPoisoning/);
  assert.equal((await submit({op:'present',source:'inline',blueprint:{...fixture(),unexpected:true}})).ok,false);
  assert.equal((await submit({op:'present',source:'library',blueprint:fixture()})).ok,false);
});

test('agent presents a validated inline blueprint through the host callback without recording its JSON', async () => {
  let attached:unknown;
  const records:object[]=[];
  const answer=await runOniTask({
    prompt:'请把这个蓝图作为讨论附件提交。',control:false,communication:{channel:'player-ai',session:'test',taskId:'test',training:false},
    discussionBlueprint:parseBlueprint(fixture()),onBlueprint:bp=>{attached=bp;},
    signal:AbortSignal.timeout(5000),emit:()=>{},record:entry=>{records.push(entry);},
    transport:{
      status:async()=>({state:'playing',paused:true,message:'OK',cycle:2,duplicants:3,focused:false}),
      call:async()=>({ok:false,data:'unexpected transport call'}),
    },
    runtime:async()=>( {
      async createSession(definition,bindings){
        const tool=bindings?.handlers?.lila_oni_mcp;
        assert.ok(tool);
        assert.match(definition.instructions,/玩家身份统一/);
        assert.match(definition.instructions,/当前讨论附有一份已校验蓝图/);
        return {async generate(){
          const result=await tool({method:'oni_blueprint',argumentsJson:JSON.stringify({op:'present',blueprint:fixture()})});
          assert.match(JSON.stringify(result),/presented/);
          assert.doesNotMatch(JSON.stringify(result),/Copper|FoodPoisoning/);
          return {text:'已提交蓝图附件。'};
        }};
      },
    }),
  });
  assert.deepEqual(answer,{blocked:false,text:'已提交蓝图附件。'});
  assert.deepEqual(attached,parseBlueprint(fixture()));
  assert.doesNotMatch(JSON.stringify(records),/FoodPoisoning|Copper/);
});

test('model routes blueprint questions to real tools, including when construction terms trigger planning', async () => {
  const denied=new OniTransport();
  await assert.rejects(denied.call('oni_test_blueprint',{}),/not allowed/);
  const answer=await runOniTask({
    prompt:'按蓝图核对管道施工方案，左下角 40,60，只读。',control:false,signal:AbortSignal.timeout(5000),
    emit:()=>{},
    transport:{
      status:async()=>({state:'playing',paused:true,message:'OK',cycle:2,duplicants:3,focused:false}),
      call:async name=>{assert.equal(name,'oni_blueprint');return {ok:false,data:'请分享'};},
    },
    runtime:async()=>({
      async createSession(definition,bindings){
        const tool=bindings?.handlers?.lila_oni_mcp;
        assert.ok(tool);
        assert.doesNotMatch(JSON.stringify(definition.tools),/oni_test_blueprint|oni_execute/);
        return {async generate(){
          const invoke=(args:object)=>tool({method:'oni_blueprint',argumentsJson:JSON.stringify(args)});
          assert.match(JSON.stringify(await invoke({})),/请分享/);
          assert.match(JSON.stringify(await invoke({op:'project',id:EXAMPLE,x:40,y:60,prefab:'GasFilter'})),/Hydrogen/);
          return {text:'已核对'};
        }};
      },
    }),
  });
  assert.deepEqual(answer,{blocked:false,text:'已核对'});
});

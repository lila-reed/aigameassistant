import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { advanceColony, getPath } from './oni_longrun_monitor.js';

test('液位保护可从单格数组按原生索引取数，越界或特殊数组键无效',()=>{
  const sample={items:[{massKg:900}]};
  assert.equal(getPath(sample,'items.0.massKg'),900);
  for(const key of ['items.1.massKg','items.-1','items.length','items.constructor'])
    assert.equal(getPath(sample,key),undefined);
});

const SAVE = 'a'.repeat(32);
const SESSION = 'session-one';

/** In-memory transport emits deterministic MOD responses and records mutations. */
function fixture(overrides: { inventoryReady?: boolean; complete?: boolean; severe?: boolean; saveId?: string; trapped?: boolean; breath?:number; stuck?:boolean; foodRisk?:'start'|'sample'|'production'|'blocked'|'eating'|'carried'|'reserved'|'fetching'|'moving'|'movingAllowed'|'partial' } = {}) {
  let paused = true;
  let speed = 2;
  let timeSeconds = 40;
  let started = false;
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const activeWatches: Record<string, unknown>[] = [];
  const state = () => ({
    session: SESSION,
    saveId: overrides.saveId ?? SAVE,
    world: 0,
    paused,
    speed,
    online: false,
    mode: 'standby' as const,
    offer: null,
    active: overrides.trapped&&(!started||overrides.stuck)?[{id:'trap-7',subject:'dupe:7',type:'trapped'}]:[],
    revision: 1,
    playerEpoch: 0,
    cycle: 1,
    timeSeconds,
    emergency: false,
    emergencyPaused: false,
  });
  const transport = {
    memoryContext: async () => ({ saveId: overrides.saveId ?? SAVE, session: SESSION, timeline: { world: 0 }, sandbox: false }),
    assist: async () => state(),
    call: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      if (name === 'oni_execute') {
        for (const action of args.actions as { action: string; args?: { level?: number } }[]) {
          if (action.action === 'speed') speed = action.args!.level!;
          if (action.action === 'resume') { paused = false; started = true; }
          if (action.action === 'pause') paused = true;
        }
        return { ok: true, data: { ok: true } };
      }
      if (name === 'oni_watch') {
        const {guard,...spec}=args;
        assert.deepEqual(guard,{session:SESSION,saveId:SAVE,world:0,playerEpoch:0});
        activeWatches.push(spec);
        return { ok: true, data: { ok: true } };
      }
      if (name === 'oni_unwatch') { const index = activeWatches.findIndex((watch) => watch.id === args.id); if (index >= 0) activeWatches.splice(index, 1); return { ok: true, data: { ok: true } }; }
      if (name === 'oni_watches') return { ok: true, data: { watches: activeWatches.map((spec) => ({ spec })) } };
      if (name === 'oni_events') return { ok: true, data: {
        session: 'event-stream', last: 1, next: 2, gap: false,
        events: overrides.severe ? [{ kind: 'incident', type: 'death', priority: 1 }] : [],
      } };
      if (name === 'oni_query') {
        const queries = args.queries as { group: string }[];
        const results = queries.map((query) => {
          if (query.group === 'status') {
            if (started) timeSeconds += 1;
            if (timeSeconds >= 41) paused = true;
            return { group: 'status', data: { timeSeconds, paused, activeWorld: 0, inventoryReady: overrides.inventoryReady ?? true } };
          }
          if (query.group === 'facility') return { group: 'facility', data: { complete: started && overrides.complete, prefab: 'PlanterBox' } };
          if (query.group === 'duplicants') return { group: query.group, data: { total:overrides.foodRisk==='fetching'?1:undefined,items: [{ id:7,breath:overrides.breath??90,health:100,calories:3_000_000,stress:5,chore:overrides.foodRisk==='eating'?'Eat':overrides.foodRisk?.startsWith('moving')?'MoveTo':'FoodFetch' }] } };
          if (query.group === 'food') return { group: query.group, data: { items: [{ tag: 'MealLice', amountKg: 1000 }] } };
          if (query.group === 'food_access') return { group: query.group, data: { items: [
            {id:48,x:115,y:203,disease:{foodPoisoning:overrides.foodRisk==='start'||started},productionStorage:overrides.foodRisk==='production',
              permittedDuplicantIds:overrides.foodRisk==='moving'?[6]:['partial','movingAllowed'].includes(String(overrides.foodRisk))?[7]:['carried','eating','blocked','reserved','fetching'].includes(String(overrides.foodRisk))?[]:null,
              location:['carried','eating','moving','movingAllowed'].includes(String(overrides.foodRisk))?'duplicant_inventory':'storage',storageOwnerId:7,
              reservedAmount:['reserved','fetching'].includes(String(overrides.foodRisk))?1:0}
          ] } };
          return { group: query.group, data: { currentKg: 100 } };
        });
        return { ok: true, data: { results } };
      }
      return { ok: true, data: {} };
    },
  } as unknown as Pick<OniTransport, 'call' | 'assist' | 'memoryContext'>;
  return { transport, calls };
}

function opts(output: string, transport: Pick<OniTransport, 'call' | 'assist' | 'memoryContext'>) {
  return { saveId: SAVE, session: SESSION, world: 0, duration: 1, output, transport, pollMs: 100 };
}

test('停止条件计入监测批容量，超额时不接触游戏，重复查询可以共用',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'oni-batch-size-'));
  try{
    const {transport,calls}=fixture();
    const settings={...opts(join(folder,'batch.jsonl'),transport),
      queries:Array.from({length:12},(_,x)=>({group:'facility',x,y:2,world:0}))};
    const condition={query:{group:'duplicants'},path:'items.0.health',op:'lt' as const,value:1};
    await assert.rejects(advanceColony({...settings,stopWhen:[condition]}),/17 项超过上限 16/);
    assert.equal(calls.length,0);
    const outcome=await advanceColony({...settings,stopWhen:[{...condition,query:{group:'duplicants',limit:200}}]});
    assert.equal(outcome.ok,true,outcome.reason);
    assert.ok(calls.some(c=>c.name==='oni_query'&&(c.args.queries as unknown[]).length===16));
  }finally{await rm(folder,{recursive:true,force:true});}
});

test('初始和新出现的带菌食物都会安全停机，在制原料另计',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'oni-food-check-'));
  try{
    for(const foodRisk of ['start','sample','production','blocked','eating','carried','reserved','fetching','moving','movingAllowed','partial'] as const){
      const {transport,calls}=fixture({foodRisk});
      const outcome=await advanceColony({...opts(join(folder,foodRisk+'.jsonl'),transport),queries:[{group:'food_access'}]});
      assert.equal(outcome.ok,['production','blocked','carried','fetching','moving'].includes(foodRisk));
      assert.equal(outcome.paused,true);
      assert.equal(outcome.restoredSpeed,true);
      if(!outcome.ok)assert.match(outcome.reason,/带菌食物.*48/);
      assert.equal(calls.some(i=>i.name==='oni_execute'&&JSON.stringify(i.args).includes('resume')),foodRisk!=='start');
    }
  }finally{await rm(folder,{recursive:true,force:true});}
});

test('finite advance arms game-side pause before resuming, samples JSONL and restores pause/speed/rules', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oni-longrun-'));
  try {
    const output = join(directory, 'samples.jsonl');
    const { transport, calls } = fixture();
    const result = await advanceColony(opts(output, transport));
    assert.equal(result.ok, true);
    assert.equal(result.paused, true);
    assert.equal(result.restoredSpeed, true);
    const names = calls.map((call) => call.name);
    assert.ok(names.indexOf('oni_watch') < names.indexOf('oni_execute'));
    assert.equal(calls.filter((call) => call.name === 'oni_unwatch').length, 1);
    const rows = (await readFile(output, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    assert.ok(rows.some((row) => row.queries?.some((query: { query: { group: string } }) => query.query.group === 'food')));
    assert.equal(rows.at(-1).kind, 'end');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('rejects wrong save identity and unready inventory before registering or resuming', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oni-longrun-'));
  try {
    const wrong = fixture({ saveId: 'b'.repeat(32) });
    const wrongResult = await advanceColony(opts(join(directory, 'wrong.jsonl'), wrong.transport));
    assert.equal(wrongResult.ok, false);
    assert.equal(wrong.calls.some((call) => call.name === 'oni_watch' || call.name === 'oni_execute'), false);

    const unready = fixture({ inventoryReady: false });
    const unreadyResult = await advanceColony(opts(join(directory, 'unready.jsonl'), unready.transport));
    assert.equal(unreadyResult.ok, false);
    assert.equal(unready.calls.some((call) => call.name === 'oni_watch' || call.name === 'oni_execute'), false);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('serious safety events stop and finalize in a confirmed paused state', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oni-longrun-'));
  try {
    const { transport } = fixture({ severe: true });
    const result = await advanceColony(opts(join(directory, 'severe.jsonl'), transport));
    assert.equal(result.ok, false);
    assert.match(result.reason, /严重安全事件/);
    assert.equal(result.paused, true);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('短时水下观察可提高呼吸保护，不能降到常规安全水平以下',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'oni-breath-'));
  try{
    const f=fixture({breath:64});
    const request=opts(join(directory,'pool.jsonl'),f.transport);
    await assert.rejects(advanceColony({...request,minimumBreath:12}),/呼吸保护/);
    const result=await advanceColony({...request,minimumBreath:65});
    assert.equal(result.ok,false);
    assert.ok(result.paused&&result.restoredSpeed);
    assert.match(result.reason,/呼吸/);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('被困救援限身份、时长和健康阈值，解除即停，超时或新事件均不算成功',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'oni-rescue-'));
  try{
    for(const args of [{rescueIncident:undefined},{rescueIncident:'trap-8'},{duration:46},{speed:3 as const},{allowWarmup:true},{breath:55}]){
      const f=fixture({trapped:true,breath:args.breath});
      const result=await advanceColony({...opts(join(directory,'no.jsonl'),f.transport),speed:1,rescueIncident:'trap-7',...args});
      assert.equal(result.ok,false);
      assert.ok(!f.calls.some(c=>c.name==='oni_execute'&&JSON.stringify(c.args).includes('resume')));
    }
    for(const args of [{stuck:false,severe:false},{stuck:true,severe:false},{stuck:false,severe:true}]){
      const f=fixture({trapped:true,...args});
      const result=await advanceColony({...opts(join(directory,'yes.jsonl'),f.transport),speed:1,rescueIncident:'trap-7'});
      assert.equal(result.ok,!args.stuck&&!args.severe);
      assert.ok(result.paused&&result.restoredSpeed);
      if(result.ok) assert.match(result.reason,/已解除/);
    }
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('custom early stop condition is registered in game and included in local sampling', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oni-longrun-'));
  try {
    const { transport, calls } = fixture({ complete: true });
    const condition = { query: { group: 'facility', world: 0, x: 2, y: 3 }, path: 'complete', op: 'eq' as const, value: true };
    const output = join(directory, 'goal.jsonl');
    const result = await advanceColony({ ...opts(output, transport), stopWhen: [condition] });
    assert.equal(result.ok, true);
    assert.ok(calls.some((call) => call.name === 'oni_watch' && JSON.stringify(call.args).includes('facility')));
    const rows = (await readFile(output, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    assert.ok(rows.some((row) => row.queries?.some((query: { query: { group: string } }) => query.query.group === 'facility')));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

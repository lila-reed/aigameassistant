import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findMapRanges, mapQuestion } from '../../resources/scripts/common/oni_helper/oni_range.js';
import { parseRange, rangeResult, type MapRangeScope } from '../ai_game_helper/lila_oni_mcp/map_range.js';
import type { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

const SAVE_ID = '0123456789abcdef0123456789abcdef';
const SESSION = 'session-for-offline-tests';
const SCOPE: MapRangeScope = { saveId: SAVE_ID, session: SESSION, timeline: { cycle: 42, timeSeconds: 25065, world: 0 } };

/** Produce the MOD query response needed to verify the active task scope. */
function identityReply(world = 0, saveId = SAVE_ID, session = SESSION) {
  return { ok: true, data: { results: [
    { group: 'difficulty', data: { saveId, session } },
    { group: 'status', data: { activeWorld: world, width: 636, height: 404 } },
  ] } };
}

/** Make a mock cell using the native oni_query layers response shape. */
function cell(x: number, y: number, layers: Record<string, unknown> = {}, visible = true, world = 0) {
  return { x, y, world, visible, layers };
}

test('parses canonical inclusive ranges and rejects alternate or oversized forms', () => {
  assert.deepEqual(parseRange(`ONI1[${SAVE_ID}/3/10,20:73,83]`), {
    saveId: SAVE_ID, world: 3, x: 10, y: 20, width: 64, height: 64,
  });
  for (const code of [
    `oni1[${SAVE_ID}/0/0,0:0,0]`,
    `ONI1[${SAVE_ID.toUpperCase()}/0/0,0:0,0]`,
    `ONI1[${SAVE_ID}/00/0,0:0,0]`,
    `ONI1[${SAVE_ID}/0/01,0:1,0]`,
    `ONI1[${SAVE_ID}/0/2,0:1,0]`,
    `ONI1[${SAVE_ID}/0/0,0:64,0]`,
    `ONI1[${SAVE_ID}/65536/0,0:0,0]`,
  ]) assert.throws(() => parseRange(code));
});

test('make uses the verified active world and rejects coordinates outside the range contract', async () => {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const transport = { call: async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if ((args.queries as Array<{group:string}>)[0].group!=='layers') return identityReply();
    const items = Array.from({length:108},(_,i)=>cell(104+i%12,213+Math.floor(i/12)));
    return {ok:true,data:{results:[
      {group:'layers',data:{items}},
      {group:'cells',data:{items:items.map(c=>({...c,element:'Oxygen',massKg:1}))}},
    ]}};
  } } as Pick<OniTransport, 'call'>;
  const result = await rangeResult({ op: 'make', x1: 104, y1: 213, x2: 115, y2: 221 }, transport, new AbortController().signal, SCOPE);
  assert.deepEqual(result, { ok: true, data: `ONI1[${SAVE_ID}/0/104,213:115,221]` });
  assert.equal(calls.length, 3);
  const invalid = await rangeResult({ op: 'make', x1: 0, y1: 0, x2: 64, y2: 0 }, transport, new AbortController().signal, SCOPE);
  assert.equal(invalid.ok, false);
});

test('inspect reads exact pages, reports actual layers and separates empty from invisible cells', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const transport = { call: async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if ((args.queries as Array<{ group: string }>)[0]?.group !== 'layers') return identityReply();
    const query = (args.queries as Array<{ x: number; y: number; width: number; height: number }>)[0]!;
    const items = [];
    const materialItems = [];
    for (let y = query.y; y < query.y + query.height; y++) for (let x = query.x; x < query.x + query.width; x++) {
      if (x === 104 && y === 213) items.push(cell(x, y, { Building: { id: 1, prefab: 'Electrolyzer' }, Wire: { id: 2, prefab: 'Wire', connections: 3 } }));
      else if (x === 105 && y === 213) items.push(cell(x, y, {}, false));
      else if (x === 106 && y === 213) items.push(cell(x, y, { Pickupables: { id: 3, prefab: 'Sand' } }));
      else items.push(cell(x, y));
      const observed = items[items.length - 1]!;
      materialItems.push({ x, y, world: observed.world, visible: observed.visible,
        ...(observed.visible ? { element: x === 104 ? 'SandStone' : 'Oxygen', massKg: x === 104 ? 200 : 2 } : {}) });
    }
    return { ok: true, data: { results: [
      { group: 'layers', data: { total: items.length, items } },
      { group: 'cells', data: { total: materialItems.length, items: materialItems } },
    ] } };
  } } as Pick<OniTransport, 'call'>;
  const result = await rangeResult({ op: 'inspect', range: `ONI1[${SAVE_ID}/0/104,213:106,213]` }, transport, new AbortController().signal, SCOPE);
  assert.equal(result.ok, true);
  const summary = result.data as { cells: number; visible: number; invisible: { count: number; sample: string[] }; emptyVisible: { count: number }; facts: Array<{ layer: string; prefab: string; tiles: number; entities: number; at: string[] }>; elements: Array<{ element: string; cells: number; at: string[] }> };
  assert.equal(summary.cells, 3);
  assert.equal(summary.visible, 2);
  assert.deepEqual(summary.invisible, { count: 1, sample: ['105,213'] });
  assert.equal(summary.emptyVisible.count, 0);
  assert.ok(summary.facts.some((fact) => fact.layer === 'Building' && fact.prefab === 'Electrolyzer' && fact.at.includes('1@104,213')));
  assert.ok(summary.facts.some((fact) => fact.layer === 'Wire' && fact.at.includes('2@104,213:3')));
  assert.ok(summary.facts.some((fact) => fact.layer === 'Pickupables' && fact.prefab === 'Sand' && fact.at.includes('3@106,213')));
  assert.ok(summary.elements.some((item) => item.element === 'SandStone' && item.at.includes('104,213@200')));
  assert.equal(calls.length, 3, 'scope is verified before and after one layers page');
  assert.equal(JSON.stringify(result.data).length <= 5800, true);
});

test('aggregates multi-cell buildings by entity id and enforces active map boundaries', async () => {
  const transport = { call: async (_name: string, args: Record<string, unknown>) => {
    const group = (args.queries as Array<{ group: string }>)[0]?.group;
    if (group !== 'layers') return identityReply();
    const query = (args.queries as Array<{ x: number; y: number; width: number; height: number }>)[0]!;
    const items = [
      cell(query.x, query.y, { Building: { id: 99, prefab: 'Electrolyzer' } }),
      cell(query.x + 1, query.y, { Building: { id: 99, prefab: 'Electrolyzer' } }),
    ];
    const materialItems = items.map((item) => ({ x: item.x, y: item.y, world: 0, visible: true, element: 'Oxygen', massKg: 2 }));
    return { ok: true, data: { results: [
      { group: 'layers', data: { total: items.length, items } },
      { group: 'cells', data: { total: materialItems.length, items: materialItems } },
    ] } };
  } } as Pick<OniTransport, 'call'>;
  const inspected = await rangeResult({ op: 'inspect', range: `ONI1[${SAVE_ID}/0/10,10:11,10]` }, transport, new AbortController().signal, SCOPE);
  assert.equal(inspected.ok, true);
  const fact = (inspected.data as { facts: Array<{ layer: string; prefab: string; entities: number; tiles: number }> }).facts
    .find((item) => item.layer === 'Building' && item.prefab === 'Electrolyzer');
  assert.deepEqual({ entities: fact?.entities, tiles: fact?.tiles }, { entities: 1, tiles: 2 });
  const outside = await rangeResult({ op: 'make', x1: 636, y1: 0, x2: 636, y2: 0 }, transport, new AbortController().signal, SCOPE);
  assert.equal(outside.ok, false);
  assert.match(String(outside.data), /地图边界/);
});

test('inspect paginates large areas in native 256-cell pages and rejects stale save/world scopes', async () => {
  let layerPages = 0;
  const transport = { call: async (_name: string, args: Record<string, unknown>) => {
    const group = (args.queries as Array<{ group: string }>)[0]?.group;
    if (group !== 'layers') return identityReply();
    layerPages++;
    const query = (args.queries as Array<{ x: number; y: number; width: number; height: number }>)[0]!;
    const items = [];
    const materialItems = [];
    for (let y = query.y; y < query.y + query.height; y++) for (let x = query.x; x < query.x + query.width; x++) {
      items.push(cell(x, y));
      materialItems.push({ x, y, world: 0, visible: true, element: 'Oxygen', massKg: 2 });
    }
    return { ok: true, data: { results: [
      { group: 'layers', data: { total: items.length, items } },
      { group: 'cells', data: { total: materialItems.length, items: materialItems } },
    ] } };
  } } as Pick<OniTransport, 'call'>;
  const result = await rangeResult({ op: 'inspect', range: `ONI1[${SAVE_ID}/0/0,0:63,63]` }, transport, new AbortController().signal, SCOPE);
  assert.equal(result.ok, true);
  assert.equal(layerPages, 16);
  assert.ok(JSON.stringify(result.data).length <= 5800);
  const stale = await rangeResult({ op: 'inspect', range: `ONI1[${SAVE_ID}/1/0,0:0,0]` }, transport, new AbortController().signal, SCOPE);
  assert.equal(stale.ok, false);
  assert.match(String(stale.data), /当前活动世界/);
});

test('聊天可复制去重后的区域，自动接收只认固定提问', () => {
  const code='ONI1['+SAVE_ID+'/0/1,4:1,4]';
  const second='ONI1['+SAVE_ID+'/0/2,4:3,5]';
  const question='请只依据框内现场数据判断这里的功能，说明证据、风险和仍需核实之处。 '+code;
  assert.equal(mapQuestion(question),code);
  assert.equal(mapQuestion(question+' 执行订单'),undefined);
  assert.equal(mapQuestion(question+second),undefined);
  assert.equal(mapQuestion(question.replace('1,4:1','2,4:1')),undefined);
  assert.deepEqual(findMapRanges(question+' '+code+' 另一区 '+second+' ONI1[bad]').map(r=>r.code),[code,second]);
});

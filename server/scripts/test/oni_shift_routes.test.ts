import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expandRoute, verifyRoute, routeQueries, type RouteCell } from '../ai_game_helper/lila_oni_mcp/shift_routes.js';

function cells(points: number[][], layerName = 'Wire', prefab = 'Wire'): RouteCell[] {
  const unique = new Map(points.map(([x, y]) => [`${x},${y}`, { x, y }]));
  return [...unique.values()].map(({ x, y }) => ({
    x, y, world: 3, visible: true,
    layers: { [layerName]: { prefab, id: x * 100 + y, connections: 0 } },
  }));
}

test('build expands right-angle routes into normal per-cell actions and skips existing lines and work sites', () => {
  const input = { op: 'build' as const, prefab: 'Wire', points: [[1, 1], [3, 1], [3, 3]], materials: ['Copper'] };
  const observed = cells([[1, 1], [2, 1], [3, 1], [3, 2], [3, 3]]);
  for (const cell of observed) cell.layers = {};
  observed[0]!.layers.Wire = { prefab: 'Wire', id: 1 };
  observed[3]!.layers.Wire = { prefab: 'WireUnderConstruction', id: 4 };
  assert.deepEqual(expandRoute(input, 3, observed), [
    { action: 'build', args: { world: 3, x: 2, y: 1, prefab: 'Wire', materials: ['Copper'], connections: 1 } },
    { action: 'build', args: { world: 3, x: 3, y: 1, prefab: 'Wire', materials: ['Copper'], connections: 5 } },
    { action: 'build', args: { world: 3, x: 3, y: 3, prefab: 'Wire', materials: ['Copper'], connections: 8 } },
  ]);
});

test('build accepts same-layer prefab variants, but rejects occupied target layers and unknown prefabs', () => {
  const route = { op: 'build' as const, prefab: 'InsulatedGasConduit', points: [[4, 5], [5, 5]] };
  assert.equal(expandRoute(route, 3, cells([[4, 5], [5, 5]], 'GasConduit', 'InsulatedGasConduit')).length, 0);
  assert.throws(() => expandRoute(route, 3, cells([[4, 5], [5, 5]], 'GasConduit', 'GasConduit')), /Layer conflict/);
  assert.throws(() => expandRoute({ ...route, prefab: 'GasConduitBridge' }, 3, []), /Unsupported utility prefab/);
  assert.equal(expandRoute({ ...route, prefab: 'GasConduitRadiant' }, 3, cells([[4, 5], [5, 5]], 'GasConduit', 'GasConduitRadiant')).length, 0);
  assert.equal(expandRoute({ ...route, prefab: 'HighWattageWire' }, 3, cells([[4, 5], [5, 5]], 'Wire', 'HighWattageWire')).length, 0);
});

test('connect only touches explicit adjacent pairs, skips pairs already connected on both sides', () => {
  const route = { op: 'connect' as const, prefab: 'Wire', points: [[1, 2], [3, 2], [3, 3]] };
  const observed = cells([[1, 2], [2, 2], [3, 2], [3, 3]]);
  observed[0]!.layers.Wire!.connections = 2;
  observed[1]!.layers.Wire!.connections = 1;
  observed[1]!.layers.Wire!.connections |= 2;
  observed[2]!.layers.Wire!.connections = (observed[2]!.layers.Wire!.connections ?? 0) | 1;
  observed[3]!.layers.Wire!.connections = 0;
  assert.deepEqual(expandRoute(route, 3, observed), [
    { action: 'connect', args: { world: 3, x: 3, y: 2, x2: 3, y2: 3, layer: 'Wire', connected: true } },
  ]);
  assert.throws(() => expandRoute(route, 3, observed.filter((cell) => cell.x !== 2)), /Missing layers result/);
  assert.throws(() => expandRoute({ ...route, materials: ['Copper'] }, 3, observed), /only valid for build/);
});

test('route reads deduplicate cells and retain the neighboring-pair mapping', () => {
  const plan = routeQueries([[0, 0], [2, 0], [2, 2]]);
  assert.deepEqual(plan.queries, [
    { group: 'layers', x: 0, y: 0 },
    { group: 'layers', x: 1, y: 0 },
    { group: 'layers', x: 2, y: 0 },
    { group: 'layers', x: 2, y: 1 },
    { group: 'layers', x: 2, y: 2 },
  ]);
  assert.deepEqual(plan.segments, [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 4 }]);
  assert.deepEqual(plan.batches.map((batch) => batch.length), [5]);
  assert.ok(plan.queries.every((query) => !('world' in query)));
});

test('route query batches stay within the host sixteen-query request limit', () => {
  const plan = routeQueries([[0, 0], [20, 0]]);
  assert.deepEqual(plan.batches.map((batch) => batch.length), [16, 5]);
  assert.ok(plan.batches.every((batch) => batch.length <= 16 && batch.length <= 256));
});

test('rejects diagonal, repeated, overlong, missing, hidden, cross-world, and malformed route data', () => {
  assert.throws(() => routeQueries([[0, 0]]), /at least two/);
  assert.throws(() => routeQueries([[0, 0], [1, 1]]), /horizontal or vertical/);
  assert.throws(() => routeQueries([[0, 0], [0, 0]]), /nonempty/);
  assert.throws(() => routeQueries([[0, 0], [64, 0]]), /exceeds 64/);
  const route = { op: 'build' as const, prefab: 'LogicWire', points: [[0, 0], [1, 0]] };
  assert.throws(() => expandRoute(route, 3, cells([[0, 0]])), /Missing layers/);
  const hidden = cells([[0, 0], [1, 0]]); hidden[0].visible = false;
  assert.throws(() => expandRoute(route, 3, hidden), /hidden or unknown/);
  const elsewhere = cells([[0, 0], [1, 0]]); elsewhere[1].world = 4;
  assert.throws(() => expandRoute(route, 3, elsewhere), /another world/);
  assert.throws(() => expandRoute({ ...route, points: [[0, 0], [1, 0, 2]] }, 3, []), /Invalid route point/);
});

test('折线只留指定断口，不吸附邻接旁路；回读检查双向位',()=>{
  const route={world:3,op:'build' as const,prefab:'GasConduit',points:[[1,1],[3,1],[3,2],[2,2]],cutAfter:1};
  const plan=routeQueries(route.points);
  const observed=cells(plan.queries.map(p=>[p.x,p.y]),route.prefab,route.prefab);
  const empty=observed.map(p=>({...p,layers:{}}));
  const orders=expandRoute(route,3,empty);
  assert.deepEqual(orders.map(o=>o.args.connections),[0,1,0,8,2]);
  for(const [i,mask] of [2,1,4,9,2].entries()) observed[i].layers.GasConduit.connections=mask;
  assert.equal(verifyRoute(route,plan,observed).verified,true);
  observed[0].layers.GasConduit={id:1,prefab:'GasConduit',connections:0,plannedConnections:2};
  assert.equal(verifyRoute(route,plan,observed).verified,true);
  observed[2].layers.GasConduit.connections=5;
  assert.deepEqual(verifyRoute(route,plan,observed).mismatches,[1]);
  assert.throws(()=>expandRoute({...route,cutAfter:4},3,empty),/cutAfter/);
  assert.throws(()=>expandRoute(route,3,observed),/断口/);
});

test('在建线可接回已有端点，折线路径在批次边界不断开',()=>{
  const points=[[1,1],[18,1]];
  const observed=cells(routeQueries(points).queries.map(p=>[p.x,p.y]));
  for(const p of observed) p.layers={};
  observed[0].layers.Wire={id:5,prefab:'WireUnderConstruction',connections:1};
  observed[17].layers.Wire={id:6,prefab:'Wire',connections:0};
  const orders=expandRoute({op:'build',prefab:'Wire',points},3,observed);
  assert.equal(orders.length,16);
  assert.equal(orders[0].args.connections,1);
  assert.equal(orders.at(-1)?.args.connections,3);
});

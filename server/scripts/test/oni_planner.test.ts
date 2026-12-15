import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { scopedTransport, type DutyRun } from '../ai_game_helper/lila_oni_mcp/duty_protocol.js';
import { OniPlanner } from '../ai_game_helper/lila_oni_mcp/planner.js';

type Point = { x: number; y: number };
type Layer = { prefab: string; id: number; connections?: number };
type Tile = { x: number; y: number; world: number; visible: boolean; layers: Record<string, Layer> };

/** 可控 MOD 边界：只实现规划器读取的公开查询组及原生回执形状。 */
class ModFixture {
  world = 1;
  inventory = 1000;
  executeCount = 0;
  buildChecks = 0;
  readonly blueprints = new Map<string, any>();
  readonly tiles = new Map<string, Tile>();
  readonly blocked = new Map<string, any>();
  readonly cellOverrides = new Map<string, any[]>();
  readonly powers = new Map<string, any>();
  executePreview = false;

  constructor() {
    this.blueprints.set('Bed', this.blueprint('Bed', 'Building', 2, 0, 0));
    this.blueprints.set('PlanterBox', this.blueprint('PlanterBox', 'Building', 1, 0, 0));
    this.blueprints.set('Outhouse', this.blueprint('Outhouse', 'Building', 1, 0, 0));
    this.blueprints.set('WashBasin', this.blueprint('WashBasin', 'Building', 1, 0, 0));
    this.blueprints.set(
      'ManualGenerator',
      this.blueprint('ManualGenerator', 'Building', 1, 400, 0, { powerIn: { x: 0, y: 0 } }),
    );
    this.blueprints.set('Battery', this.blueprint('Battery', 'Building', 1, 0, 0));
  }
  blueprint(prefab: string, layer: string, mass: number, consumeW: number, produceW: number, ports: any = {}) {
    return {
      world: this.world,
      prefab,
      ready: true,
      rule: 'None',
      layer,
      offsets: [{ x: 0, y: 0 }],
      ...ports,
      massKg: [mass],
      consumeW,
      produceW,
      choices: [['SandStone', 'Dirt']],
      available: [
        [
          { tag: 'SandStone', amount: this.inventory },
          { tag: 'Dirt', amount: this.inventory },
        ],
      ],
    };
  }
  tile(p: Point): Tile {
    const key = `${p.x},${p.y}`;
    let t = this.tiles.get(key);
    if (!t) {
      t = { ...p, world: this.world, visible: true, layers: {} };
      this.tiles.set(key, t);
    }
    return t;
  }
  async call(method: string, args: any): Promise<any> {
    if (method === 'oni_execute') {
      this.executeCount++;
      if (this.executePreview) return { ok: true, preview: true };
      for (const order of args.actions) {
        const a = order.args;
        this.tile(a).layers[this.blueprints.get(a.prefab)?.layer ?? 'DigPlacer'] = {
          prefab: a.prefab + 'UnderConstruction',
          id: 1,
        };
      }
      return { ok: true };
    }
    assert.equal(method, 'oni_query');
    return { ok: true, results: args.queries.map((q: any) => ({ data: this.query(q) })) };
  }
  query(q: any): any {
    if (q.group === 'blueprint') {
      const def = this.blueprints.get(q.prefab);
      return (
        def && {
          ...def,
          available: def.available.map((group: any[]) => group.map((row) => ({ ...row, amount: this.inventory }))),
        }
      );
    }
    if (q.group === 'layers') return { items: [this.tile(q)] };
    if (q.group === 'build_check') {
      this.buildChecks++;
      return this.blocked.get(`${q.x},${q.y}`) ?? { ready: true, allowed: true, reachable: true };
    }
    if (q.group === 'power')
      return this.powers.get(`${q.x},${q.y}`) ?? { connected: false, safeW: 1000, requiredW: 0, circuit: 4 };
    if (q.group === 'cells')
      return {
        items: this.cellOverrides.get(`${q.x},${q.y}`) ?? [
          { visible: true, solid: true, foundation: false, element: 'Granite', world: this.world },
          { visible: true, solid: false, foundation: false, element: 'Oxygen', world: this.world },
        ],
      };
    if (q.group === 'survey') {
      const leftX = q.x - Math.floor(q.width / 2),
        topY = q.y - Math.floor(q.height / 2);
      const rows = [];
      for (let y = topY; y < topY + q.height; y++) rows.push(`${y} ${'.'.repeat(q.width)}`);
      return { world: this.world, leftX, rightX: leftX + q.width - 1, rows, buildings:{}, origin:{x:q.x,y:q.y} };
    }
    throw Error(`unexpected query ${q.group}`);
  }
}
function planner(f: ModFixture) {
  return new OniPlanner((method, args) => f.call(method, args));
}
async function plan(p: OniPlanner, args: any) {
  const r = await p.invoke('oni_plan', args);
  assert.equal(r.ok, true, JSON.stringify(r.data));
  return r.data;
}

test('validate checks shared inventory, reserve, exclusions, watt cap and same-layer footprints', async () => {
  const f = new ModFixture(),
    p = planner(f);
  const ok = await plan(p, { op: 'validate', world: 1, steps: [{ x: 1, y: 1, id: 'a', prefab: 'PlanterBox' }] });
  assert.equal(ok.ok, true);
  assert.equal(ok.orders.length, 1);
  const stock = await plan(p, {
    op: 'validate',
    world: 1,
    reserve: { SandStone: 1000, Dirt: 1000 },
    steps: [{ x: 2, y: 2, prefab: 'PlanterBox' }],
  });
  assert.equal(stock.ok, false);
  assert.deepEqual(stock.orders, []);
  const excluded = await plan(p, {
    op: 'validate',
    world: 1,
    exclude: ['SandStone', 'Dirt'],
    steps: [{ x: 2, y: 3, prefab: 'PlanterBox' }],
  });
  assert.equal(excluded.ok, false);
  assert.deepEqual(excluded.orders, []);
  const conflict = await plan(p, {
    op: 'validate',
    world: 1,
    steps: [
      { x: 3, y: 3, id: 'one', prefab: 'Bed' },
      { x: 3, y: 3, id: 'two', prefab: 'PlanterBox' },
    ],
  });
  assert.match(conflict.reasons.join(' '), /同层占地冲突/);
  const watts = await plan(p, {
    op: 'validate',
    world: 1,
    maxWatts: 399,
    steps: [{ x: 4, y: 4, prefab: 'ManualGenerator' }],
  });
  assert.match(watts.reasons.join(' '), /超过上限/);
  const dup = await p.invoke('oni_plan', {
    op: 'validate',
    world: 1,
    steps: [
      { id: 'x', x: 0, y: 0, prefab: 'Bed' },
      { id: 'x', x: 3, y: 0, prefab: 'Bed' },
    ],
  });
  assert.equal(dup.ok, false);
  assert.match(dup.data.reason, /编号重复/);
});

test('sites checks terrain, produces options and reports correct power-port load', async () => {
  const f = new ModFixture(),
    p = planner(f);
  f.powers.set('10,10', { connected: true, safeW: 1000, requiredW: 150, circuit: 2 });
  const result = await plan(p, { op: 'sites', world: 1, x: 10, y: 10, prefab: 'ManualGenerator', radius: 2 });
  assert.ok(result.candidates.length > 0);
  const candidate = result.candidates.find((c: any) => c.x === 10 && c.y === 10);
  assert.equal(candidate.power.wirePresent, true);
  assert.equal(candidate.power.estimatedLoadAfterW, 550);
  assert.equal(candidate.power.remainingAfterW, 450);
  f.world = 2;
  const wrongWorld = await p.invoke('oni_plan', {
    op: 'sites',
    world: 1,
    x: 10,
    y: 10,
    prefab: 'PlanterBox',
    radius: 1,
  });
  assert.equal(wrongWorld.ok, false);
  assert.match(wrongWorld.data.reason, /星球/);
});

test('compare and modules preserve dependencies, mirror geometry and actual validation', async () => {
  const f = new ModFixture(),
    p = planner(f);
  const idx = await plan(p, { op: 'modules' });
  assert.ok(idx.some((m: any) => m.name === 'latrine'));
  const module = await plan(p, { op: 'module', world: 1, name: 'latrine', x: 5, y: 5, mirror: true });
  assert.equal(module.steps.length, 2);
  assert.equal(module.steps[0].x, 7);
  assert.equal(module.steps[1].x, 5);
  const compare = await plan(p, {
    op: 'compare',
    world: 1,
    options: [
      {
        name: 'ordered',
        steps: [
          { id: 'first', x: 1, y: 1, prefab: 'PlanterBox' },
          { id: 'later', x: 3, y: 1, prefab: 'PlanterBox', after: ['first'] },
        ],
      },
      { name: 'simple', steps: [{ id: 'alone', x: 4, y: 1, prefab: 'PlanterBox' }] },
    ],
  });
  assert.equal(compare.options[0].deferred.includes('later'), true);
  assert.equal(compare.options[1].ok, true);
  const missing = await p.invoke('oni_plan', {
    op: 'validate',
    world: 1,
    steps: [{ id: 'later', x: 4, y: 1, prefab: 'PlanterBox', after: ['absent'] }],
  });
  assert.equal(missing.ok, false);
  assert.match(missing.data.reason, /缺少前置步骤/);
});

test('dig requires explicit permission and rejects foundation, unstable or liquid overhead', async () => {
  const f = new ModFixture(),
    p = planner(f);
  const denied = await plan(p, { op: 'validate', world: 1, steps: [{ x: 2, y: 2, action: 'dig' }] });
  assert.equal(denied.ok, false);
  assert.match(denied.reasons.join(' '), /禁止开挖/);
  const allowed = await plan(p, { op: 'validate', world: 1, allowDig: true, steps: [{ x: 3, y: 3, action: 'dig' }] });
  assert.equal(allowed.ok, true, JSON.stringify(allowed));
  assert.equal(allowed.orders[0].action, 'dig');
  f.cellOverrides.set('4,4', [
    { visible: true, solid: true, foundation: false, element: 'Granite', world: 1 },
    { visible: true, solid: false, foundation: false, element: 'Sand', world: 1 },
  ]);
  const danger = await plan(p, { op: 'validate', world: 1, allowDig: true, steps: [{ x: 4, y: 4, action: 'dig' }] });
  assert.equal(danger.ok, false);
  assert.match(danger.reasons.join(' '), /落沙/);
  f.cellOverrides.set('5,5', [
    { visible: true, solid: true, foundation: true, element: 'Granite', world: 1 },
    { visible: true, solid: false, foundation: false, element: 'Oxygen', world: 1 },
  ]);
  const foundation = await plan(p, {
    op: 'validate',
    world: 1,
    allowDig: true,
    steps: [{ x: 5, y: 5, action: 'dig' }],
  });
  assert.equal(foundation.ok, false);
});

test('completed buildings are reported complete and omitted from new orders', async () => {
  const f = new ModFixture(),
    p = planner(f),
    tile = f.tile({ x: 6, y: 6 });
  tile.layers.Building = { prefab: 'PlanterBox', id: 41 };
  const result = await plan(p, { op: 'validate', world: 1, steps: [{ x: 6, y: 6, prefab: 'PlanterBox' }] });
  assert.deepEqual(result.completed, ['step0']);
  assert.deepEqual(result.orders, []);
  assert.equal(result.id, undefined);
});

test('commit consumes ticket once and does not resend construction already underway', async () => {
  const f = new ModFixture(),
    p = planner(f);
  const proposal = await plan(p, { op: 'validate', world: 1, steps: [{ x: 8, y: 8, prefab: 'PlanterBox' }] });
  const first = await p.invoke('oni_commit', { id: proposal.id });
  assert.equal(first.ok, true);
  assert.equal(f.executeCount, 1);
  const again = await p.invoke('oni_commit', { id: proposal.id });
  assert.equal(again.ok, false);
  assert.equal(f.executeCount, 1);
  const repeat = await plan(p, { op: 'validate', world: 1, steps: [{ x: 8, y: 8, prefab: 'PlanterBox' }] });
  assert.deepEqual(repeat.planned, ['step0']);
  assert.equal(repeat.id, undefined);
  assert.deepEqual(repeat.orders, []);
});

test('commit rechecks changed inventory, permissions, coordinates and world before execution', async () => {
  for (const mutation of ['stock', 'permission', 'coordinate', 'world'] as const) {
    const f = new ModFixture(),
      p = planner(f);
    const proposal = await plan(p, { op: 'validate', world: 1, steps: [{ x: 12, y: 12, prefab: 'PlanterBox' }] });
    if (mutation === 'stock') f.inventory = 0;
    if (mutation === 'permission')
      f.blocked.set('12,12', { ready: true, allowed: false, reachable: true, reason: '权限撤销' });
    if (mutation === 'coordinate') f.tiles.set('12,12', { x: 99, y: 99, world: 1, visible: true, layers: {} });
    if (mutation === 'world') {
      f.world = 2;
      for (const tile of f.tiles.values()) tile.world = 2;
    }
    const result = await p.invoke('oni_commit', { id: proposal.id });
    assert.equal(f.executeCount, 0, mutation);
    assert.ok(!result.ok || result.data.ok === false, mutation);
  }
});

test('比较时隔离单个候选的无效依赖，已挖空的格子可以解锁后续工序', async () => {
  const f = new ModFixture(),
    p = planner(f);
  f.cellOverrides.set('3,3', [{ visible: true, world: 1, solid: false, foundation: false, element: 'Oxygen' }]);
  const { options } = await plan(p, {
    op: 'compare',
    world: 1,
    options: [
      { name: 'cycle', steps: [{ id: 'a', x: 1, y: 2, prefab: 'Bed', after: ['a'] }] },
      {
        name: 'clear',
        steps: [
          { id: 'old', x: 3, y: 3, action: 'dig' },
          { id: 'new', x: 3, y: 3, prefab: 'PlanterBox', after: ['old'] },
        ],
      },
    ],
  });
  assert.equal(options[0].ok, false);
  assert.match(options[0].reasons[0], /依赖循环/);
  assert.equal(options[1].ok, true);
  assert.deepEqual(options[1].completed, ['old']);
  assert.deepEqual(
    options[1].orders.map((o: any) => o.action),
    ['build'],
  );
  assert.equal(f.executeCount, 0);
});

test('相邻同型建筑不能通过跨格建筑的完整占地验收', async () => {
  const f = new ModFixture(),
    p = planner(f);
  f.blueprints.get('Bed').offsets = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ];
  const check = () => plan(p, { op: 'validate', world: 1, steps: [{ x: 10, y: 3, prefab: 'Bed' }] });
  f.tile({ x: 10, y: 3 }).layers.Building = { prefab: 'Bed', id: 18 };
  f.tile({ x: 11, y: 3 }).layers.Building = { prefab: 'Bed', id: 19 };
  const wrong = await check();
  assert.equal(wrong.ok, false);
  assert.deepEqual(wrong.completed, []);
  assert.match(wrong.reasons[0], /占地/);
  f.tile({ x: 11, y: 3 }).layers.Building.id = 18;
  assert.deepEqual((await check()).completed, ['step0']);
});

test('原生批次第二项失败后逐项复查图层，只能消费一次计划凭据', async () => {
  const f = new ModFixture();
  const p = new OniPlanner(async (method, args) => {
    if (method !== 'oni_execute') return f.call(method, args);
    await f.call(method, { actions: [(args.actions as any[])[0]] });
    return {
      ok: false,
      results: [
        { action: 'build', result: { planned: true } },
        { action: 'build', error: 'blocked' },
      ],
    };
  });
  const { id } = await plan(p, {
    op: 'validate',
    world: 1,
    steps: [
      { x: 3, y: 4, prefab: 'PlanterBox' },
      { x: 4, y: 4, prefab: 'PlanterBox' },
    ],
  });
  const result = await p.invoke('oni_commit', { id });
  assert.equal(result.ok, false);
  assert.deepEqual(
    result.data.readback.map((r: any) => r.state),
    ['planned', 'unconfirmed'],
  );
  assert.equal(result.data.complete, false);
  assert.equal((await p.invoke('oni_commit', { id })).ok, false);
  assert.equal(f.executeCount, 1);
});

test('库存未初始化时不误报缺料、不派单，原有建筑仍可通过图层验收', async () => {
  const f = new ModFixture(),
    p = planner(f);
  f.blueprints.get('PlanterBox').inventoryReady = false;
  for (const row of [
    { op: 'budget', items: [{ prefab: 'PlanterBox' }] },
    { op: 'sites', x: 1, y: 1, prefab: 'PlanterBox' },
    { op: 'validate', steps: [{ x: 1, y: 1, prefab: 'PlanterBox' }] },
  ]) {
    const reply = await p.invoke('oni_plan', { ...row, world: 1 });
    assert.equal(reply.ok, false);
    assert.match(reply.data.reason, /库存统计尚未就绪/);
    assert.equal(reply.data.id, undefined);
  }
  f.tile({ x: 1, y: 1 }).layers.Building = { id: 1, prefab: 'PlanterBox' };
  const existing = await plan(p, { op: 'validate', world: 1, steps: [{ x: 1, y: 1, prefab: 'PlanterBox' }] });
  assert.deepEqual(existing.completed, ['step0']);
  assert.equal(f.executeCount, 0);
});

test('批准阶段不调用模型，库存变化破坏预留量时拒绝原方案', async () => {
  const f = new ModFixture();
  f.executePreview = true;
  const guard = { saveId: 'save', session: 'session', playerEpoch: 3, world: 1 };
  const run: DutyRun = { phase: 'approved', incidents: [], guard };
  const p = new OniPlanner(
    (method, args) => f.call(method, args),
    (plan) => {
      run.proposal = plan;
    },
  );
  const result = await plan(p, {
    op: 'validate',
    world: 1,
    reserve: { SandStone: 500 },
    steps: [{ x: 4, y: 3, prefab: 'PlanterBox', materials: ['SandStone'] }],
  });
  assert.ok(result.id);
  await p.invoke('oni_commit', { id: result.id });
  assert.ok(run.proposal);
  run.actions = result.orders;
  f.inventory = 500;
  let sent = false;
  const transport = scopedTransport(
    {
      async status() {
        return { state: 'playing', paused: true, message: '测试存档' };
      },
      async call(name, args) {
        if (name === 'oni_execute') {
          sent = true;
          return { ok: true, data: { ok: true } };
        }
        const results = (args.queries as any[]).map((q) => ({
          group: q.group,
          data: q.group === 'status' ? { paused: true } : f.query(q),
        }));
        return { ok: true, data: { ok: true, results } };
      },
    },
    guard,
    run,
  );
  const outcome = await runOniTask({
    prompt: '执行已批准批次',
    control: true,
    duty: run,
    signal: AbortSignal.timeout(5000),
    transport,
    emit() {},
    runtime: async () => assert.fail('批准后不能重新推理'),
  });
  assert.ok(outcome.blocked);
  assert.match(outcome.text, /预留限制/);
  assert.equal(sent, false);
});

test('通用气管寻路在施工订单中带入相向连接，不另等完工再接线',async()=>{
  const f=new ModFixture();
  f.blueprints.set('GasConduit',f.blueprint('GasConduit','GasConduit',25,0,0));
  const result=await plan(planner(f),{op:'route',world:1,kind:'gas',from:{x:10,y:10},to:{x:13,y:10}});
  assert.equal(result.found,true);
  assert.deepEqual(result.proposal.orders.map((o:any)=>o.args.connections),[0,1,1,1]);
});

/** 仅用于已核对的开发档。正常订单分阶段提交，局部加水仅供管道回归。 */
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const assert = require('node:assert/strict');
const { OniTransport } = require('../ai_game_helper/lila_oni_mcp/transport.ts');
const { guardFrom, scopedTransport } = require('../ai_game_helper/lila_oni_mcp/duty_protocol.ts');
const { OniPlanner } = require('../ai_game_helper/lila_oni_mcp/planner.ts');
const SAVE = 'fb6eff81ff924063a647c2bec45b6f29';
const phase = process.argv[2] ?? 'inspect';
const phases = ['inspect', 'floors', 'soil', 'plots', 'plant', 'observe', 'pump', 'extension'];
const seconds = Number(process.argv[3] ?? 0);
assert.ok(phases.includes(phase) && Number.isInteger(seconds) && seconds >= 0 && seconds <= 300);
const real = new OniTransport();
const xy = (x, y) => ({ world: 0, x, y });
const row = (n, y) => Array.from({ length: n }, (_, i) => xy(98 + i, y));
const floors = [...row(4, 105), ...row(5, 110)];
const plots = row(4, 111);
const seed = 'BasicSingleHarvestPlantSeed';
const pipe = 'flow-' + randomUUID().slice(0, 8);
let game;

/** 每个控制回执都必须经过存档、当前世界和玩家暂停代次核验。 */
async function call(method, args = {}) {
  const reply = await game.call(method, method === 'oni_execute' ? { ...args, requestId: randomUUID() } : args);
  assert.ok(reply.ok, method + ' ' + JSON.stringify(reply.data).slice(0, 500));
  return reply.data;
}
async function read(...queries) {
  const data = await call('oni_query', { queries });
  return data.results.map((r) => r.data);
}
const execute = (...actions) => call('oni_execute', { actions });

/** 限时模拟并核验生命状态，先登记游戏内兜底规则。 */
async function simulate(duration, initial) {
  const watch = 'review-' + randomUUID();
  const start = await real.assist();
  assert.equal(initial.session, start.session);
  assert.ok(start.paused);
  await call('oni_watch', {
    id: watch,
    query: { group: 'status' },
    path: 'timeSeconds',
    op: 'gte',
    value: start.timeSeconds + duration,
    action: 'pause',
    once: true,
  });
  try {
    await execute({ action: 'speed', args: { level: 3 } }, { action: 'resume' });
    for (let i = 0; i < duration + 5; i++) {
      await delay(1400);
      const [status, people] = await read({ group: 'status' }, { group: 'duplicants' });
      assert.equal(people.items.length, 3);
      assert.ok(
        people.items.every((p) => p.breath > 15 && p.health >= 90 && p.calories > 150000 && p.stress < 55),
        'crew risk',
      );
      if (i % 8 === 0)
        console.log(
          'crew',
          Math.round(status.timeSeconds),
          people.items.map((d) => d.chore),
          (await call('oni_history')).storage.events,
        );
      if (status.paused || status.timeSeconds - start.timeSeconds >= duration) break;
    }
  } finally {
    await execute({ action: 'pause' });
    await delay(600);
    const end = await real.assist();
    assert.equal(end.session, start.session);
    assert.ok(end.paused);
    await call('oni_unwatch', { id: watch });
    await execute({ action: 'speed', args: { level: initial.speed } });
  }
}

/** 规划器在下单前复核占地、资源、施工阶段和已排队工单。 */
async function submit(steps, reserve = {}) {
  const planner = new OniPlanner(call);
  const plan = await planner.invoke('oni_plan', {
    op: 'validate',
    world: 0,
    steps,
    reserve,
    allowDig: steps.some((s) => s.action === 'dig'),
  });
  const { id, ok, orders, warnings, reasons, costs } = plan.data;
  console.log('plan', JSON.stringify({ ok, orders: orders?.length, warnings, reasons, need: costs?.need }));
  assert.ok(plan.ok && ok, JSON.stringify(plan.data).slice(0, 500));
  if (id) {
    const result = await planner.invoke('oni_commit', { id });
    console.log('commit', JSON.stringify(result).slice(0, 450));
    assert.ok(result.ok);
  }
}

async function inspect() {
  const [tiles, grid, stock, food, seeds, ...farms] = await read(
    { group: 'layers', x: 98, y: 105, width: 5, height: 7 },
    { group: 'cells', x: 98, y: 111, width: 5, height: 4 },
    ...['SandStone', 'Dirt', seed].map((tag) => ({ group: 'world_resources', tag })),
    ...plots.map((p) => ({ group: 'farm', ...p })),
  );
  console.log(
    'layers',
    JSON.stringify(
      tiles.items
        .filter((r) => r.y === 105 || r.y >= 110)
        .map((r) => [r.x, r.y, r.layers?.FoundationTile?.prefab, r.layers?.Building?.prefab]),
    ),
  );
  console.log(
    'cells',
    JSON.stringify(
      grid.items.map((r) => [
        r.x,
        r.y,
        r.element,
        Math.round(r.temperatureK - 273.15),
        Math.round(r.massKg * 100) / 100,
      ]),
    ),
  );
  console.log(
    'stock',
    stock.amount,
    food.amount,
    seeds.amount,
    'farms',
    JSON.stringify(farms.map((r) => [r.x, r.exists, r.plant, r.growthPercent, r.ordered])),
  );
}

async function run() {
  const initial = await real.assist();
  assert.equal(initial.saveId, SAVE);
  assert.ok(
    initial.paused &&
      initial.world === 0 &&
      !initial.online &&
      initial.mode === 'standby' &&
      (await real.memoryContext()).sandbox,
  );
  game = scopedTransport(real, guardFrom(initial));
  let added = false;
  try {
    if (seconds && !(await read({ group: 'status' }))[0].inventoryReady) await simulate(5, initial);
    await inspect();
    if (phase === 'extension') {
      // 在已成型农区末端做正常施工。为审批取消实测保留当前检查点，下一步由测试收尾保存进展。
      const position = xy(102, 111);
      const [check, plot] = await read(
        { group: 'build_check', ...position, prefab: 'PlanterBox' },
        { group: 'farm', ...position },
      );
      assert.ok(seconds >= 30 && seconds <= 120 && !plot.exists && check.allowed && check.reachable && check.ready);
      await execute({ action: 'save' });
      await submit([{ x: position.x, y: position.y, prefab: 'PlanterBox', materials: ['Dirt'] }], { Dirt: 500 });
    }
    if (phase === 'floors') {
      const steps = floors.map(({ x, y }) => ({ x, y, prefab: 'Tile', materials: ['SandStone'] }));
      const [rock] = await read({ group: 'cells', x: 98, y: 113, width: 4, height: 1 });
      for (const c of rock.items) if (c.element === 'Algae' && c.solid) steps.push({ x: c.x, y: c.y, action: 'dig' });
      await submit(steps, { SandStone: 1000 });
    }
    if (phase === 'soil') {
      const [cells] = await read({ group: 'cells', x: 83, y: 119, width: 2, height: 2 });
      assert.ok(
        cells.items.every((c) => c.visible && !c.foundation && c.element === (c.y === 119 ? 'Dirt' : 'SandStone')),
      );
      await submit([83, 84].map((x) => ({ x, y: 119, action: 'dig' })));
    }
    if (phase === 'plots') {
      await submit(
        plots.map(({ x, y }) => ({ x, y, prefab: 'PlanterBox', materials: ['Dirt'] })),
        { Dirt: 500 },
      );
    }
    if (phase === 'plant') {
      const farms = await read(...plots.map((p) => ({ group: 'farm', ...p })));
      assert.ok(farms.every((f) => f.exists));
      const jobs = farms
        .filter((f) => !f.plant && !f.ordered)
        .map((f) => ({ action: 'plant', args: { ...xy(f.x, f.y), seed } }));
      if (jobs.length) await execute(...jobs);
    }
    if (phase === 'pump') {
      const [pump, cell, pipeCells] = await read(
        { group: 'machine', ...xy(83, 105) },
        { group: 'cells', x: 83, y: 107 },
        { group: 'pipes', x: 84, y: 106, width: 4 },
      );
      assert.ok(seconds >= 10 && pump.prefabId === 'LiquidPump' && pump.details.connected && pump.details.powered);
      assert.ok(
        ['CarbonDioxide', 'Oxygen', 'Vacuum'].includes(cell.items[0].element) &&
          pipeCells.items.every((c) => c.pipes.liquid?.massKg === 0),
      );
      await call('oni_record', {
        op: 'add',
        id: pipe,
        group: 'pipes',
        layer: 'liquid',
        ...xy(84, 106),
        width: 4,
        seconds: 90,
        interval: 0.2,
      });
      added = true;
      await execute({
        action: 'sandbox_paint',
        args: { ...xy(83, 107), element: 'Water', massKg: 60, temperatureK: 295 },
      });
    }
    if (seconds) await simulate(seconds, initial);
    if (phase === 'pump') {
      const data = await call('oni_history', { group: 'pipes', subscription: pipe, limit: 40 });
      console.log('pipe changes', JSON.stringify(data.rows.map((r) => [r.time, r.x, r.element, r.massKg])));
      assert.ok(data.rows.some((r) => r.event === 'changed' && r.element === 'Water' && r.massKg > 0));
    }
    if (phase !== 'inspect') await inspect();
  } finally {
    const state = await real.assist();
    assert.equal(initial.session, state.session);
    if (!state.paused) await execute({ action: 'pause' });
    if (added) await call('oni_record', { op: 'remove', id: pipe });
    if (phase === 'extension') {
      const [built] = await read({ group: 'farm', ...xy(102, 111) });
      console.log('extension', built);
      assert.ok(built.exists);
      if (!built.ordered && !built.plant) await execute({ action: 'plant', args: { ...xy(102, 111), seed } });
      await simulate(50, initial);
      const [result] = await read({ group: 'farm', ...xy(102, 111) });
      console.log('planted', result.plant, result.ordered);
    } else if (phase !== 'inspect' || seconds) await execute({ action: 'save' });
    const end = await real.assist();
    console.log('PAUSED', end.paused, end.speed, end.timeSeconds, end.session);
    assert.ok(end.paused && end.speed === initial.speed);
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

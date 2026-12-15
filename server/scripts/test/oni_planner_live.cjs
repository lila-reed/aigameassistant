/** 显式运行的实机规划回归。默认只读，--build 仅用于已授权的暂停测试沙盒。 */
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { OniTransport } = require('../ai_game_helper/lila_oni_mcp/transport.ts');
const { guardFrom, scopedTransport } = require('../ai_game_helper/lila_oni_mcp/duty_protocol.ts');
const { OniPlanner } = require('../ai_game_helper/lila_oni_mcp/planner.ts');
const { advanceWork } = require('../ai_game_helper/lila_oni_mcp/work.ts');
const target = { world: 0, x: 92, y: 111, prefab: 'PlanterBox' };
const submit = process.argv.includes('--build');
const warm = process.argv.includes('--warm');

/** 指定测试布局来自 20261213-MODTEST，其他存档只能自行指定只读样本。 */
async function run() {
  const real = new OniTransport();
  const initial = await real.assist();
  assert.equal(initial.saveId, 'fb6eff81ff924063a647c2bec45b6f29');
  assert.ok(initial.paused && !initial.online && (await real.memoryContext()).sandbox);
  const game = scopedTransport(real, guardFrom(initial));
  const planner = new OniPlanner(async (method, args) => {
    assert.ok(method === 'oni_query' || (submit && method === 'oni_execute'));
    const result = await game.call(method, method === 'oni_execute' ? { ...args, requestId: randomUUID() } : args);
    if (!result.ok) throw Error(JSON.stringify(result.data).slice(0, 400));
    return result.data;
  });
  async function plan(input) {
    const reply = await planner.invoke('oni_plan', { world: 0, ...input });
    assert.ok(reply.ok, JSON.stringify(reply.data));
    return reply.data;
  }
  try {
    const stock = async () =>
      (await real.call('oni_query', { queries: [{ group: 'world_resources', tag: 'Dirt' }] })).data.results[0].data;
    const before = await stock();
    if (before.inventoryReady === false) {
      const waiting = await planner.invoke('oni_plan', { op: 'budget', world: 0, items: [{ prefab: 'PlanterBox' }] });
      assert.equal(waiting.ok, false);
      assert.match(waiting.data.reason, /尚未就绪/);
      console.log('读档库存未就绪，已阻止把空表误报为缺料', before);
      if (!warm) throw new Error('仅授权的测试档可显式指定 --warm 预热');
      // 复用断线截止暂停和速度复原。本档有足够泥土，先让原生库存系统完成一轮统计。
      const rule = 'initial-stock-' + randomUUID();
      const count = await game.call('oni_watch', {
        id: rule,
        query: { group: 'world_resources', tag: 'Dirt' },
        path: 'amount',
        op: 'lt',
        value: 1,
        once: true,
      });
      assert.ok(count.ok);
      try {
        await new Promise((resolve) => setTimeout(resolve, 1900));
        const pending = await game.call('oni_watches', {});
        assert.ok(pending.ok && JSON.stringify(pending.data).includes(rule), '未就绪时库存零值不能触发监测');
      } finally {
        await game.call('oni_unwatch', { id: rule });
      }
      const work = await advanceWork(game, { material: 'Dirt', kg: 500, seconds: 5 }, AbortSignal.timeout(30000));
      console.log('试运行', work);
      for (let retry = 0; retry < 20 && (await stock()).inventoryReady === false; retry++)
        await new Promise((resolve) => setTimeout(resolve, 500));
      const inventory = await stock();
      console.log('库存就绪', inventory);
      assert.equal(inventory.inventoryReady, true);
      assert.ok(inventory.amount >= 500);
    }
    const sites = await plan({
      op: 'sites',
      x: 94,
      y: 116,
      prefab: 'MineralDeoxidizer',
      radius: 10,
      requireReachable: true,
    });
    assert.ok(
      sites.candidates.length > 0 && sites.candidates.every((i) => i.reachable),
      JSON.stringify(sites.rejected),
    );
    console.log('选址', sites.candidates.length, sites.costs.need);
    const budget = await plan({
      op: 'budget',
      items: [
        { prefab: 'Bed', count: 3 },
        { prefab: 'Wire', count: 3 },
      ],
    });
    assert.equal(
      Object.values(budget.need).reduce((a, b) => a + b, 0),
      675,
    );
    const wire = await plan({ op: 'route', kind: 'wire', from: { x: 94, y: 116 }, to: { x: 98, y: 116 } });
    assert.ok(wire.found && wire.build.length === 0);
    const liquid = await plan({ op: 'route', kind: 'liquid', from: { x: 90, y: 114 }, to: { x: 94, y: 114 } });
    assert.ok(liquid.found);
    const ladder = await plan({ op: 'route', kind: 'ladder', from: { x: 97, y: 111 }, to: { x: 97, y: 119 } });
    assert.ok(ladder.found && ladder.build.length === 0);
    console.log('规划电线 / 液管 / 梯子', wire.path.length, liquid.path.length, ladder.path.length);
    const sanitation = await plan({ op: 'module', name: 'latrine', x: 84, y: 116 });
    assert.equal(sanitation.check.completed.length, 2);
    const comparison = await plan({
      op: 'compare',
      maxWatts: 80,
      options: [
        { name: '超出预算', steps: [{ x: 96, y: 116, prefab: 'MineralDeoxidizer' }] },
        {
          name: '同层冲突',
          steps: [
            { x: 96, y: 116, prefab: 'Ladder' },
            { x: 96, y: 116, prefab: 'PlanterBox' },
          ],
        },
      ],
    });
    assert.ok(comparison.options.every((o) => !o.id && !o.ok));
    console.log(
      '拦截',
      comparison.options.map((o) => o.reasons),
    );
    const test = {
      op: 'module',
      name: 'planters',
      x: target.x,
      y: target.y,
      count: 1,
      materials: ['Dirt'],
      reserve: { Dirt: 500 },
      requireReachable: true,
    };
    const proposed = await plan(test);
    console.log('模板', proposed.check);
    if (!submit) return;
    if (proposed.check.id) {
      const commit = await planner.invoke('oni_commit', { id: proposed.check.id });
      console.log('提交回读', JSON.stringify(commit));
      assert.equal((await planner.invoke('oni_commit', { id: proposed.check.id })).ok, false);
      assert.ok(commit.ok);
    }
    const repeat = await plan(test);
    assert.ok(!repeat.check.id && (repeat.check.planned.length || repeat.check.completed.length));
    const progress = await advanceWork(game, { ...target, seconds: 90 }, AbortSignal.timeout(90000));
    console.log('等待验收', JSON.stringify(progress));
    assert.ok(progress.ok);
    assert.equal((await plan(test)).check.completed.length, 1);
  } finally {
    if ((await real.assist()).session === initial.session) {
      await game.call('oni_execute', { requestId: randomUUID(), actions: [{ action: 'pause' }] });
      const current = await real.assist();
      console.log(
        '末态',
        current.timeSeconds,
        current.paused,
        current.speed,
        current.active.map((i) => i.summary),
      );
      assert.ok(current.paused && current.speed === initial.speed);
    }
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

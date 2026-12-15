import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decideDuty,
  needsPlanning,
  readOnlyGoal,
  operatingContext,
  type DecisionPort,
} from '../ai_game_helper/lila_oni_mcp/decision.js';

/** 只提供受控回执，任何多余的推理或操作都会触发断言。 */
function model(choices: object[]) {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  const prompts: string[] = [];
  const port: DecisionPort = {
    async call(method, args) {
      calls.push({ method, args });
      if (method === 'oni_query') return { ok: true, results: [{ group: 'status', data: { paused: true } }] };
      if (method === 'oni_plan') return { ok: true, id: 'current-proposal', orders: [] };
      if (method === 'oni_commit')
        return { readback: [{ x: 7, y: 15, expected: 'PlanterBox', state: 'planned' }], deferred: ['plant'] };
      assert.fail('不应调用 ' + method);
    },
    async decide(_instruction, text) {
      prompts.push(text);
      assert.ok(choices.length, '额外推理');
      return JSON.stringify(choices.shift());
    },
    record() {},
  };
  return { port, calls, prompts };
}
const inspect = { phase: 'inspect' as const, incidents: [] };

test('多限制走通用规划，简单任务仍可选原快捷路径', () => {
  assert.equal(needsPlanning('建造研究站'), false);
  assert.equal(needsPlanning('建造研究站并且避开楼梯'), true);
  assert.equal(needsPlanning('建造研究站和手压泵'), true);
  assert.equal(needsPlanning('改善供氧'), true);
  assert.equal(needsPlanning('规划线路'), true);
});

test('把多个明确坐标一次批读，原生 cells 不带 world', async () => {
  const { port, calls, prompts } = model([{ text: '继续观察' }]);
  await decideDuty(
    port,
    inspect,
    '世界0检查设备 (10,12) 的 machine、绿藻库存，以及 (11，12) 与 (19,12) 的 cells',
    '',
    true,
  );
  assert.deepEqual(calls[0].args.queries, [
    { group: 'status' },
    { group: 'machine', world: 0, x: 10, y: 12 },
    { group: 'cells', x: 11, y: 12 },
    { group: 'cells', x: 19, y: 12 },
    { group: 'world_resources', tag: 'Algae' },
  ]);
  assert.equal(calls.length, 1);
  assert.equal(prompts.length, 1);
});

test('只读选择不能执行操作，通用规划不得绕过工地检查直接建造', async () => {
  const action = { text: '提交', actions: [{ action: 'build', args: { world: 0, x: 7, y: 15, prefab: 'Bed' } }] };
  for (const change of [action, { text: '下单', commit: 'unknown' }, { text: '等待', follow: {} }]) {
    const m = model([change]);
    assert.equal((await decideDuty(m.port, inspect, '只查方案', '', true)).blocked, true);
    assert.deepEqual(
      m.calls.map((c) => c.method),
      ['oni_query'],
    );
  }
  const m = model([action, { text: '没有合适的地点' }]);
  await decideDuty(m.port, { phase: 'act', incidents: [] }, '建造床铺', '');
  assert.deepEqual(
    m.calls.map((c) => c.method),
    ['oni_query'],
  );
});

test('唯一候选由宿主绑定，回读只称已排单，延后步骤不得误报完成', async () => {
  const m = model([
    { text: '检查方案', plan: { op: 'validate' } },
    { text: '预留物资足够', commit: 'current' },
  ]);
  const result = await decideDuty(m.port, { phase: 'act', incidents: [] }, '按约束建造', '', true);
  assert.equal(result.blocked, false);
  assert.match(result.text, /已排单/);
  assert.match(result.text, /前置工程/);
  assert.doesNotMatch(result.text, /已竣工|已验收/);
  assert.deepEqual(m.calls.at(-1), { method: 'oni_commit', args: { id: 'current-proposal' } });
});

test('重复补查触发上限，用户无需替助手查游戏', async () => {
  const choice = { text: '检查', queries: [{ group: 'crew' }] };
  const m = model([{ text: '请先提供库存和其他数据' }, choice, choice]);
  const result = await decideDuty(m.port, inspect, '核查现场', '', true);
  assert.equal(result.blocked, true);
  assert.equal(m.calls.length, 2);
  assert.equal(m.prompts.length, 3);
});

test('只交叉核对同批次已确认的制氧机及库存，冷启动和多设备不猜测', () => {
  const machine = {
    group: 'machine',
    data: { prefabId: 'MineralDeoxidizer', working: true, inventory: [{ element: 'Algae', massKg: 60 }] },
  };
  const supply = { group: 'world_resources', data: { inventoryReady: true, tag: 'Algae', amount: 950 } };
  const confirmed = operatingContext([machine, supply]);
  assert.match(confirmed, /生产端正常/);
  assert.equal(operatingContext([machine, machine, supply]), '');
  assert.equal(operatingContext([machine]), '');
  assert.equal(operatingContext([{ group: 'machine', data: { ...machine.data, prefabId: 'Other' } }, supply]), '');
  machine.data.working = false;
  machine.data.inventory = [];
  supply.data.amount = 0;
  assert.match(operatingContext([machine, supply]), /没有原料/);
  supply.data.inventoryReady = false;
  assert.match(operatingContext([machine, supply]), /统计未完成/);
});

test('只读允许纯文字，写入请求不得从非结构化文本中提取操作', async () => {
  const m = model([]);
  m.port.decide = async () => '已检查设备。';
  assert.equal((await decideDuty(m.port, inspect, '只读', '')).text, '已检查设备。');
  const result = await decideDuty(m.port, { phase: 'act', incidents: [] }, '执行', '');
  assert.equal(result.blocked, true);
  assert.deepEqual(
    m.calls.map((c) => c.method),
    ['oni_query', 'oni_query'],
  );
});

test('网页与游戏内目标一致识别只读语义，禁止挖掘仍允许预演地上建筑', async () => {
  for (const prompt of ['禁止操作', '只核查停机原因', '仅做选址', '不要改动设施', '只规划，不下单']) {
    assert.equal(readOnlyGoal(prompt), true, prompt);
  }
  assert.equal(readOnlyGoal('建造一张床，不能开挖'), false);
  const m = model([
    { text: '先挖', plan: { op: 'validate', allowDig: true } },
    { text: '核对', plan: { op: 'validate', allowDig: false } },
    { text: '没有合适的位置' },
  ]);
  await decideDuty(m.port, { phase: 'act', incidents: [] }, '建造一张床，不能开挖', '', true);
  const plans = m.calls.filter((c) => c.method === 'oni_plan');
  assert.equal(plans.length, 1);
  assert.equal(plans[0].args.allowDig, false);
});

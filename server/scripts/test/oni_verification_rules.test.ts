import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateProbe, PLAN, probeQuery, settings } from '../ai_game_helper/lila_oni_mcp/verification_rules.js';

test('计划校验及按 MOD 查询组生成单探针', () => {
  const cell = PLAN.parse({
    goal: '确认液体',
    afterCycles: 2,
    probe: { kind: 'cell', x: 4, y: 5, field: 'element', op: 'eq', value: 'Water' },
  });
  assert.deepEqual(probeQuery(cell, 3), { group: 'cells', x: 4, y: 5, width: 1, height: 1 });
  const machine = PLAN.parse({
    goal: '确认设备运行',
    afterCycles: 2,
    probe: { kind: 'machine', x: 9, y: 8, field: 'details.powered', op: 'eq', value: true },
  });
  assert.deepEqual(probeQuery(machine, 3), { group: 'machine', world: 3, x: 9, y: 8 });
  assert.equal(probeQuery({ goal: '只提醒', afterCycles: 1 }, 3), undefined);
  assert.equal(probeQuery({ ...cell, probe: { ...cell.probe!, field: 'invented' } }, 3), undefined);
});

test('对实际 MOD 数据判定液体、质量和设备状态', () => {
  const liquid = PLAN.parse({
    goal: '水',
    afterCycles: 1,
    probe: { kind: 'cell', x: 1, y: 2, field: 'element', op: 'eq', value: 'Water' },
  });
  assert.deepEqual(evaluateProbe(liquid, { items: [{ visible: true, element: 'Water', massKg: 12.5 }] }), {
    matched: true,
    actual: 'Water',
  });
  const mass = PLAN.parse({
    goal: '质量',
    afterCycles: 1,
    probe: { kind: 'cell', x: 1, y: 2, field: 'massKg', op: 'gte', value: 10 },
  });
  assert.deepEqual(evaluateProbe(mass, { items: [{ visible: true, element: 'Water', massKg: 12.5 }] }), {
    matched: true,
    actual: 12.5,
  });
  const powered = PLAN.parse({
    goal: '供电',
    afterCycles: 1,
    probe: { kind: 'machine', x: 1, y: 2, field: 'details.powered', op: 'eq', value: true },
  });
  assert.deepEqual(evaluateProbe(powered, { found: true, details: { powered: true, wattsUsed: 8 } }), {
    matched: true,
    actual: true,
  });
});

test('缺失、错误类型和非白名单字段不能误判成功', () => {
  const probe = PLAN.parse({
    goal: '功耗',
    afterCycles: 1,
    probe: { kind: 'machine', x: 1, y: 2, field: 'details.wattsUsed', op: 'gte', value: 1 },
  });
  assert.deepEqual(evaluateProbe(probe, { found: true, details: {} }), { matched: null });
  assert.deepEqual(evaluateProbe(probe, { found: true, details: { wattsUsed: '8' } }), { matched: null });
  assert.deepEqual(evaluateProbe(probe, { found: false, details: { wattsUsed: 8 } }), { matched: null });
  assert.deepEqual(evaluateProbe(probe, undefined), { matched: null });
  assert.throws(() => PLAN.parse({ goal: '无目标期限', afterCycles: 0 }));
  assert.equal(
    PLAN.parse({
      goal: '持续探测',
      afterCycles: 0,
      probe: { kind: 'machine', x: 10, y: 99999, field: 'details.powered', op: 'eq', value: true },
    }).afterCycles,
    0,
  );
  assert.throws(() =>
    PLAN.parse({
      goal: '错误操作符',
      afterCycles: 1,
      probe: { kind: 'cell', x: 0, y: 0, field: 'element', op: 'gte', value: 'Water' },
    }),
  );
  assert.throws(() =>
    PLAN.parse({
      goal: '越界坐标',
      afterCycles: 1,
      probe: { kind: 'cell', x: 100000, y: 0, field: 'element', op: 'eq', value: 'Water' },
    }),
  );
  const wrongEqType = PLAN.parse({
    goal: '运行状态',
    afterCycles: 1,
    probe: { kind: 'machine', x: 1, y: 2, field: 'details.powered', op: 'eq', value: false },
  });
  assert.deepEqual(evaluateProbe(wrongEqType, { found: true, details: { powered: 'true' } }), { matched: null });
  const invisible = PLAN.parse({
    goal: '看不见',
    afterCycles: 1,
    probe: { kind: 'cell', x: 1, y: 2, field: 'element', op: 'eq', value: 'Water' },
  });
  assert.deepEqual(evaluateProbe(invisible, { items: [{ visible: false, element: 'Water' }] }), { matched: null });
  assert.equal(settings.events.probe, true);
});

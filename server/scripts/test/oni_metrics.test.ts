import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMetrics, GAME_BUILD, METRICS, verifiedMetrics } from '../ai_game_helper/lila_oni_mcp/metrics.js';

test('空统计和旧记录补值通过 schema，旧默认难度、版本和时间均标记为历史', () => {
  const empty = createMetrics(false);
  assert.equal(METRICS.safeParse(empty).success, true);
  assert.equal(empty.saves.count, 0);
  assert.equal(empty.recentValidAt, null);

  const legacy = createMetrics(true);
  assert.equal(METRICS.safeParse(legacy).success, true);
  assert.equal(legacy.saves.count, 1);
  assert.equal(legacy.builds.values[0], GAME_BUILD);
  assert.equal(legacy.builds.provenance, 'legacy');
  assert.equal(legacy.difficulty.byDimension.ImmuneSystem.values[0], 'Strong');
  assert.equal(legacy.difficulty.byDimension.CalorieBurn.values[0], 'Default');
  assert.equal(legacy.difficulty.byDimension.ImmuneSystem.provenance, 'legacy');
  assert.ok(legacy.recentValidAt);
});

test('存档验证记录摘要并按存档去重，保留各难度维度、环境范围、版本和最近有效时间', () => {
  const scope = {
    saveId: 'private-save-id',
    levels: { CalorieBurn: 'Easy', Stress: 'Default' },
    sandbox: false,
    build: 'U61-test',
  };
  const first = verifiedMetrics(createMetrics(false), scope, ['Terra', 'Temperate']);
  assert.equal(first.saves.count, 1);
  assert.notEqual(first.saves.digests[0], scope.saveId);
  assert.match(first.saves.digests[0], /^[a-f0-9]{64}$/);
  assert.deepEqual(first.difficulty.byDimension.CalorieBurn.values, ['Easy']);
  assert.deepEqual(first.difficulty.byDimension.Stress.values, ['Default']);
  assert.deepEqual(first.environments.values, ['normal', 'Terra', 'Temperate']);
  assert.deepEqual(first.builds.values, ['U61-test']);
  assert.equal(first.environments.evidenceCount, 1);
  assert.equal(first.recentValidAt, new Date(first.recentValidAt!).toISOString());

  const repeat = verifiedMetrics(first, scope, ['Terra', 'Temperate']);
  assert.equal(repeat.saves.count, 1);
  assert.equal(repeat.environments.evidenceCount, 1);
  assert.equal(repeat.difficulty.byDimension.CalorieBurn.evidenceCount, 1);
  assert.equal(repeat.builds.evidenceCount, 1);
  assert.equal(METRICS.safeParse(repeat).success, true);
});

test('实证难度覆盖历史补值并区分新增存档', () => {
  const first = verifiedMetrics(
    createMetrics(true),
    { saveId: 'save-a', levels: { CalorieBurn: 'Easy' }, sandbox: true },
    ['Terra'],
  );
  assert.equal(first.saves.count, 2);
  assert.deepEqual(first.difficulty.byDimension.CalorieBurn.values, ['Default', 'Easy']);
  assert.equal(first.difficulty.byDimension.CalorieBurn.provenance, 'observed');
  assert.equal(first.environments.provenance, 'observed');
  assert.ok(first.environments.values.includes('sandbox'));
  const second = verifiedMetrics(first, { saveId: 'save-b', levels: { CalorieBurn: 'Hard' }, sandbox: false }, [
    'Arboria',
  ]);
  assert.equal(second.saves.count, 3);
  assert.equal(second.environments.evidenceCount, 2);
  assert.equal(second.difficulty.byDimension.CalorieBurn.evidenceCount, 2);
  assert.deepEqual(second.difficulty.byDimension.CalorieBurn.values, ['Default', 'Easy', 'Hard']);
});

test('schema拒绝不合规摘要、未知属性和非法证据计数', () => {
  const metrics = createMetrics(false);
  assert.equal(METRICS.safeParse({ ...metrics, extra: true }).success, false);
  assert.equal(METRICS.safeParse({ ...metrics, saves: { count: 1, digests: ['plain-save-id'] } }).success, false);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessTimeline, TIMELINE, type Timeline } from '../ai_game_helper/lila_oni_mcp/timeline.js';

const BASE: Timeline = { cycle: 20, timeSeconds: 123456, world: 0 };

test('时间线 schema 只接受完整、有限且非负的字段', () => {
  assert.deepEqual(TIMELINE.parse(BASE), BASE);
  for (const value of [
    { cycle: 20, timeSeconds: 10 },
    { ...BASE, cycle: 1.5 },
    { ...BASE, timeSeconds: Number.NaN },
    { ...BASE, world: -1 },
  ]) assert.equal(TIMELINE.safeParse(value).success, false);
});

test('同世界且少于五周期时为近期，五周期边界需要复核', () => {
  assert.deepEqual(assessTimeline(BASE, { ...BASE, cycle: 24, timeSeconds: BASE.timeSeconds + 1 }),
    { state: 'recent', recheck: false, deltaCycles: 4 });
  assert.deepEqual(assessTimeline(BASE, { ...BASE, cycle: 25, timeSeconds: BASE.timeSeconds + 1 }),
    { state: 'distant', recheck: true, deltaCycles: 5 });
});

test('时间回退超过一秒需要复核，一秒容差内不算回退', () => {
  assert.equal(assessTimeline(BASE, { ...BASE, timeSeconds: BASE.timeSeconds - 1 }).state, 'recent');
  assert.deepEqual(assessTimeline(BASE, { ...BASE, timeSeconds: BASE.timeSeconds - 1.01 }),
    { state: 'rollback', recheck: true, deltaCycles: 0 });
});

test('世界切换和不完整位置都要求复核', () => {
  assert.deepEqual(assessTimeline(BASE, { ...BASE, world: 1 }),
    { state: 'world', recheck: true, deltaCycles: 0 });
  assert.deepEqual(assessTimeline(undefined, BASE), { state: 'unknown', recheck: true });
  assert.deepEqual(assessTimeline(BASE, undefined), { state: 'unknown', recheck: true });
  assert.deepEqual(assessTimeline(BASE, { ...BASE, timeSeconds: Number.NaN }), { state: 'unknown', recheck: true });
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findRoute, type SurveyGrid } from '../ai_game_helper/lila_oni_mcp/grid_route.js';

function grid(rows: string[], leftX = 0): SurveyGrid {
  return {
    world: 0,
    leftX,
    rightX: leftX + rows[0].length - 1,
    rows: rows.map((s, i) => `${rows.length - i - 1} ${s}`),
    origin: { x: leftX, y: 0 },
    buildings: {},
  };
}

test('wire 走独立层穿越固体，并偏好复用已有同层格', () => {
  const map = grid(['.....', '..#..', '.....']);
  const result = findRoute(map, {
    from: { x: 0, y: 1 },
    to: { x: 4, y: 1 },
    kind: 'wire',
    existing: [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ],
  });
  assert.equal(result.found, true);
  assert.deepEqual(
    result.path.map((p) => p.y),
    [1, 1, 1, 1, 1],
  );
  assert.deepEqual(result.build, [
    { x: 3, y: 1 },
    { x: 4, y: 1 },
  ]);
});

test('walk 必须有头部空间和地面支撑，允许挖通固体但不浮空', () => {
  const result = findRoute(grid(['.....', '.....', '#####']), {
    from: { x: 0, y: 1 },
    to: { x: 4, y: 1 },
    kind: 'walk',
  });
  assert.equal(result.found, true);
  const floating = findRoute(grid(['.....', '.....', '.....']), {
    from: { x: 0, y: 1 },
    to: { x: 4, y: 1 },
    kind: 'walk',
  });
  assert.equal(floating.found, false);
});

test('ladder 仅建议同列连续梯，并可为清空格给出建造候选', () => {
  const map = grid(['.', '.', '.']);
  const route = findRoute(map, { from: { x: 0, y: 0 }, to: { x: 0, y: 2 }, kind: 'ladder' });
  assert.deepEqual(route.build, [
    { x: 0, y: 1 },
    { x: 0, y: 2 },
  ]);
  assert.equal(findRoute(map, { from: { x: 0, y: 0 }, to: { x: 1, y: 2 }, kind: 'ladder' }).found, false);
});

test('禁止未知、液体、坍塌沙和避让格，无法绕行时清楚失败', () => {
  const result = findRoute(grid(['~!S?.']), { from: { x: 0, y: 0 }, to: { x: 4, y: 0 }, kind: 'gas' });
  assert.equal(result.found, false);
  assert.match(result.reason!, /不存在/);
});

test('允许挖掘仅增加 dig 候选；默认不自动挖掘', () => {
  const map = grid(['.+.']);
  assert.equal(findRoute(map, { from: { x: 0, y: 0 }, to: { x: 2, y: 0 }, kind: 'gas' }).found, false);
  const route = findRoute(map, { from: { x: 0, y: 0 }, to: { x: 2, y: 0 }, kind: 'gas', allowDig: true });
  assert.equal(route.found, true);
  assert.deepEqual(route.dig, [{ x: 1, y: 0 }]);
});

test('不能穿过实心墙或未探索起点，明确允许开挖时检查两格净高', () => {
  const map = grid(['.....', '..R..', '..R..', '#####']);
  const args = { from: { x: 0, y: 1 }, to: { x: 4, y: 1 }, kind: 'walk' as const };
  assert.equal(findRoute(map, args).found, false);
  assert.deepEqual(findRoute(map, { ...args, allowDig: true }).dig, [
    { x: 2, y: 1 },
    { x: 2, y: 2 },
  ]);
  assert.equal(findRoute(grid(['?....']), { kind: 'wire', from: { x: 0, y: 0 }, to: { x: 4, y: 0 } }).found, false);
});

test('岩石中的梯路起点也要单独挖通', () => {
  const result = findRoute(grid(['.', '.', 'R']), {
    from: { x: 0, y: 0 },
    to: { x: 0, y: 2 },
    kind: 'ladder',
    allowDig: true,
  });
  assert.equal(result.found, true);
  assert.deepEqual(result.dig, [{ x: 0, y: 0 }]);
});

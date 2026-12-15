import assert from 'node:assert/strict';
import test from 'node:test';
import { budgetFor, type BudgetItem } from '../ai_game_helper/lila_oni_mcp/plan_budget.js';

const item = (
  id: string,
  massKg: number[],
  choices: string[][],
  available: { tag: string; amount: number }[][],
  extra: Partial<BudgetItem> = {},
): BudgetItem => ({ id, prefab: 'TestBuilding', massKg, choices, available, ...extra });

test('uses common material preference and does not add repeated inventory snapshots', () => {
  const a = item(
    'a',
    [10],
    [['SandStone', 'Dirt']],
    [
      [
        { tag: 'SandStone', amount: 10 },
        { tag: 'Dirt', amount: 20 },
      ],
    ],
  );
  const b = item(
    'b',
    [10],
    [['SandStone', 'Dirt']],
    [
      [
        { tag: 'SandStone', amount: 10 },
        { tag: 'Dirt', amount: 20 },
      ],
    ],
  );
  const result = budgetFor([a, b]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.materials, { a: ['SandStone'], b: ['Dirt'] });
});

test('assigns shared stock to a restricted building before flexible demand', () => {
  const stock = [
    [
      { tag: 'Cuprite', amount: 10 },
      { tag: 'Dirt', amount: 10 },
    ],
  ];
  const flexible = item('flex', [10], [['Cuprite', 'Dirt']], stock);
  const restricted = item('fixed', [10], [['Cuprite']], stock);
  const result = budgetFor([flexible, restricted]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.materials, { fixed: ['Cuprite'], flex: ['Dirt'] });
});

test('strictly applies requested materials, exclusions, and reserves', () => {
  const x = item(
    'x',
    [8],
    [['SandStone', 'Dirt']],
    [
      [
        { tag: 'SandStone', amount: 10 },
        { tag: 'Dirt', amount: 20 },
      ],
    ],
    { materials: ['SandStone'] },
  );
  assert.equal(budgetFor([x], { exclude: ['SandStone'] }).ok, false);
  const reserved = budgetFor([x], { reserve: { SandStone: 3 } });
  assert.equal(reserved.ok, false);
  assert.ok(reserved.short['SandStone']);
});

test('reports stock shortages and does not credit generation against peak consumption', () => {
  const x = item('x', [12], [['Cuprite']], [[{ tag: 'Cuprite', amount: 7 }]], { consumeW: 120, produceW: 500 });
  const result = budgetFor([x], { maxWatts: 100 });
  assert.equal(result.ok, false);
  assert.equal(result.consumeW, 120);
  assert.equal(result.produceW, 500);
  assert.ok(result.short['Cuprite']);
  assert.match(result.reasons.join(' '), /不以发电量抵消峰值需求/);
});

test('counts multiple groups and buildings cumulatively', () => {
  const x = item('multi', [4, 6], [['Dirt'], ['Dirt']], [[{ tag: 'Dirt', amount: 13 }], [{ tag: 'Dirt', amount: 13 }]]);
  const y = item('second', [3], [['Dirt']], [[{ tag: 'Dirt', amount: 13 }]]);
  const result = budgetFor([x, y]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.materials, { multi: ['Dirt', 'Dirt'], second: ['Dirt'] });
  assert.equal(result.need.Dirt, 13);
});

test('多分类严格遵照原生顺序，保留量和消耗量分列显示', () => {
  const a = item(
    'two',
    [100, 50],
    [['SandStone', 'Dirt'], ['Cuprite']],
    [[{ tag: 'Dirt', amount: 1250 }], [{ tag: 'Cuprite', amount: 60 }]],
  );
  const budget = budgetFor([a], { reserve: { Dirt: 500 } });
  assert.deepEqual(budget.materials.two, ['Dirt', 'Cuprite']);
  assert.deepEqual(
    budget.balance.find((row) => row.tag === 'Dirt'),
    { tag: 'Dirt', beforeKg: 1250, usedKg: 100, afterKg: 1150, reserveKg: 500, reserveMet: true },
  );
  assert.equal(budgetFor([{ ...a, materials: ['Cuprite', 'Dirt'] }]).ok, false);
  assert.equal(budgetFor([{ ...a, materials: ['Dirt'] }]).ok, false);
});

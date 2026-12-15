import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { analyzeFoodFiles, analyzeFoodWindows, type FoodMonitorRow } from './oni_longrun_food.js';

// 优先验证本项目的长测记录，也支持迁移前保留的只读证据。
const local = resolve(dirname(fileURLToPath(import.meta.url)), '../../../.bin/longrun');
const LONGRUN = existsSync(local) ? local : process.env.ONI_EVIDENCE_DIR ?? local;
const SAVE = 'save-food';
const SESSION = 'session-food';
const GENERATION = 'generation-food';
const END_REASON = String.fromCodePoint(0x6e38, 0x620f, 0x5185, 0x65f6, 0x95f4, 0x4e0a, 0x9650, 0x8fbe, 0x5230, 0x3002);

type FoodSpec = { id: number; prefab: string; kcal: number; location?: string; reachable?: boolean; allowed?: boolean; fresh?: string; nonRotting?: boolean; permitted?: number[] | null; poison?: boolean; production?: boolean; reserved?: number };
type MeterSpec = { id: number; prefab: string; kcal: number };

function sample(time: number, foods: FoodSpec[], meter: MeterSpec[], calories = 1000, identity: { save?: string; session?: string; generation?: string } = {}): FoodMonitorRow {
  return {
    saveId: identity.save ?? SAVE, session: identity.session ?? SESSION, world: 0, gameTimeSeconds: time,
    queries: [
      { query: { group: 'status' }, data: { cycle: Math.floor(time / 600), timeSeconds: time } },
      { query: { group: 'food_access', world: 0 }, data: {
        offset: 0, total: foods.length, totalVisibleFoodInstances: foods.length,
        items: foods.map((food) => ({
          id: food.id, world: 0, prefab: food.prefab, location: food.location ?? 'storage', massKg: 1,
          caloriesKcal: food.kcal, edibleComponent: true, nativeEatChoreAllowed: food.allowed ?? true,
          canNavigateToByAnyDuplicantCached: food.reachable ?? true, reservedAmount: food.reserved ?? 0,
          ...(food.nonRotting === undefined ? {} : { nativeNonRotting: food.nonRotting }),
          ...(food.permitted === undefined ? {} : { permittedDuplicantIds: food.permitted }),
          productionStorage: food.production ?? false, freshness: { state: food.fresh ?? 'fresh' },
          disease: { foodPoisoning: food.poison ?? false },
        })),
      } },
      { query: { group: 'production_meter', world: 0 }, data: {
        generation: identity.generation ?? GENERATION,
        installed: true, foodCountersComplete: true,
        foodKcal: meter.map((entry) => ({ world: 0, duplicantId: entry.id, foodPrefab: entry.prefab, actualKcalSinceReset: entry.kcal })),
      } },
      { query: { group: 'duplicants', world: 0 }, data: {
        count: 1, items: [{ id: 11, world: 0, calories, health: 100, breath: 100, stamina: 80 }],
      } },
    ],
  };
}

function windowRows(rows: FoodMonitorRow[], ending: Partial<FoodMonitorRow> = {}): FoodMonitorRow[] {
  return [...rows, { kind: 'end', ok: true, paused: true, restoredSpeed: true, reason: END_REASON, gameTimeSeconds: rows.at(-1)?.gameTimeSeconds, ...ending }];
}

function addCropMeter(row: FoodMonitorRow, generation: string, harvests: Record<string, unknown>[], overrides: Record<string, unknown> = {}) {
  (row.queries as Record<string, unknown>[]).push({ query: { group: 'crop_meter', world: 0 }, data: { generation, installed: true, world: 0, offset: 0, total: harvests.length, harvests, ...overrides } });
}

test('food inventory uses exclusive conservative classes and prefab-local residuals', () => {
  const rows = windowRows([
    sample(10, [
      { id: 1, prefab: 'Meal', kcal: 100 }, { id: 2, prefab: 'Fruit', kcal: 50 },
      { id: 3, prefab: 'Meal', kcal: 40, reachable: false },
      { id: 4, prefab: 'Meal', kcal: 80, production: true },
      { id: 5, prefab: 'Meal', kcal: 60, location: 'duplicant_inventory' },
      { id: 6, prefab: 'Meal', kcal: 100, reserved: 0.25 },
    ], [{ id: 11, prefab: 'Meal', kcal: 0 }, { id: 11, prefab: 'Fruit', kcal: 0 }], 1000),
    sample(20, [
      { id: 1, prefab: 'Meal', kcal: 80 }, { id: 2, prefab: 'Fruit', kcal: 70 },
      { id: 3, prefab: 'Meal', kcal: 40, reachable: false },
      { id: 4, prefab: 'Meal', kcal: 80, production: true },
      { id: 5, prefab: 'Meal', kcal: 60, location: 'duplicant_inventory' },
      { id: 6, prefab: 'Meal', kcal: 100, reserved: 0.25 },
    ], [{ id: 11, prefab: 'Meal', kcal: 20 }, { id: 11, prefab: 'Fruit', kcal: 0 }], 980),
  ]);
  const result = analyzeFoodWindows([{ name: 'synthetic', rows }]);
  const report = result.windows[0];
  assert.equal(report.identityValid, true);
  assert.equal(report.formalPass, true);
  assert.equal(report.sampledGameSeconds, 10);
  assert.equal(report.peopleStart, 1);
  assert.equal(report.peopleEnd, 1);
  const meal = report.prefabs.find((entry) => entry.foodPrefab === 'Meal')!;
  const fruit = report.prefabs.find((entry) => entry.foodPrefab === 'Fruit')!;
  assert.equal(meal.startClasses?.sterileReachableKcal, 100);
  assert.equal(meal.startClasses?.inaccessibleKcal, 40);
  assert.equal(meal.startClasses?.productionStorageKcal, 80);
  assert.equal(meal.startClasses?.carriedKcal, 60);
  assert.equal(meal.startClasses?.reservedKcal, 25);
  assert.equal(meal.actualIngestedKcal, 20);
  assert.equal(meal.netReplenishmentResidualKcal, 0);
  assert.equal(fruit.actualIngestedKcal, 0);
  assert.equal(fruit.netReplenishmentResidualKcal, 20);
  assert.equal(report.duplicants[0].actualIngestedKcal, 20);
  assert.equal(report.duplicants[0].bodyCaloriesDelta, -20);
  assert.match(result.markdown, /不.*收成|残差.*不是收成/);
});

test('missing counter baseline, incomplete snapshots, large gaps, and identity changes stay unknown', () => {
  const first = sample(0, [{ id: 1, prefab: 'Meal', kcal: 100 }], [], 1000);
  const second = sample(20, [{ id: 1, prefab: 'Meal', kcal: 90 }], [{ id: 11, prefab: 'Meal', kcal: 10 }], 990);
  const result = analyzeFoodWindows([{ name: 'gap', rows: windowRows([first, second]) }], 10);
  assert.equal(result.windows[0].formalPass, false);
  assert.equal(result.windows[0].prefabs[0].actualIngestedKcal, undefined);
  assert.equal(result.windows[0].prefabs[0].netReplenishmentResidualKcal, undefined);
  assert.ok(result.windows[0].warnings.some((warning) => warning.includes('exceeds')));

  const changed = analyzeFoodWindows([{ name: 'identity', rows: windowRows([
    sample(1, [{ id: 1, prefab: 'Meal', kcal: 100 }], [{ id: 11, prefab: 'Meal', kcal: 1 }]),
    sample(2, [{ id: 1, prefab: 'Meal', kcal: 99 }], [{ id: 11, prefab: 'Meal', kcal: 2 }], 999, { generation: 'new-generation' }),
  ]) }]);
  assert.equal(changed.windows[0].identityValid, false);
  assert.equal(changed.windows[0].duplicants[0].actualIngestedKcal, undefined);
  assert.equal(changed.windows[0].duplicants[0].bodyCaloriesDelta, undefined);
  assert.equal(changed.accumulatedGameSeconds, 0);
});

test('native no-rot food is reachable and crop output deltas require actual continuous source counters', () => {
  const first = sample(10, [{ id: 1, prefab: 'BasicForagePlant', kcal: 500, fresh: 'unknown', nonRotting: true }], [{ id: 11, prefab: 'BasicForagePlant', kcal: 0 }]);
  const last = sample(20, [{ id: 1, prefab: 'BasicForagePlant', kcal: 400, fresh: 'unknown', nonRotting: true }], [{ id: 11, prefab: 'BasicForagePlant', kcal: 100 }], 900);
  const counter = (instances: number, units: number, kcal: number) => ({
    world: 0, sourceInstanceId: 22, sourceKey: '0|22|1', sourcePrefab: 'BasicForagePlant', sourceX: 10, sourceY: 20,
    sourceVisibleAtObservation: true, origin: 'cultivated', productPrefab: 'BasicForagePlant',
    actualFruitInstancesSinceReset: instances, actualUnitsSinceReset: units, unitsKnown: true,
    actualKcalSinceReset: kcal, kcalKnown: true, lastFruitInstanceId: instances ? 300 + instances : null,
    lastGameSeconds: instances ? 19 : null,
  });
  addCropMeter(first, 'crop-generation', [counter(2, 4, 800)]);
  addCropMeter(last, 'crop-generation', [counter(4, 9, 1800)]);
  const result = analyzeFoodWindows([{ name: 'harvest', rows: windowRows([first, last]) }]);
  assert.equal(result.windows[0].prefabs[0].startClasses?.sterileReachableKcal, 500);
  assert.equal(result.windows[0].cropMeterSamples, 2);
  assert.deepEqual(result.windows[0].cropYields.map((yieldRow) => ({ origin: yieldRow.origin, product: yieldRow.productPrefab, fruits: yieldRow.actualFruitInstances, units: yieldRow.actualUnits, kcal: yieldRow.actualKcal })), [
    { origin: 'cultivated', product: 'BasicForagePlant', fruits: 2, units: 5, kcal: 1000 },
  ]);
  assert.match(result.markdown, /原生实际作物产出/);
});

test('permittedDuplicantIds excludes foods with no eligible current-world duplicant and preserves legacy records', () => {
  const foods = [
    { id: 1, prefab: 'Meal', kcal: 100, permitted: [11] },
    { id: 2, prefab: 'LegacyMeal', kcal: 50 },
    { id: 3, prefab: 'NoOneCanEat', kcal: 70, permitted: [] },
    { id: 4, prefab: 'OtherWorldDiet', kcal: 80, permitted: [99] },
    { id: 5, prefab: 'UnknownDiet', kcal: 90, permitted: null },
  ];
  const result = analyzeFoodWindows([{ name: 'diet', rows: windowRows([
    sample(1, foods, [], 1000), sample(2, foods, [], 1000),
  ]) }]);
  const byName = new Map(result.windows[0].prefabs.map((item) => [item.foodPrefab, item.startClasses]));
  assert.equal(byName.get('Meal')?.sterileReachableKcal, 100);
  assert.equal(byName.get('LegacyMeal')?.sterileReachableKcal, 50);
  assert.equal(byName.get('NoOneCanEat')?.sterileReachableKcal, 0);
  assert.equal(byName.get('NoOneCanEat')?.inaccessibleKcal, 70);
  assert.equal(byName.get('OtherWorldDiet')?.sterileReachableKcal, 0);
  assert.equal(byName.get('UnknownDiet')?.otherRiskKcal, 90);
  assert.match(result.markdown, /legacy food_access|permittedDuplicantIds/);
});

test('food counters infer only covered zero baselines and complete empty windows as zero', () => {
  const first = sample(10, [{ id: 1, prefab: 'Meal', kcal: 1000 }], []);
  const second = sample(20, [{ id: 1, prefab: 'Meal', kcal: 1000 }], [{ id: 11, prefab: 'Meal', kcal: 275 }]);
  const inferred = analyzeFoodWindows([{ name: 'covered-first-intake', rows: windowRows([first, second]) }]).windows[0];
  assert.equal(inferred.duplicants[0].actualIngestedKcal, 275);
  assert.equal(inferred.prefabs.find((entry) => entry.foodPrefab === 'Meal')?.actualIngestedKcal, 275);

  const idle = analyzeFoodWindows([{ name: 'covered-no-meal', rows: windowRows([
    sample(30, [], []), sample(40, [], []),
  ]) }]).windows[0];
  assert.equal(idle.duplicants[0].actualIngestedKcal, 0);

  const legacyA = sample(50, [], []); const legacyB = sample(60, [], []);
  delete (legacyA.queries as any[]).find((query) => query.query.group === 'production_meter').data.foodCountersComplete;
  delete (legacyB.queries as any[]).find((query) => query.query.group === 'production_meter').data.foodCountersComplete;
  const legacy = analyzeFoodWindows([{ name: 'legacy-no-coverage', rows: windowRows([legacyA, legacyB]) }]).windows[0];
  assert.equal(legacy.duplicants[0].actualIngestedKcal, undefined);

  const disabledA = sample(55, [], []); const disabledB = sample(65, [], [{ id: 11, prefab: 'Meal', kcal: 100 }]);
  for (const row of [disabledA, disabledB])
    (row.queries as any[]).find((query) => query.query.group === 'production_meter').data.foodCountersComplete = false;
  const disabled = analyzeFoodWindows([{ name: 'coverage-false', rows: windowRows([disabledA, disabledB]) }]).windows[0];
  assert.equal(disabled.duplicants[0].actualIngestedKcal, undefined);

  const gapA = sample(70, [], [{ id: 11, prefab: 'Meal', kcal: 100 }]);
  const gapB = sample(80, [], []);
  const gap = analyzeFoodWindows([{ name: 'covered-row-disappeared', rows: windowRows([gapA, gapB]) }]).windows[0];
  assert.equal(gap.duplicants[0].actualIngestedKcal, undefined);
});

test('cultivated known-kcal harvest lower bound excludes wild and unknown-calorie fruit without zeroing it into total supply', () => {
  const rows = [sample(1, [], []), sample(5, [], [])];
  const source = (id: number, origin: string, product: string, kcal: number | null, known: boolean, fruits: number) => ({
    world: 0, sourceInstanceId: id, sourceKey: `0|${id}|1`, sourcePrefab: `Crop${id}`, sourceX: 10 + id, sourceY: 20,
    origin, originAtSpawn: 'wild', productPrefab: product,
    actualFruitInstancesSinceReset: fruits, actualUnitsSinceReset: fruits, unitsKnown: true,
    actualKcalSinceReset: kcal, kcalKnown: known,
  });
  const first = [source(1, 'cultivated', 'EdibleCultivated', 0, true, 0), source(2, 'wild', 'EdibleWild', 0, true, 0), source(3, 'wild', 'UnknownKcalWild', null, false, 0), source(4, 'unknown', 'UnknownOriginEdible', 0, true, 0)];
  const last = [source(1, 'cultivated', 'EdibleCultivated', 1000, true, 2), source(2, 'wild', 'EdibleWild', 800, true, 1), source(3, 'wild', 'UnknownKcalWild', null, false, 1), source(4, 'unknown', 'UnknownOriginEdible', 300, true, 1)];
  addCropMeter(rows[0], 'crop-generation', first);
  addCropMeter(rows[1], 'crop-generation', last);
  const result = analyzeFoodWindows([{ name: 'cultivated-lower-bound', rows: windowRows(rows) }]);
  const run = result.continuousRuns[0];
  assert.ok(run, result.markdown);
  assert.equal(run.harvestOutputComplete, false);
  assert.equal(run.actualHarvestKcal, undefined);
  assert.equal(run.cultivatedKnownHarvestKcalLowerBound, 1000);
  assert.equal(run.cultivatedKnownHarvestFruitInstances, 2);
  assert.equal(run.excludedWildHarvestFruitInstances, 2);
  assert.equal(run.excludedWildHarvestKcal, 800);
  assert.equal(run.excludedUnclassifiedHarvestFruitInstances, 1);
  assert.equal(run.excludedUnclassifiedHarvestKcal, 300);
  assert.equal(run.excludedUnknownKcalHarvestFruitInstances, 1);
  assert.match(result.markdown, /栽培且原生热量可知的实际收成下限/);
});

test('crop counters reject not-installed, paged, incomplete, or cross-world snapshots', () => {
  const baseCounter = {
    world: 0, sourceInstanceId: 22, sourceKey: '0|22|1', sourcePrefab: 'BasicForagePlant', sourceX: 10, sourceY: 20,
    origin: 'cultivated', productPrefab: 'BasicForagePlant', actualFruitInstancesSinceReset: 2,
    actualUnitsSinceReset: 4, unitsKnown: true, actualKcalSinceReset: 800, kcalKnown: true,
  };
  const invalidSnapshots = [
    { installed: false }, { offset: 1 }, { total: 2 }, { world: 1 },
  ];
  for (const [index, invalid] of invalidSnapshots.entries()) {
    const first = sample(10, [], [], 1000); const last = sample(20, [], [], 1000);
    addCropMeter(first, 'crop-generation', [baseCounter]);
    addCropMeter(last, 'crop-generation', [baseCounter], invalid);
    const report = analyzeFoodWindows([{ name: `invalid-${index}`, rows: windowRows([first, last]) }]).windows[0];
    assert.equal(report.cropYields[0].actualFruitInstances, undefined);
    assert.equal(report.cropYields[0].actualUnits, undefined);
    assert.ok(report.warnings.some((warning) => warning.includes('offset 0')));
  }
});

test('continuous reports deduplicate overlapping windows and refuse crop counter generation resets', () => {
  const counter = (generation: string, instances: number) => ({
    world: 0, sourceInstanceId: 22, sourceKey: '0|22|1', sourcePrefab: 'BasicForagePlant', sourceX: 10, sourceY: 20,
    origin: 'cultivated', productPrefab: 'BasicForagePlant', actualFruitInstancesSinceReset: instances,
    actualUnitsSinceReset: instances, unitsKnown: true, actualKcalSinceReset: instances * 500, kcalKnown: true,
  });
  const s0 = sample(0, [], [], 1000); addCropMeter(s0, 'crop-a', [counter('crop-a', 0)]);
  const s1 = sample(10, [], [], 1000); addCropMeter(s1, 'crop-a', [counter('crop-a', 2)]);
  const s2 = sample(20, [], [], 1000); addCropMeter(s2, 'crop-a', [counter('crop-a', 3)]);
  const overlap = analyzeFoodWindows([
    { name: 'left', rows: windowRows([s0, s1]) },
    { name: 'right', rows: windowRows([s1, s2]) },
  ]);
  assert.equal(overlap.continuousRuns.length, 1);
  assert.equal(overlap.continuousRuns[0].actualHarvestFruitInstances, 3);
  assert.equal(overlap.continuousRuns[0].actualHarvestKcal, 1500);
  assert.equal(overlap.continuousRuns[0].sampledGameSeconds, 20);

  const reset = sample(30, [], [], 1000); addCropMeter(reset, 'crop-b', [counter('crop-b', 0)]);
  const afterReset = sample(40, [], [], 1000); addCropMeter(afterReset, 'crop-b', [counter('crop-b', 1)]);
  const split = analyzeFoodWindows([{ name: 'reset', rows: windowRows([s0, s1, reset, afterReset]) }]);
  assert.equal(split.continuousRuns.length, 2);
  assert.equal(split.continuousRuns.some((run) => run.actualHarvestFruitInstances === 4), false);
});

test('failed and recovery windows never count as formal passes', () => {
  const base = [sample(1, [], [], 1000), sample(2, [], [], 1000)];
  const failed = analyzeFoodWindows([{ name: 'failed', rows: windowRows(base, { ok: false, reason: '严重事件' }) }]);
  assert.equal(failed.windows[0].outcome, 'failed');
  assert.equal(failed.windows[0].formalPass, false);
  const recovery = analyzeFoodWindows([{ name: 'recovery', rows: windowRows(base, { reason: '事件处置后复核' }) }]);
  assert.equal(recovery.windows[0].outcome, 'rescue-or-exception');
  assert.equal(recovery.windows[0].formalPass, false);
});

test('actual a46-a49 evidence is offline-readable and keeps incident/recovery separate', async (context) => {
  const names = ['a46', 'a47', 'a48', 'a49'];
  const paths = names.map((name) => resolve(LONGRUN, `${name}.jsonl`));
  if (paths.some((path) => !existsSync(path))) {
    context.skip('local .bin/longrun/a46-a49.jsonl evidence is not present');
    return;
  }
  const result = await analyzeFoodFiles(paths);
  assert.deepEqual(result.windows.map((window) => window.label), names);
  assert.equal(result.windows[0].outcome, 'failed');
  assert.equal(result.windows[0].formalPass, false);
  assert.equal(result.windows[1].formalPass, false);
  assert.equal(result.windows[2].formalPass, true);
  assert.equal(result.windows[3].formalPass, true);
  assert.ok(result.windows.every((window) => window.identity.saveId && window.identity.session));
  assert.ok(result.windows.filter((window) => window.label !== 'a47').every((window) => window.minimumReachableCoverage > 0));
  assert.equal(result.windows.find((window) => window.label === 'a47')?.minimumReachableCoverage, 0);
  assert.match(result.markdown, /FoodPrefab|foodPrefab/);
  const rows = (await readFile(paths[0], 'utf8')).split(/\r?\n/).filter(Boolean);
  assert.ok(rows.length > 2);
});

test('actual a67-a69 reports 1800 kcal in three fruit instances but blocks sustainable food pass', async (context) => {
  const names = ['a67', 'a68', 'a69'];
  const paths = names.map((name) => resolve(LONGRUN, `${name}.jsonl`));
  if (paths.some((path) => !existsSync(path))) {
    context.skip('local .bin/longrun/a67-a69.jsonl evidence is not present');
    return;
  }
  const result = await analyzeFoodFiles(paths);
  const run = result.continuousRuns.find((entry) => entry.sourceWindows.join(',') === names.join(','));
  assert.ok(run);
  assert.equal(run.actualHarvestFruitInstances, 3);
  assert.equal(run.actualHarvestUnits, 3);
  assert.equal(run.actualHarvestKcal, 1800);
  assert.ok(run.sampledGameSeconds < 600);
  assert.equal(run.windowsAllFormal, false);
  assert.equal(run.actualIngestedKcal, undefined);
  assert.match(run.publicFoodCheck, /阻断|证据不足/);
  assert.match(result.markdown, /连续窗口合并与日均供给证据/);
  assert.match(result.markdown, /实际收成 kcal/);
  assert.equal(result.windows[2].outcome, 'failed');
  const forage = result.windows[0].prefabs.find((entry) => entry.foodPrefab === 'BasicForagePlant');
  assert.ok((forage?.startClasses?.sterileReachableKcal ?? 0) > 0, 'legacy records without permittedDuplicantIds remain compatible');
});

test('actual a73-a76 keeps a cultivated known-kcal lower bound while excluding unedible wild output', async (context) => {
  const names = ['a73', 'a74', 'a75', 'a76'];
  const paths = names.map((name) => resolve(LONGRUN, `${name}.jsonl`));
  if (paths.some((path) => !existsSync(path))) {
    context.skip('local .bin/longrun/a73-a76.jsonl evidence is not present');
    return;
  }
  const result = await analyzeFoodFiles(paths);
  const run = result.continuousRuns.find((entry) => entry.sourceWindows.join(',') === names.join(','));
  assert.ok(run);
  assert.equal(run.cultivatedKnownHarvestKcalLowerBound, 4800);
  assert.equal(run.cultivatedKnownHarvestFruitInstances, 8);
  assert.equal(run.excludedWildHarvestFruitInstances, 3);
  assert.equal(run.excludedWildHarvestKcal, 0);
  assert.equal(run.excludedUnknownKcalHarvestFruitInstances, 3);
  assert.equal(run.actualHarvestKcal, undefined, 'full all-origin calorie sum remains unknown when output lacks native Edible kcal');
  assert.equal(run.actualIngestedKcal, undefined, 'pre-coverage logs without foodCountersComplete remain unknown');
  assert.equal(run.windowsAllFormal, true);
});

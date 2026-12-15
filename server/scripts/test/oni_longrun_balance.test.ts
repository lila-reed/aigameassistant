import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { analyzeLongrunBalance, analyzeLongrunBalanceFiles, type BalanceSample } from './oni_longrun_balance.js';

// 优先验证本项目的长测记录，也支持迁移前保留的只读证据。
const local = resolve(dirname(fileURLToPath(import.meta.url)), '../../../.bin/longrun');
const LONGRUN = existsSync(local) ? local : process.env.ONI_EVIDENCE_DIR ?? local;
const SAVE = 'save-a';
const SESSION = 'session-a';
const GENERATION = 'generation-a';

function counterRows(options: { oxygen?: number; breathing?: number; hydrogen?: number; water?: number; generation?: number; load?: number; food?: number; health?: number; breath?: number }) {
  const actualCounters = [
    { world: 0, buildingId: 10, prefab: 'MineralDeoxidizer', flow: 'actual_output', element: 'Oxygen', actualSinceResetKg: options.oxygen ?? 0 },
    { world: 0, buildingId: 11, prefab: 'Minion', flow: 'actual_breathing_consumption', element: 'Oxygen', actualSinceResetKg: options.breathing ?? 0, duplicant: true },
    { world: 0, buildingId: 12, prefab: 'Electrolyzer', flow: 'actual_output', element: 'Hydrogen', actualSinceResetKg: options.hydrogen ?? 0 },
    { world: 0, buildingId: 13, prefab: 'Electrolyzer', flow: 'actual_input', element: 'Water', actualSinceResetKg: options.water ?? 0 },
  ];
  const powerJoules = [
    { world: 0, deviceId: 20, prefab: 'ManualGenerator', channel: 'generator_native_generation', joulesSinceReset: options.generation ?? 0 },
    { world: 0, deviceId: 21, prefab: 'MineralDeoxidizer', channel: 'from_generator', joulesSinceReset: options.load ?? 0 },
  ];
  const foodKcal = [{ world: 0, duplicantId: 11, foodPrefab: 'Meal', actualKcalSinceReset: options.food ?? 0 }];
  return { actualCounters, powerJoules, foodKcal };
}

function sample(time: number, counters: ReturnType<typeof counterRows>, options: { generation?: string; health?: number; breath?: number; cellMass?: number; temperature?: number } = {}): BalanceSample {
  const generation = options.generation ?? GENERATION;
  return {
    at: new Date(1_700_000_000_000 + time * 1000).toISOString(),
    saveId: SAVE, session: SESSION, world: 0, gameTimeSeconds: time,
    queries: [
      { query: { group: 'production_meter', world: 0 }, data: { generation, installed: true, ...counters } },
      { query: { group: 'status' }, data: { timeSeconds: time, paused: false } },
      { query: { group: 'duplicants' }, data: { count: 1, items: [{ world: 0, health: options.health ?? 100, breath: options.breath ?? 100, stress: 0 }] } },
      { query: { group: 'food' }, data: { kcalByWorld: { 0: 1000 - time }, accessibleInventory: true } },
      ...(options.cellMass === undefined ? [] : [{ query: { group: 'cells', x: 1, y: 2, width: 1, height: 1 }, data: { items: [{ world: 0, x: 1, y: 2, visible: true, state: 'Gas', element: 'Oxygen', massKg: options.cellMass, temperatureK: options.temperature ?? 293.15 }] } }]),
    ],
  };
}

function addQuery(row: BalanceSample, query: Record<string, unknown>, data: Record<string, unknown>) {
  const queries = row.queries as Record<string, unknown>[];
  queries.push({ query, data });
}

function conduitRows(a: number, b: number, nativeA: number, nativeB: number, hydrogen?: number) {
  return [
    { world: 0, buildingId: 100, x: 1, y: 1, prefab: 'LiquidPump', conduit: 'liquid', output: 'actual_pipe_output', element: 'Water', actualSinceResetKg: a, eventCount: a, nativeLifetimeNowKg: nativeA, nativeLifetimeStartKg: 5, calibratedAtReset: true },
    { world: 0, buildingId: 101, x: 2, y: 1, prefab: 'LiquidPump', conduit: 'liquid', output: 'actual_pipe_output', element: 'Water', actualSinceResetKg: b, eventCount: b, nativeLifetimeNowKg: nativeB, nativeLifetimeStartKg: 6, calibratedAtReset: true },
    ...(hydrogen === undefined ? [] : [{ world: 0, buildingId: 102, x: 3, y: 1, prefab: 'GasPump', conduit: 'gas', output: 'actual_pipe_output', element: 'Hydrogen', actualSinceResetKg: hydrogen, eventCount: 1, nativeLifetimeNowKg: hydrogen, nativeLifetimeStartKg: 0, calibratedAtReset: true }]),
  ];
}

function addCellsRectangle(row: BalanceSample, x: number, items: Record<string, unknown>[]) {
  addQuery(row, { group: 'cells', x, y: 0, width: 2, height: 1 }, { total: items.length, items });
}

test('uses adjacent within-window counter deltas, excludes a reset interval, and reports supply shortfalls', () => {
  const rows = [
    sample(0, counterRows({ oxygen: 10, breathing: 5, hydrogen: 1, water: 2, generation: 100, load: 130, food: 20 })),
    sample(1, counterRows({ oxygen: 13, breathing: 8, hydrogen: 3, water: 5, generation: 110, load: 150, food: 30 })),
    sample(2, counterRows({ oxygen: 1, breathing: 10, hydrogen: 4, water: 8, generation: 120, load: 155, food: 40 })),
  ];
  const result = analyzeLongrunBalance([{ name: 'synthetic', rows }]);
  const report = result.windows[0];
  assert.equal(report.valid, true);
  assert.equal(report.metrics?.oxygenProducedKg.algae, 3);
  assert.equal(report.metrics?.oxygenConsumedKg.duplicants, 5);
  assert.equal(report.metrics?.waterConsumedKg, 6);
  assert.equal(report.metrics?.hydrogenProducedKg, 3);
  assert.equal(report.metrics?.generatedJ, 20);
  assert.equal(report.metrics?.allocatedToConsumersJ, 25);
  assert.equal(report.metrics?.ingestedKcal, 20);
  assert.ok(report.warnings.some((warning) => warning.includes('reset')));
  assert.ok(report.warnings.some((warning) => warning.includes('oxygen output is below')));
  assert.ok(report.warnings.some((warning) => warning.includes('generator output is below')));
});

test('rejects generation changes, flags long sampling gaps and low health, and trends visible cells', () => {
  const rows = [
    sample(0, counterRows({ oxygen: 0, breathing: 0, generation: 0, load: 0 }), { cellMass: 1.2, temperature: 290, health: 80, breath: 10 }),
    sample(15, counterRows({ oxygen: 2, breathing: 1, generation: 100, load: 120 }), { generation: 'generation-b', cellMass: 0.8, temperature: 300, health: 80, breath: 10 }),
  ];
  const report = analyzeLongrunBalance([{ name: 'bad-generation', rows }], 10).windows[0];
  assert.equal(report.valid, false);
  assert.equal(report.metrics, undefined);
  assert.ok(report.warnings.some((warning) => warning.includes('generation changed')));
  assert.ok(report.warnings.some((warning) => warning.includes('exceeds 10s')));
  assert.ok(report.warnings.some((warning) => warning.includes('health fell below')));
  assert.ok(report.warnings.some((warning) => warning.includes('breath fell below')));
  assert.equal(report.regions[0]?.sampleCount, 2);
  assert.equal(report.regions[0]?.oxygenStartKg, 1.2);
  assert.equal(report.regions[0]?.oxygenEndKg, 0.8);
  assert.equal(report.regions[0]?.gasTemperatureStartK, 290);
  assert.equal(report.regions[0]?.gasTemperatureEndK, 300);
  assert.equal(report.regions[0]?.pressureAvailable, false);
  const gapOnly = analyzeLongrunBalance([{ name: 'long-gap', rows: [
    sample(0, counterRows({ oxygen: 0 })), sample(15, counterRows({ oxygen: 10 })),
  ] }], 10).windows[0];
  assert.equal(gapOnly.valid, false);
  assert.equal(gapOnly.metrics, undefined);
  assert.ok(gapOnly.warnings.some((warning) => warning.includes('window deltas rejected')));
});

test('does not bridge a missing meter sample or accept save, session, world, or clock changes', () => {
  const first = sample(0, counterRows({ oxygen: 0 }));
  const missing = { ...sample(1, counterRows({ oxygen: 1 })), queries: [] };
  const last = sample(2, counterRows({ oxygen: 9 }));
  const broken = analyzeLongrunBalance([{ name: 'gap', rows: [first, missing, last] }]).windows[0];
  assert.equal(broken.metrics?.oxygenProducedKg.algae, 0);
  assert.ok(broken.warnings.some((warning) => warning.includes('missing or failed')));
  const changed = sample(3, counterRows({ oxygen: 10 }));
  changed.session = 'session-b';
  const changedClock = sample(2, counterRows({ oxygen: 11 }));
  const invalid = analyzeLongrunBalance([{ name: 'identity', rows: [first, changed, changedClock] }]).windows[0];
  assert.equal(invalid.valid, false);
  assert.equal(invalid.metrics, undefined);
  assert.ok(invalid.warnings.some((warning) => warning.includes('session missing or changed')));
  assert.ok(invalid.warnings.some((warning) => warning.includes('game clock decreased')));
  for (const field of ['saveId', 'world'] as const) {
    const other = sample(3, counterRows({ oxygen: 1 }));
    if (field === 'saveId') other.saveId = 'save-b';
    else other.world = 1;
    const report = analyzeLongrunBalance([{ name: field, rows: [first, other] }]).windows[0];
    assert.equal(report.valid, false);
    assert.equal(report.metrics, undefined);
    assert.ok(report.warnings.some((warning) => warning.includes(`${field} missing or changed`)));
  }
});

test('does not include initial values for added counters or assume removed counters persisted', () => {
  const first = sample(0, counterRows({ oxygen: 10 }));
  const second = sample(1, counterRows({ oxygen: 11 }));
  const secondMeter = (second.queries as { query: { group: string }; data: Record<string, unknown> }[])[0].data;
  secondMeter.actualCounters = [
    { world: 0, buildingId: 99, prefab: 'Electrolyzer', flow: 'actual_output', element: 'Oxygen', actualSinceResetKg: 500 },
  ];
  const third = sample(2, counterRows({ oxygen: 12 }));
  const thirdMeter = (third.queries as { query: { group: string }; data: Record<string, unknown> }[])[0].data;
  thirdMeter.actualCounters = [
    { world: 0, buildingId: 99, prefab: 'Electrolyzer', flow: 'actual_output', element: 'Oxygen', actualSinceResetKg: 502 },
  ];
  const report = analyzeLongrunBalance([{ name: 'membership', rows: [first, second, third] }]).windows[0];
  assert.equal(report.metrics?.oxygenProducedKg.electrolyzer, 2);
  assert.equal(report.metrics?.oxygenProducedKg.algae, 0);
  assert.ok(report.warnings.some((warning) => warning.includes('new counter observed')));
  assert.ok(report.warnings.some((warning) => warning.includes('counter disappeared')));
});

test('keeps per-device conduit differences, checks native lifetime, power coordinates, and rectangle endpoint mass', () => {
  const first = sample(0, counterRows({ oxygen: 0 }));
  const second = sample(1, counterRows({ oxygen: 1 }));
  const third = sample(2, counterRows({ oxygen: 2 }));
  const rows = [first, second, third];
  const meterValues = [conduitRows(10, 20, 100, 200), conduitRows(11, 23, 101, 202), conduitRows(12, 25, 102, 206, 7)];
  rows.forEach((row, index) => {
    addQuery(row, { group: 'conduit_meter', world: 0 }, { generation: 'conduit-g', session: SESSION, timeSeconds: index, counters: meterValues[index] });
    addQuery(row, { group: 'power', x: 4, y: 5 }, { circuit: 2, connected: true, joules: [50, 0, 20][index], usedW: index === 1 ? -1 : 100, requiredW: 100 });
    const regionItems = index === 0
      ? [{ world: 0, x: 0, y: 0, visible: true, element: 'Oxygen', massKg: 1, temperatureK: 290, solid: false }, { world: 0, x: 1, y: 0, visible: true, element: 'CarbonDioxide', massKg: 0.1, temperatureK: 292, solid: false }]
      : [{ world: 0, x: 0, y: 0, visible: true, element: 'Oxygen', massKg: 0.8, temperatureK: 300, solid: false }, { world: 0, x: 1, y: 0, visible: true, element: 'CarbonDioxide', massKg: 0.3, temperatureK: 302, solid: false }];
    addCellsRectangle(row, 0, regionItems);
    if (index === 0) addCellsRectangle(row, 1, [regionItems[1], { world: 0, x: 2, y: 0, visible: true, element: 'Oxygen', massKg: 0.5, temperatureK: 294, solid: false }]);
    else addCellsRectangle(row, 1, [regionItems[1], { world: 0, x: 2, y: 0, visible: true, element: 'Oxygen', massKg: 0.4, temperatureK: 304, solid: false }]);
  });
  const report = analyzeLongrunBalance([{ name: 'devices', rows }]).windows[0];
  assert.equal(report.conduit.valid, true);
  assert.equal(report.conduit.flows.length, 2);
  assert.deepEqual(report.conduit.flows.map((flow) => flow.buildingId), [100, 101]);
  assert.deepEqual(report.conduit.flows.map((flow) => flow.actualDeltaKg), [2, 5]);
  assert.deepEqual(report.conduit.flows.map((flow) => flow.nativeLifetimeDeltaKg), [2, 6]);
  assert.equal(report.conduit.flows[1].nativeDifferenceKg, -1);
  assert.ok(report.conduit.flows[1].warnings.some((warning) => warning.includes('deviates')));
  assert.ok(report.conduit.warnings.some((warning) => warning.includes('absent at window start or end')));
  assert.equal(report.powerLines.length, 1);
  assert.equal(report.powerLines[0].x, 4);
  assert.equal(report.powerLines[0].minJoules, 0);
  assert.equal(report.powerLines[0].powerLossSamples, 1);
  assert.equal(report.powerLines[0].unknownLoadSamples, 1);
  assert.equal(report.regions.length, 2);
  assert.equal(report.regions[0].oxygenStartKg, 1);
  assert.equal(report.regions[0].oxygenEndKg, 0.8);
  assert.equal(report.regions[0].carbonDioxideStartKg, 0.1);
  assert.equal(report.regions[0].carbonDioxideEndKg, 0.3);
  assert.ok(report.regions[0].warnings.some((warning) => warning.includes('overlaps')));
});

test('rejects conduit generation changes without discarding independent production balances', () => {
  const first = sample(0, counterRows({ oxygen: 0 }));
  const second = sample(1, counterRows({ oxygen: 1 }));
  addQuery(first, { group: 'conduit_meter' }, { generation: 'conduit-a', session: SESSION, timeSeconds: 0, counters: conduitRows(1, 2, 1, 2) });
  addQuery(second, { group: 'conduit_meter' }, { generation: 'conduit-b', session: SESSION, timeSeconds: 1, counters: conduitRows(2, 3, 2, 3) });
  const report = analyzeLongrunBalance([{ name: 'conduit-reset', rows: [first, second] }]).windows[0];
  assert.equal(report.valid, true);
  assert.equal(report.conduit.valid, false);
  assert.equal(report.conduit.flows.length, 0);
  assert.ok(report.conduit.warnings.some((warning) => warning.includes('generation missing or changed')));
});

test('analyzes real a20 and a21 as separate windows without counting pre-window counters', async (context) => {
  const files = [resolve(LONGRUN, 'a20.jsonl'), resolve(LONGRUN, 'a21.jsonl')];
  if (!files.every(file => existsSync(file))) return context.skip('local longrun evidence is not present');
  const result = await analyzeLongrunBalanceFiles(files);
  assert.equal(result.windows.length, 2);
  assert.ok(result.windows.every((window) => window.valid));
  assert.equal(result.identity.world, 0);
  assert.equal(result.identity.saveId, '034fada780124d5d8d2c967c85d4ba82');
  assert.equal(result.identity.session, 'cbe76462e4944526bfe4ea0cc10e5fec');
  assert.ok((result.windows[0].metrics?.oxygenProducedKg.algae ?? 0) > 0);
  assert.ok((result.windows[1].metrics?.oxygenConsumedKg.duplicants ?? 0) > 0);
  assert.ok(result.windows.every((window) => window.startGameSeconds !== undefined && window.endGameSeconds !== undefined));
  assert.ok(result.markdown.includes('仅由同一窗口内相邻'));
  const raw = await readFile(files[0], 'utf8');
  assert.ok(raw.includes('production_meter'));
});

test('accepts real a32/a33 conduit and regional data and reports known-element baselines', async (context) => {
  const files = [resolve(LONGRUN, 'a32.jsonl'), resolve(LONGRUN, 'a33.jsonl')];
  if (!files.every(file => existsSync(file))) return context.skip('local longrun evidence is not present');
  const result = await analyzeLongrunBalanceFiles(files);
  assert.equal(result.windows.length, 2);
  for (const window of result.windows) {
    assert.equal(window.conduit.valid, true);
    assert.ok(window.conduit.flows.length >= 3);
    assert.equal(window.powerLines.length, 2);
    assert.equal(window.regions.length, 3);
    assert.ok(window.regions.every((region) => region.pressureAvailable === false));
  }
  const [a32, a33] = result.windows;
  assert.ok(Math.abs((a32.conduit.flows.find((flow) => flow.element === 'Water')?.actualDeltaKg ?? 0) - 143) < 1e-6);
  assert.ok(a32.conduit.warnings.some((warning) => warning.includes('absent at window start or end')));
  assert.ok(a33.conduit.flows.some((flow) => flow.nativeLifetimeDeltaKg !== undefined));
  assert.ok(a33.conduit.flows.some((flow) => flow.element === 'Oxygen' && flow.output === 'actual_vent_output' && Math.abs(flow.nativeDifferenceKg ?? 1) < 0.001));
  assert.ok(a33.powerLines.some((line) => line.powerLossSamples > 0));
  assert.ok(a32.regions.some((region) => region.oxygenStartKg !== undefined && region.oxygenEndKg !== undefined));
});

import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** JSON object read from a monitor row or query payload. */
export type BalanceObject = Record<string, unknown>;

/** One parsed monitor row. */
export type BalanceSample = BalanceObject;

/** One input window and its monitor samples. */
export interface BalanceWindowInput {
  /** Evidence file label shown in the report. */
  name: string;
  /** Parsed JSONL rows in file order. */
  rows: BalanceSample[];
}

/** Fixed identifiers required to compare cumulative counters. */
export interface BalanceIdentity {
  /** Production meter reset generation shared by all samples. */
  generation?: string;
  /** Conduit meter reset generation shared by all samples. */
  conduitGeneration?: string;
  /** Current save identifier shared by all samples. */
  saveId?: string;
  /** Runtime session identifier shared by all samples. */
  session?: string;
  /** Selected world shared by all samples. */
  world?: number;
}

/** Actual within-window deltas; rated/configured values are never used. */
export interface BalanceMetrics {
  /** Oxygen output by machine source, in measured kilograms. */
  oxygenProducedKg: { electrolyzer: number; algae: number; other: number };
  /** Oxygen input and actual duplicant breathing, in measured kilograms. */
  oxygenConsumedKg: { duplicants: number; other: number };
  /** Water input and hydrogen input/output, in measured kilograms. */
  waterConsumedKg: number;
  hydrogenProducedKg: number;
  hydrogenConsumedKg: number;
  /** Native generator output and consumer allocations, in joules. */
  generatedJ: number;
  allocatedToConsumersJ: number;
  /** Actual ingestion reported by the meter, in kcal. */
  ingestedKcal: number;
  /** Difference between observed oxygen output and observed oxygen use. */
  oxygenNetKg: number;
  /** Difference between generator output and allocated consumer energy. */
  generationMinusAllocationJ: number;
}

/** Trend of the visible tile region shared by both endpoint snapshots. */
export interface RegionTrend {
  /** World and requested rectangle identity; overlapping rectangles remain separate. */
  world: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Number of cell snapshots observed for this rectangle. */
  sampleCount: number;
  /** Endpoint oxygen and carbon-dioxide gas mass inside this rectangle. */
  oxygenStartKg?: number;
  oxygenEndKg?: number;
  carbonDioxideStartKg?: number;
  carbonDioxideEndKg?: number;
  /** Mean temperature across visible nonsolid cells holding measured gas. */
  gasTemperatureStartK?: number;
  gasTemperatureEndK?: number;
  /** Native cells query does not expose pressure. */
  pressureAvailable: false;
  /** Missing or discontinuous rectangle observations are listed here. */
  warnings: string[];
}

/** Per-device cumulative conduit counter difference for one window. */
export interface ConduitFlowDelta {
  /** World of the source. */
  world: number;
  /** Stable native building identifier. */
  buildingId: number;
  /** Source coordinate, when exposed. */
  x?: number;
  y?: number;
  /** Building prefab identifier. */
  prefab?: string;
  /** Gas or liquid conduit. */
  conduit: string;
  /** Native direction/event category. */
  output: string;
  /** Element transferred. */
  element: string;
  /** Difference of actualSinceResetKg between window endpoints. */
  actualDeltaKg: number;
  /** Event count difference across the same endpoints. */
  eventDelta?: number;
  /** Endpoint difference in native lifetime total, if both are exposed. */
  nativeLifetimeDeltaKg?: number;
  /** Actual meter difference minus native lifetime difference. */
  nativeDifferenceKg?: number;
  /** Whether the source claimed its lifetime baseline was calibrated at reset. */
  calibratedAtReset?: boolean;
  /** Per-device cross-check warnings. */
  warnings: string[];
}

/** Conduit meter assessment for one bounded window. */
export interface ConduitBalance {
  /** Whether identity and continuous endpoints permit a conduit difference. */
  valid: boolean;
  /** Meter reset generation, independent from production_meter generation. */
  generation?: string;
  /** First and last conduit meter simulation times observed. */
  startGameSeconds?: number;
  endGameSeconds?: number;
  /** Count of conduit meter observations used. */
  sampleCount: number;
  /** Device/direction/element rows; items lacking both endpoints are omitted. */
  flows: ConduitFlowDelta[];
  /** Missing baselines, new/removed items, gaps and cross-check issues. */
  warnings: string[];
}

/** Time-series summary for a native power query coordinate. */
export interface PowerLineTrend {
  /** Query's world. */
  world: number;
  /** Exact native power query coordinate. */
  x: number;
  y: number;
  /** Circuit IDs observed at this point. */
  circuits: number[];
  /** Count of query samples with data. */
  sampleCount: number;
  /** Minimum and endpoint battery/line charge reported in joules. */
  minJoules?: number;
  startJoules?: number;
  endJoules?: number;
  /** Samples where the line was disconnected or reported zero charge. */
  powerLossSamples: number;
  /** Negative/unknown usedW observations are not classified as outages. */
  unknownLoadSamples: number;
  /** Missing data samples at this query coordinate. */
  warnings: string[];
}

/** Conservative analysis for one bounded simulation window. */
export interface BalanceWindowReport {
  /** Evidence name, normally a20 or a21. */
  name: string;
  /** Whether generation, save, session, world and clock allow comparison. */
  valid: boolean;
  /** Stable identity found in the input rows. */
  identity: BalanceIdentity;
  /** First and last monitor game-time values. */
  startGameSeconds?: number;
  endGameSeconds?: number;
  /** Simulated time covered by the window. */
  durationGameSeconds?: number;
  /** Number of parsed rows and rows with a valid production-meter payload. */
  sampleCount: number;
  meterSampleCount: number;
  /** Measured deltas only; missing baseline intervals contribute nothing. */
  metrics?: BalanceMetrics;
  /** Independent conduit cumulative counter differences. */
  conduit: ConduitBalance;
  /** Supply line observations grouped by the exact query coordinate. */
  powerLines: PowerLineTrend[];
  /** Food availability snapshot and trend by world. */
  foodKcalStartByWorld?: Record<string, number>;
  foodKcalEndByWorld?: Record<string, number>;
  foodAccessibleStart?: boolean;
  foodAccessibleEnd?: boolean;
  /** Health and breathing extrema across available duplicant samples. */
  minHealth?: number;
  minBreath?: number;
  maxStress?: number;
  /** Region-visible gas-cell conditions, when regional cells were requested. */
  regions: RegionTrend[];
  /** Missing data, resets and conservative supply cautions. */
  warnings: string[];
}

/** Complete result for the selected contiguous window files. */
export interface LongrunBalanceResult {
  /** Shared identifiers or undefined when the input does not establish them. */
  identity: BalanceIdentity;
  /** One independent delta report per input file. */
  windows: BalanceWindowReport[];
  /** Markdown report ready for a user-selected .bin/longrun path. */
  markdown: string;
}

const DEFAULT_MAX_SAMPLE_GAP_SECONDS = 10;
const HEALTH_WARNING_THRESHOLD = 90;
const BREATH_WARNING_THRESHOLD = 20;
const COUNTER_EPSILON = 1e-7;

/** Narrows JSON values to plain records. */
function object(value: unknown): BalanceObject | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as BalanceObject : undefined;
}

/** Returns finite numeric values only. */
function numeric(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Reads a top-level result or first matching query data payload. */
function queryData(row: BalanceSample, group: string): BalanceObject | undefined {
  if (!Array.isArray(row.queries)) return undefined;
  for (const value of row.queries) {
    const query = object(value);
    if (!query) continue;
    if (object(query?.query)?.group !== group) continue;
    if (query.error !== undefined || query.data === undefined) return undefined;
    return object(query.data);
  }
  return undefined;
}

/** Returns an iterable array field or an empty list. */
function arrayField(data: BalanceObject | undefined, key: string): BalanceObject[] {
  return Array.isArray(data?.[key]) ? (data[key] as unknown[]).map(object).filter((value): value is BalanceObject => !!value) : [];
}

/** Converts an object of finite world totals to a stable numeric map. */
function worldTotals(value: unknown): Record<string, number> | undefined {
  const totals = object(value);
  if (!totals) return undefined;
  const result: Record<string, number> = {};
  for (const [world, amount] of Object.entries(totals)) {
    const parsed = numeric(amount);
    if (parsed !== undefined) result[world] = parsed;
  }
  return result;
}

/** Resolves the first available count of each required identity field. */
function identityFrom(rows: BalanceSample[]): BalanceIdentity {
  const meterGenerations = rows.flatMap((row) => {
    const generation = queryData(row, 'production_meter')?.generation;
    return typeof generation === 'string' && generation.length ? [generation] : [];
  });
  const conduitGenerations = rows.flatMap((row) => {
    const generation = queryData(row, 'conduit_meter')?.generation;
    return typeof generation === 'string' && generation.length ? [generation] : [];
  });
  const first = <T>(values: unknown[], valid: (value: unknown) => value is T): T | undefined => values.find(valid) as T | undefined;
  return {
    generation: meterGenerations[0],
    conduitGeneration: conduitGenerations[0],
    saveId: first(rows.map((row) => row.saveId), (value): value is string => typeof value === 'string' && value.length > 0),
    session: first(rows.map((row) => row.session), (value): value is string => typeof value === 'string' && value.length > 0),
    world: first(rows.map((row) => row.world), (value): value is number => numeric(value) !== undefined),
  };
}

/** Verifies conduit meter generation and its embedded session across the selected files. */
function conduitIdentityProblems(rows: BalanceSample[], identity: BalanceIdentity): string[] {
  const entries = rows.map((row) => ({ row, data: queryData(row, 'conduit_meter') })).filter((entry) => !!entry.data) as { row: BalanceSample; data: BalanceObject }[];
  if (!entries.length) return ['conduit_meter unavailable in selected windows'];
  const generations = entries.map((entry) => entry.data.generation);
  const sessionsMatch = entries.every((entry) => entry.data.session === undefined || entry.data.session === entry.row.session);
  if (generations.some((value) => typeof value !== 'string' || !value) ||
    new Set(generations.filter((value): value is string => typeof value === 'string')).size !== 1 ||
    generations.some((value) => value !== identity.conduitGeneration)) return ['conduit_meter generation missing or changed across selected windows'];
  if (!sessionsMatch) return ['conduit_meter session differs from its monitor row'];
  return [];
}

/** Builds a stable identity for one cumulative counter record. */
function counterId(row: BalanceObject, fields: string[]): string | undefined {
  const values = fields.map((field) => row[field]);
  if (values.some((value) => value === undefined || value === null || value === '')) return undefined;
  return values.map(String).join('|');
}

/** Adds one observed finite delta to its metric accumulator. */
function increment(target: Record<string, number>, name: string, delta: number): void {
  target[name] = (target[name] ?? 0) + delta;
}

/** Records one cumulative array's deltas and warns on new, removed or reset counters. */
function compareCounters(
  previous: BalanceObject[], current: BalanceObject[], idFields: string[], valueField: string,
  warnings: Set<string>, onDelta: (row: BalanceObject, delta: number) => void, label: string,
): void {
  const prior = new Map<string, { row: BalanceObject; value: number }>();
  const next = new Map<string, { row: BalanceObject; value: number }>();
  for (const row of previous) {
    const id = counterId(row, idFields);
    const value = numeric(row[valueField]);
    if (id && value !== undefined) prior.set(id, { row, value });
  }
  for (const row of current) {
    const id = counterId(row, idFields);
    const value = numeric(row[valueField]);
    if (id && value !== undefined) next.set(id, { row, value });
  }
  for (const [id, currentValue] of next) {
    const previousValue = prior.get(id);
    if (!previousValue) {
      warnings.add(`${label}: new counter observed; its initial cumulative value was excluded`);
      continue;
    }
    const delta = currentValue.value - previousValue.value;
    if (delta < -COUNTER_EPSILON) {
      warnings.add(`${label}: counter reset or decreased; reset interval excluded`);
      continue;
    }
    onDelta(currentValue.row, Math.max(0, delta));
  }
  for (const id of prior.keys()) {
    if (!next.has(id)) warnings.add(`${label}: counter disappeared; unobserved production or use is unknown`);
  }
}

/** Converts the flow rows from two adjacent samples into measured per-window totals. */
function calculateMeterDeltas(
  rows: BalanceSample[], identity: BalanceIdentity, warnings: Set<string>,
): BalanceMetrics {
  const metrics: BalanceMetrics = {
    oxygenProducedKg: { electrolyzer: 0, algae: 0, other: 0 },
    oxygenConsumedKg: { duplicants: 0, other: 0 },
    waterConsumedKg: 0, hydrogenProducedKg: 0, hydrogenConsumedKg: 0,
    generatedJ: 0, allocatedToConsumersJ: 0, ingestedKcal: 0,
    oxygenNetKg: 0, generationMinusAllocationJ: 0,
  };
  const meterRows = rows.map((row) => ({ row, data: queryData(row, 'production_meter') }))
    .filter((entry): entry is { row: BalanceSample; data: BalanceObject } => !!entry.data);
  for (let index = 1; index < rows.length; index++) {
    const left = meterRows.findIndex((entry) => entry.row === rows[index - 1]);
    const right = meterRows.findIndex((entry) => entry.row === rows[index]);
    if (left < 0 || right !== left + 1) continue;
    const previous = meterRows[left].data;
    const current = meterRows[right].data;
    const prevCounters = arrayField(previous, 'actualCounters').filter((counter) => identity.world === undefined || counter.world === identity.world);
    const currCounters = arrayField(current, 'actualCounters').filter((counter) => identity.world === undefined || counter.world === identity.world);
    compareCounters(prevCounters, currCounters, ['world', 'buildingId', 'flow', 'element'], 'actualSinceResetKg', warnings, (counter, delta) => {
      const flow = typeof counter.flow === 'string' ? counter.flow : '';
      const element = typeof counter.element === 'string' ? counter.element.toLowerCase() : '';
      const prefab = typeof counter.prefab === 'string' ? counter.prefab.toLowerCase() : '';
      if (element === 'oxygen') {
        if (flow === 'actual_output') {
          if (prefab.includes('electrolyzer')) metrics.oxygenProducedKg.electrolyzer += delta;
          else if (prefab.includes('deoxidizer') || prefab.includes('algae')) metrics.oxygenProducedKg.algae += delta;
          else metrics.oxygenProducedKg.other += delta;
        } else if (flow === 'actual_breathing_consumption') metrics.oxygenConsumedKg.duplicants += delta;
        else if (flow === 'actual_input') metrics.oxygenConsumedKg.other += delta;
      }
      if (flow === 'actual_input' && (element === 'water' || element === 'pollutedwater')) metrics.waterConsumedKg += delta;
      if (element === 'hydrogen') {
        if (flow === 'actual_output') metrics.hydrogenProducedKg += delta;
        else if (flow === 'actual_input') metrics.hydrogenConsumedKg += delta;
      }
    }, 'material');

    const previousPower = arrayField(previous, 'powerJoules').filter((counter) => identity.world === undefined || counter.world === identity.world);
    const currentPower = arrayField(current, 'powerJoules').filter((counter) => identity.world === undefined || counter.world === identity.world);
    compareCounters(previousPower, currentPower, ['world', 'deviceId', 'channel'], 'joulesSinceReset', warnings, (counter, delta) => {
      if (counter.channel === 'generator_native_generation') metrics.generatedJ += delta;
      else if (typeof counter.channel === 'string' && counter.channel.startsWith('from_')) metrics.allocatedToConsumersJ += delta;
    }, 'power');

    const previousFood = arrayField(previous, 'foodKcal').filter((counter) => identity.world === undefined || counter.world === identity.world);
    const currentFood = arrayField(current, 'foodKcal').filter((counter) => identity.world === undefined || counter.world === identity.world);
    compareCounters(previousFood, currentFood, ['world', 'duplicantId', 'foodPrefab'], 'actualKcalSinceReset', warnings, (_counter, delta) => {
      metrics.ingestedKcal += delta;
    }, 'food ingestion');
  }
  metrics.oxygenNetKg =
    metrics.oxygenProducedKg.electrolyzer + metrics.oxygenProducedKg.algae + metrics.oxygenProducedKg.other -
    metrics.oxygenConsumedKg.duplicants - metrics.oxygenConsumedKg.other;
  metrics.generationMinusAllocationJ = metrics.generatedJ - metrics.allocatedToConsumersJ;
  return metrics;
}

/** Reads an individual inventory/crew snapshot for trend and safety summaries. */
function snapshot(rows: BalanceSample[], identity: BalanceIdentity) {
  const foods = rows.map((row) => queryData(row, 'food')).filter((data): data is BalanceObject => !!data);
  const firstFood = foods[0];
  const lastFood = foods.at(-1);
  const crew = rows.flatMap((row) => arrayField(queryData(row, 'duplicants'), 'items'));
  const health = crew.map((dupe) => numeric(dupe.health)).filter((value): value is number => value !== undefined);
  const breath = crew.map((dupe) => numeric(dupe.breath)).filter((value): value is number => value !== undefined);
  const stress = crew.map((dupe) => numeric(dupe.stress)).filter((value): value is number => value !== undefined);
  const totals = (data: BalanceObject | undefined) => {
    const map = worldTotals(data?.kcalByWorld);
    if (!map) return undefined;
    return Object.fromEntries(Object.entries(map).filter(([world]) => identity.world === undefined || Number(world) === identity.world));
  };
  return {
    foodKcalStartByWorld: totals(firstFood), foodKcalEndByWorld: totals(lastFood),
    foodAccessibleStart: typeof firstFood?.accessibleInventory === 'boolean' ? firstFood.accessibleInventory : undefined,
    foodAccessibleEnd: typeof lastFood?.accessibleInventory === 'boolean' ? lastFood.accessibleInventory : undefined,
    minHealth: health.length ? Math.min(...health) : undefined,
    minBreath: breath.length ? Math.min(...breath) : undefined,
    maxStress: stress.length ? Math.max(...stress) : undefined,
  };
}

/** Identifies a requested rectangular cells observation. */
function regionKey(world: number, x: number, y: number, width: number, height: number): string {
  return `${world}|${x}|${y}|${width}|${height}`;
}

/** Summarizes each requested rectangle from its first and last observed snapshots only. */
function regionTrends(rows: BalanceSample[], identity: BalanceIdentity): RegionTrend[] {
  interface RegionSnapshot { rowIndex: number; at?: number; valid: boolean; cells: Map<string, BalanceObject>; }
  interface RegionBucket { world: number; x: number; y: number; width: number; height: number; snapshots: RegionSnapshot[]; }
  const regions = new Map<string, RegionBucket>();
  rows.forEach((row, rowIndex) => {
    if (!Array.isArray(row.queries)) return;
    for (const value of row.queries) {
      const query = object(value);
      if (!query) continue;
      const querySpec = object(query?.query);
      if (querySpec?.group !== 'cells') continue;
      const world = numeric(querySpec.world) ?? numeric(row.world);
      const x = numeric(querySpec.x); const y = numeric(querySpec.y);
      const width = numeric(querySpec.width) ?? 1; const height = numeric(querySpec.height) ?? 1;
      if (world === undefined || x === undefined || y === undefined) continue;
      const key = regionKey(world, x, y, width, height);
      let bucket = regions.get(key);
      if (!bucket) {
        bucket = { world, x, y, width, height, snapshots: [] };
        regions.set(key, bucket);
      }
      const data = query.error === undefined ? object(query.data) : undefined;
      const cells = new Map<string, BalanceObject>();
      for (const cell of arrayField(data, 'items')) {
        if (cell.visible !== true || cell.world !== world) continue;
        const coordinate = `${cell.world}|${cell.x}|${cell.y}`;
        cells.set(coordinate, cell);
      }
      const previousSnapshot = bucket.snapshots.find((snapshot) => snapshot.rowIndex === rowIndex);
      if (previousSnapshot) {
        for (const [coordinate, cell] of cells) previousSnapshot.cells.set(coordinate, cell);
        previousSnapshot.valid ||= !!data && Array.isArray(data.items);
      } else bucket.snapshots.push({ rowIndex, at: numeric(row.gameTimeSeconds), valid: !!data && Array.isArray(data.items), cells });
    }
  });
  const result: RegionTrend[] = [];
  for (const bucket of regions.values()) {
    const warnings: string[] = [];
    const snapshots = bucket.snapshots;
    if (snapshots.length < 2) warnings.push('fewer than two visible cells snapshots; endpoint trend unavailable');
    const first = snapshots[0];
    const last = snapshots.at(-1);
    const expectedIndexes = new Set(rows.map((_row, rowIndex) => rowIndex).filter((rowIndex) => rows[rowIndex]?.kind !== 'end'));
    const observedIndexes = new Set(snapshots.map((snapshot) => snapshot.rowIndex));
    if ([...expectedIndexes].some((index) => !observedIndexes.has(index))) warnings.push('cells rectangle missing on one or more intermediate samples');
    if (snapshots.length && expectedIndexes.size &&
      (!observedIndexes.has(Math.min(...expectedIndexes)) || !observedIndexes.has(Math.max(...expectedIndexes))))
      warnings.push('cells rectangle missing at window start or last sample; endpoint trend covers only observed snapshots');
    const summarize = (snapshot: RegionSnapshot | undefined) => {
      if (!snapshot?.valid) return undefined;
      const cells = [...snapshot.cells.values()].filter((cell) => cell.solid !== true);
      const massFor = (element: string) => cells.filter((cell) => typeof cell.element === 'string' && cell.element.toLowerCase() === element)
        .map((cell) => numeric(cell.massKg)).filter((value): value is number => value !== undefined)
        .reduce((sum, value) => sum + value, 0);
      const gasTemperatures = cells.filter((cell) => ['oxygen', 'carbondioxide', 'co2'].includes(String(cell.element).toLowerCase()))
        .map((cell) => numeric(cell.temperatureK)).filter((value): value is number => value !== undefined);
      return {
        oxygen: massFor('oxygen'), carbonDioxide: massFor('carbondioxide') + massFor('co2'),
        temperature: gasTemperatures.length ? gasTemperatures.reduce((sum, value) => sum + value, 0) / gasTemperatures.length : undefined,
      };
    };
    const firstValues = summarize(first);
    const lastValues = summarize(last);
    if (snapshots.some((snapshot) => !snapshot.valid)) warnings.push('rectangle query missing or failed; endpoint totals may be unknown');
    else if (snapshots.some((snapshot) => snapshot.cells.size === 0)) warnings.push('rectangle snapshot has no visible cells');
    result.push({
      world: bucket.world, x: bucket.x, y: bucket.y, width: bucket.width, height: bucket.height,
      sampleCount: snapshots.length,
      oxygenStartKg: firstValues?.oxygen, oxygenEndKg: lastValues?.oxygen,
      carbonDioxideStartKg: firstValues?.carbonDioxide, carbonDioxideEndKg: lastValues?.carbonDioxide,
      gasTemperatureStartK: firstValues?.temperature, gasTemperatureEndK: lastValues?.temperature,
      pressureAvailable: false, warnings,
    });
  }
  for (let i = 0; i < result.length; i++) for (let j = i + 1; j < result.length; j++) {
    const left = result[i]; const right = result[j];
    const overlaps = left.world === right.world && left.x < right.x + right.width && right.x < left.x + left.width &&
      left.y < right.y + right.height && right.y < left.y + left.height;
    if (overlaps) {
      left.warnings.push(`rectangle overlaps ${right.x},${right.y},${right.width},${right.height}; region totals are not combined`);
      right.warnings.push(`rectangle overlaps ${left.x},${left.y},${left.width},${left.height}; region totals are not combined`);
    }
  }
  return result;
}

/** Calculates per-device actual conduit differences and native lifetime cross-checks. */
function conduitBalance(rows: BalanceSample[], identity: BalanceIdentity, identityErrors: string[], windowUsable: boolean): ConduitBalance {
  const warnings = new Set(identityErrors);
  const rowIndexes = rows.flatMap((row, index) => row.kind === 'end' ? [] : [index]);
  const entries = rows.map((row, index) => ({ row, index, data: queryData(row, 'conduit_meter') }))
    .filter((entry): entry is { row: BalanceSample; index: number; data: BalanceObject } => !!entry.data);
  if (!entries.length) warnings.add('conduit_meter missing in window');
  if (entries.length < 2) warnings.add('fewer than two conduit_meter samples; device differences unavailable');
  if (rowIndexes.some((index) => !entries.some((entry) => entry.index === index))) warnings.add('conduit_meter missing or failed on an intermediate sample');
  const generations = entries.map((entry) => entry.data.generation);
  if (generations.some((generation) => generation !== identity.conduitGeneration)) warnings.add('conduit_meter generation changed or missing; conduit differences rejected');
  const generationOk = generations.length >= 2 && generations.every((generation) => typeof generation === 'string' && generation === identity.conduitGeneration);
  const continuous = entries.length >= 2 && rowIndexes.every((index) => entries.some((entry) => entry.index === index));
  const valid = windowUsable && identityErrors.length === 0 && generationOk && continuous;
  const flows: ConduitFlowDelta[] = [];
  if (valid) {
    const perSample = entries.map((entry) => arrayField(entry.data, 'counters').filter((counter) => identity.world === undefined || counter.world === identity.world));
    const allKeys = new Map<string, BalanceObject>();
    for (const counters of perSample) for (const counter of counters) {
      const key = counterId(counter, ['world', 'buildingId', 'conduit', 'output', 'element']);
      if (key) allKeys.set(key, counter);
    }
    for (const key of allKeys.keys()) {
      const observations = perSample.map((counters) => counters.find((counter) => counterId(counter, ['world', 'buildingId', 'conduit', 'output', 'element']) === key));
      const first = observations[0]; const last = observations.at(-1);
      if (!first || !last) {
        warnings.add(`conduit counter ${key} absent at window start or end; delta omitted`);
        continue;
      }
      if (observations.some((counter) => !counter)) {
        warnings.add(`conduit counter ${key} missing in intermediate sample; delta omitted`);
        continue;
      }
      const actualValues = observations.map((counter) => numeric(counter?.actualSinceResetKg));
      if (actualValues.some((value) => value === undefined)) {
        warnings.add(`conduit counter ${key} has unknown cumulative value; delta omitted`);
        continue;
      }
      const values = actualValues as number[];
      if (values.some((value, index) => index > 0 && value < values[index - 1] - COUNTER_EPSILON)) {
        warnings.add(`conduit counter ${key} reset or decreased; delta omitted`);
        continue;
      }
      const actualDeltaKg = values.at(-1)! - values[0];
      const nativeValues = observations.map((counter) => numeric(counter?.nativeLifetimeNowKg));
      let nativeLifetimeDeltaKg: number | undefined;
      let nativeDifferenceKg: number | undefined;
      const flowWarnings: string[] = [];
      if (nativeValues[0] !== undefined && nativeValues.at(-1) !== undefined) {
        if (nativeValues.some((value) => value === undefined)) {
          flowWarnings.push('native lifetime counter missing in an intermediate sample; cross-check marked unknown');
          warnings.add(`conduit counter ${key}: native lifetime counter has an intermediate gap`);
          nativeValues[0] = undefined;
        }
      }
      if (nativeValues[0] !== undefined && nativeValues.at(-1) !== undefined && nativeValues.every((value) => value !== undefined)) {
        nativeLifetimeDeltaKg = nativeValues.at(-1)! - nativeValues[0]!;
        if (nativeLifetimeDeltaKg < -COUNTER_EPSILON) {
          flowWarnings.push('native lifetime counter decreased; cross-check rejected');
          warnings.add(`conduit counter ${key}: native lifetime counter decreased`);
          nativeLifetimeDeltaKg = undefined;
        } else {
          nativeDifferenceKg = actualDeltaKg - nativeLifetimeDeltaKg;
          const toleranceKg = Math.max(0.001, Math.abs(actualDeltaKg) * 0.02);
          if (Math.abs(nativeDifferenceKg) > toleranceKg) {
            flowWarnings.push(`native lifetime difference deviates by ${nativeDifferenceKg.toFixed(4)} kg`);
            warnings.add(`conduit counter ${key}: native lifetime difference does not match actual meter delta`);
          }
        }
      } else flowWarnings.push('native lifetime difference unavailable');
      const eventValues = observations.map((counter) => numeric(counter?.eventCount));
      let eventDelta = eventValues[0] !== undefined && eventValues.at(-1) !== undefined ? eventValues.at(-1)! - eventValues[0]! : undefined;
      if (eventDelta !== undefined && eventDelta < 0) {
        flowWarnings.push('event counter decreased; event difference omitted');
        eventDelta = undefined;
      }
      flows.push({
        world: numeric(first.world) ?? identity.world ?? -1,
        buildingId: numeric(first.buildingId) ?? -1,
        x: numeric(first.x), y: numeric(first.y),
        prefab: typeof first.prefab === 'string' ? first.prefab : undefined,
        conduit: typeof first.conduit === 'string' ? first.conduit : 'unknown',
        output: typeof first.output === 'string' ? first.output : 'unknown',
        element: typeof first.element === 'string' ? first.element : 'unknown',
        actualDeltaKg, eventDelta, nativeLifetimeDeltaKg, nativeDifferenceKg,
        calibratedAtReset: typeof first.calibratedAtReset === 'boolean' ? first.calibratedAtReset : undefined,
        warnings: flowWarnings,
      });
    }
  }
  if (flows.length === 0 && valid) warnings.add('no conduit counter had both known endpoints and a continuous sample history');
  return {
    valid: valid && flows.length > 0,
    generation: identity.conduitGeneration,
    startGameSeconds: numeric(entries[0]?.data.timeSeconds) ?? numeric(entries[0]?.row.gameTimeSeconds),
    endGameSeconds: numeric(entries.at(-1)?.data.timeSeconds) ?? numeric(entries.at(-1)?.row.gameTimeSeconds),
    sampleCount: entries.length, flows, warnings: [...warnings],
  };
}

/** Tracks native power query points by coordinate without summing their time-series values. */
function powerLineTrends(rows: BalanceSample[], identity: BalanceIdentity): PowerLineTrend[] {
  const expectedRows = rows.map((_row, index) => index).filter((index) => rows[index]?.kind !== 'end');
  const byCoordinate = new Map<string, { world: number; x: number; y: number; samples: Map<number, BalanceObject | undefined> }>();
  rows.forEach((row, rowIndex) => {
    if (!Array.isArray(row.queries)) return;
    for (const value of row.queries as unknown[]) {
      const query = object(value); const spec = object(query?.query);
      if (!query) continue;
      if (spec?.group !== 'power') continue;
      const world = numeric(spec.world) ?? numeric(row.world); const x = numeric(spec.x); const y = numeric(spec.y);
      if (world === undefined || x === undefined || y === undefined || (identity.world !== undefined && world !== identity.world)) continue;
      const key = `${world}|${x}|${y}`;
      let line = byCoordinate.get(key);
      if (!line) { line = { world, x, y, samples: new Map() }; byCoordinate.set(key, line); }
      const data = query.error === undefined ? object(query.data) : undefined;
      line.samples.set(rowIndex, data);
    }
  });
  return [...byCoordinate.values()].map((line) => {
    const warnings: string[] = [];
    const missing = expectedRows.filter((index) => !line.samples.has(index) || !line.samples.get(index)).length;
    if (missing) warnings.push(`${missing} power query sample(s) missing or failed`);
    const values = [...line.samples.values()].filter((data): data is BalanceObject => !!data);
    const joules = values.map((data) => numeric(data.joules)).filter((value): value is number => value !== undefined);
    if (joules.length !== values.length) warnings.push('one or more line charge readings are unknown');
    const circuits = [...new Set(values.map((data) => numeric(data.circuit)).filter((value): value is number => value !== undefined))].sort((a, b) => a - b);
    if (circuits.length > 1) warnings.push('circuit identifier changed at this query coordinate');
    const powerLossSamples = values.filter((data) => data.connected === false || numeric(data.joules) === 0).length;
    const unknownLoadSamples = values.filter((data) => {
      const used = numeric(data.usedW);
      return used !== undefined && used < 0;
    }).length;
    if (unknownLoadSamples) warnings.push(`${unknownLoadSamples} sample(s) have negative usedW; load state is unknown, not classified as outage`);
    return {
      world: line.world, x: line.x, y: line.y, circuits, sampleCount: values.length,
      minJoules: joules.length ? Math.min(...joules) : undefined,
      startJoules: numeric([...line.samples.values()].find((data) => !!data)?.joules),
      endJoules: numeric([...line.samples.values()].reverse().find((data) => !!data)?.joules),
      powerLossSamples, unknownLoadSamples, warnings,
    };
  });
}

/** Analyzes one JSONL window without attributing pre-window accumulator values. */
function analyzeWindow(input: BalanceWindowInput, identity: BalanceIdentity, identityErrors: string[], conduitErrors: string[], maxGapSeconds: number): BalanceWindowReport {
  const warnings = new Set(identityErrors);
  const rows = input.rows;
  const times = rows.map((row) => numeric(row.gameTimeSeconds) ?? numeric(queryData(row, 'status')?.timeSeconds));
  const knownTimes = times.filter((value): value is number => value !== undefined);
  if (knownTimes.length !== rows.length || knownTimes.length < 2) warnings.add('missing game clock samples; duration is incomplete');
  let clockInvalid = false;
  let samplingGapExceeded = false;
  for (let index = 1; index < times.length; index++) {
    const previous = times[index - 1];
    const current = times[index];
    if (previous === undefined || current === undefined) continue;
    const gap = current - previous;
    if (gap < 0) { warnings.add('game clock decreased; counter comparison rejected'); clockInvalid = true; }
    else if (gap > maxGapSeconds) {
      samplingGapExceeded = true;
      warnings.add(`sample gap ${gap.toFixed(1)}s exceeds ${maxGapSeconds}s; window deltas rejected`);
    }
  }
  const meterRows = rows.filter((row) => !!queryData(row, 'production_meter'));
  if (meterRows.length !== rows.length) warnings.add('production_meter missing or failed on some rows; intervals around gaps were excluded');
  if (meterRows.length < 2) warnings.add('fewer than two production_meter samples; window deltas unavailable');
  const generations = meterRows.map((row) => queryData(row, 'production_meter')?.generation);
  if (generations.some((generation) => typeof generation !== 'string' || !generation)) warnings.add('production_meter generation missing; counter generation cannot be proven');
  if (new Set(generations.filter((value): value is string => typeof value === 'string')).size > 1) warnings.add('production_meter generation changed within window; window deltas rejected');
  const baseValid = identityErrors.length === 0 && !clockInvalid && !samplingGapExceeded && meterRows.length >= 2 &&
    generations.every((generation) => typeof generation === 'string' && generation === identity.generation);
  let metrics: BalanceMetrics | undefined;
  if (baseValid) metrics = calculateMeterDeltas(rows, identity, warnings);
  const state = snapshot(rows, identity);
  if (state.minHealth !== undefined && state.minHealth < HEALTH_WARNING_THRESHOLD) warnings.add(`duplicant health fell below ${HEALTH_WARNING_THRESHOLD}`);
  if (state.minBreath !== undefined && state.minBreath < BREATH_WARNING_THRESHOLD) warnings.add(`duplicant breath fell below ${BREATH_WARNING_THRESHOLD}`);
  if (state.foodAccessibleStart === false || state.foodAccessibleEnd === false) warnings.add('food query marks accessible inventory false; totals are not available food');
  const foodStart = state.foodKcalStartByWorld ? Object.values(state.foodKcalStartByWorld).reduce((sum, value) => sum + value, 0) : undefined;
  const foodEnd = state.foodKcalEndByWorld ? Object.values(state.foodKcalEndByWorld).reduce((sum, value) => sum + value, 0) : undefined;
  if (foodStart !== undefined && foodEnd !== undefined && foodEnd < foodStart) warnings.add('reported food kcal decreased during window');
  if (metrics) {
    const oxygenSources = metrics.oxygenProducedKg.electrolyzer + metrics.oxygenProducedKg.algae + metrics.oxygenProducedKg.other;
    const oxygenDemand = metrics.oxygenConsumedKg.duplicants + metrics.oxygenConsumedKg.other;
    if (oxygenDemand > 0 && oxygenSources === 0) warnings.add('oxygen use was measured but no oxygen production source delta was observed');
    else if (oxygenDemand > oxygenSources + COUNTER_EPSILON) warnings.add('observed oxygen output is below observed oxygen use; incomplete visible sources may change this balance');
    if (metrics.allocatedToConsumersJ > metrics.generatedJ + COUNTER_EPSILON && metrics.allocatedToConsumersJ > 0)
      warnings.add('metered generator output is below allocated consumer energy; storage or unobserved generation may cover the difference');
  }
  const conduit = conduitBalance(rows, identity, conduitErrors, !clockInvalid && !samplingGapExceeded && knownTimes.length === rows.length);
  for (const warning of conduit.warnings) warnings.add(warning);
  const powerLines = powerLineTrends(rows, identity);
  for (const line of powerLines) for (const warning of line.warnings) warnings.add(`power (${line.x},${line.y}): ${warning}`);
  const regions = regionTrends(rows, identity);
  if (!regions.length) warnings.add('regional visible cells snapshots unavailable; oxygen, carbon dioxide and temperature trends unknown');
  else {
    for (const region of regions) for (const warning of region.warnings) warnings.add(`cells ${region.x},${region.y},${region.width},${region.height}: ${warning}`);
    warnings.add('cells query does not expose pressure; report uses per-cell oxygen/carbon-dioxide mass in kg and never labels it pressure');
  }
  const startGameSeconds = knownTimes[0];
  const endGameSeconds = knownTimes.at(-1);
  const generationChanged = generations.some((generation) => generation !== identity.generation);
  return {
    name: input.name, valid: baseValid && !generationChanged,
    identity, startGameSeconds, endGameSeconds,
    durationGameSeconds: startGameSeconds !== undefined && endGameSeconds !== undefined && !clockInvalid ? endGameSeconds - startGameSeconds : undefined,
    sampleCount: rows.length, meterSampleCount: meterRows.length, metrics: baseValid ? metrics : undefined,
    conduit, powerLines, regions, ...state, warnings: [...warnings],
  };
}

/** Verifies identifiers stay constant across every selected window. */
function identityProblems(rows: BalanceSample[], identity: BalanceIdentity): string[] {
  const problems: string[] = [];
  const fields: (keyof BalanceIdentity)[] = ['saveId', 'session', 'world'];
  for (const field of fields) {
    const values = rows.map((row) => row[field]).filter((value) => value !== undefined && value !== null);
    const unique = new Set(values.map(String));
    if (values.length !== rows.length || unique.size !== 1 || identity[field] === undefined) problems.push(`${field} missing or changed across selected windows`);
  }
  const generations = rows.flatMap((row) => {
    const value = queryData(row, 'production_meter')?.generation;
    return typeof value === 'string' && value.length ? [value] : [];
  });
  if (generations.length === 0 || generations.length !== rows.filter((row) => !!queryData(row, 'production_meter')).length ||
    new Set(generations).size !== 1 || identity.generation === undefined) problems.push('production_meter generation missing or changed across selected windows');
  return problems;
}

/** Renders source-separated measured balances and quality warnings. */
function render(result: Omit<LongrunBalanceResult, 'markdown'>): string {
  const lines = [
    '# 缺氧长线物料与能量平衡（离线）', '',
    '所有流量仅由同一窗口内相邻、同身份的累计计数器差分得到。新出现计数器的初始值、额定速率和窗口开始前的累计量均不计入。',
    `身份：production generation=${result.identity.generation ?? '未知'}; conduit generation=${result.identity.conduitGeneration ?? '未知'}; session=${result.identity.session ?? '未知'}; saveId=${result.identity.saveId ?? '未知'}; world=${result.identity.world ?? '未知'}.`, '',
    '## 生产、消耗与库存', '',
    '| 窗口 | 游戏秒 | 有效 | 样本/meter | 氧气电解产出 kg | 氧气藻类产出 kg | 氧气其他产出 kg | 复制人耗氧 kg | 其他耗氧 kg | 水输入 kg | 氢气产出/输入 kg | 发电/设备分配 J | 摄入 kcal | 最低健康/呼吸 | 食物 kcal 起→止（可达） |',
    '|---|---:|:---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|',
  ];
  const safe = (value: unknown) => String(value ?? '未知').replace(/[|\r\n]/g, ' ');
  for (const window of result.windows) {
    const metrics = window.metrics;
    const foodStart = window.foodKcalStartByWorld && Object.values(window.foodKcalStartByWorld).reduce((sum, value) => sum + value, 0);
    const foodEnd = window.foodKcalEndByWorld && Object.values(window.foodKcalEndByWorld).reduce((sum, value) => sum + value, 0);
    const access = `${window.foodAccessibleStart ?? '未知'}→${window.foodAccessibleEnd ?? '未知'}`;
    lines.push(`| ${safe(window.name)} | ${format(window.startGameSeconds)}→${format(window.endGameSeconds)} (${format(window.durationGameSeconds)}) | ${window.valid ? '是' : '否'} | ${window.sampleCount}/${window.meterSampleCount} | ${format(metrics?.oxygenProducedKg.electrolyzer)} | ${format(metrics?.oxygenProducedKg.algae)} | ${format(metrics?.oxygenProducedKg.other)} | ${format(metrics?.oxygenConsumedKg.duplicants)} | ${format(metrics?.oxygenConsumedKg.other)} | ${format(metrics?.waterConsumedKg)} | ${format(metrics?.hydrogenProducedKg)} / ${format(metrics?.hydrogenConsumedKg)} | ${format(metrics?.generatedJ)} / ${format(metrics?.allocatedToConsumersJ)} | ${format(metrics?.ingestedKcal)} | ${format(window.minHealth)} / ${format(window.minBreath)} | ${format(foodStart)}→${format(foodEnd)} (${access}) |`);
  }
  lines.push('', '## Conduit 设备差分与 nativeLifetime 复核', '',
    '每行是单设备、方向、元素的窗口首尾差；有缺项、不连续或回退时不生成可信差值。', '',
    '| 窗口 | generation | world | buildingId | prefab | conduit | 方向 | 元素 | actual Δkg | events Δ | nativeLifetime Δkg | actual-native Δkg | reset校准 |',
    '|---|---|---:|---:|---|---|---|---|---:|---:|---:|---:|:---:|');
  for (const window of result.windows) {
    const report = window.conduit;
    if (!report.flows.length) lines.push(`| ${safe(window.name)} | ${safe(report.generation)} | 未知 | 未知 | 未知 | 未知 | 未知 | 未知 | 未知 | 未知 | 未知 | 未知 | 未知 |`);
    for (const flow of report.flows) lines.push(`| ${safe(window.name)} | ${safe(report.generation)} | ${flow.world} | ${flow.buildingId} | ${safe(flow.prefab)} | ${safe(flow.conduit)} | ${safe(flow.output)} | ${safe(flow.element)} | ${format(flow.actualDeltaKg)} | ${format(flow.eventDelta)} | ${format(flow.nativeLifetimeDeltaKg)} | ${format(flow.nativeDifferenceKg)} | ${flow.calibratedAtReset ?? '未知'} |`);
  }
  lines.push('', '## 供电查询点', '',
    'minJoules 为该坐标全部离散读数中的最低值，不是累计量。断电采样仅按 disconnected 或零电量计；负 usedW 单列未知。', '',
    '| 窗口 | world | x,y | circuit IDs | 样本 | minJoules | 首→末 Joules | 断电样本 | 未知负 usedW |',
    '|---|---:|---|---|---:|---:|---:|---:|---:|');
  for (const window of result.windows) for (const line of window.powerLines) {
    lines.push(`| ${safe(window.name)} | ${line.world} | ${line.x},${line.y} | ${line.circuits.join(',') || '未知'} | ${line.sampleCount} | ${format(line.minJoules)} | ${format(line.startJoules)}→${format(line.endJoules)} | ${line.powerLossSamples} | ${line.unknownLoadSamples} |`);
  }
  lines.push('', '## Cells 矩形端点趋势', '',
    '每个矩形独立列首尾快照，不把重叠矩形或时间样本相加。气体质量单位为每格 kg；native cells 查询不提供压力。', '',
    '| 窗口 | world | x,y,width,height | 样本 | 氧气质量 kg 起→止 | CO₂ 质量 kg 起→止 | 平均温度 K 起→止 | 压力 |',
    '|---|---:|---|---:|---:|---:|---:|---|');
  for (const window of result.windows) for (const region of window.regions) {
    lines.push(`| ${safe(window.name)} | ${region.world} | ${region.x},${region.y},${region.width},${region.height} | ${region.sampleCount} | ${format(region.oxygenStartKg)}→${format(region.oxygenEndKg)} | ${format(region.carbonDioxideStartKg)}→${format(region.carbonDioxideEndKg)} | ${format(region.gasTemperatureStartK)}→${format(region.gasTemperatureEndK)} | 未提供（非压力值） |`);
  }
  lines.push('', '## 保守告警', '');
  for (const window of result.windows) {
    lines.push(`### ${safe(window.name)}（production valid=${window.valid}; conduit valid=${window.conduit.valid}）`, '');
    const allWarnings = new Set(window.warnings);
    for (const warning of window.conduit.warnings) allWarnings.add(`conduit: ${warning}`);
    for (const flow of window.conduit.flows) for (const warning of flow.warnings) allWarnings.add(`conduit ${flow.buildingId}/${flow.element}: ${warning}`);
    for (const line of window.powerLines) for (const warning of line.warnings) allWarnings.add(`power ${line.x},${line.y}: ${warning}`);
    for (const region of window.regions) for (const warning of region.warnings) allWarnings.add(`cells ${region.x},${region.y},${region.width},${region.height}: ${warning}`);
    if (!allWarnings.size) lines.push('未发现缺失项或需谨慎解释的趋势。');
    else for (const warning of allWarnings) lines.push(`- ${warning}`);
    lines.push('');
  }
  lines.push('说明：可见性限制会导致计数项消失或未观测；meter 差值按设备分别报告，未计入额定值。nativeLifetime 仅作为可用时的交叉校验。电量最小值是 query 坐标上的仪表读数；cells 氧气/二氧化碳按格质量 kg 展示，不换算成压力。', '');
  return lines.join('\n');
}
/** Formats optional metrics without substituting zero for missing measurements. */
function format(value: number | undefined): string {
  return value === undefined ? '未知' : value.toFixed(2);
}

/** Analyzes several ordered files; every file starts a new counter-delta baseline. */
export function analyzeLongrunBalance(windows: BalanceWindowInput[], maxSampleGapSeconds = DEFAULT_MAX_SAMPLE_GAP_SECONDS): LongrunBalanceResult {
  if (!Number.isFinite(maxSampleGapSeconds) || maxSampleGapSeconds <= 0) throw new Error('maxSampleGapSeconds must be positive');
  const allRows = windows.flatMap((window) => window.rows);
  const identity = identityFrom(allRows);
  const identityErrors = identityProblems(allRows, identity);
  let previousTime: number | undefined;
  let globalClockChanged = false;
  for (const row of allRows) {
    const time = numeric(row.gameTimeSeconds) ?? numeric(queryData(row, 'status')?.timeSeconds);
    if (time === undefined) continue;
    if (previousTime !== undefined && time < previousTime) globalClockChanged = true;
    previousTime = time;
  }
  if (globalClockChanged) identityErrors.push('game clock decreased across selected files');
  const conduitErrors = conduitIdentityProblems(allRows, identity);
  const reports = windows.map((window) => analyzeWindow(window, identity, identityErrors, conduitErrors, maxSampleGapSeconds));
  const markdown = render({ identity, windows: reports });
  return { identity, windows: reports, markdown };
}

/** Reads JSONL files, preserving the supplied order as the timeline order. */
export async function analyzeLongrunBalanceFiles(paths: string[], maxSampleGapSeconds = DEFAULT_MAX_SAMPLE_GAP_SECONDS): Promise<LongrunBalanceResult> {
  const windows = await Promise.all(paths.map(async (path) => {
    const text = await readFile(path, 'utf8');
    const rows: BalanceSample[] = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const parsed = object(JSON.parse(line));
      if (parsed) rows.push(parsed);
    }
    return { name: basename(path, '.jsonl'), rows };
  }));
  return analyzeLongrunBalance(windows, maxSampleGapSeconds);
}

/** Resolves and constrains CLI inputs and report output to .bin/longrun. */
function inside(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

/** Explicit offline CLI; it never connects to the game or MCP. */
async function main(argv: string[]) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  const longrun = resolve(root, '.bin/longrun');
  const files: string[] = [];
  let output: string | undefined;
  let maxGap = DEFAULT_MAX_SAMPLE_GAP_SECONDS;
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === '--files') {
      while (argv[index + 1] && !argv[index + 1].startsWith('--')) files.push(resolve(root, argv[++index]));
      continue;
    }
    if (arg === '--output' || arg === '--max-gap-seconds') {
      const value = argv[++index];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value`);
      if (arg === '--output') output = resolve(root, value);
      else maxGap = Number(value);
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  if (!files.length) throw new Error('Provide one or more JSONL files with --files');
  if (!output) throw new Error('Provide --output under .bin/longrun');
  if (!inside(longrun, output)) throw new Error('Output must stay under .bin/longrun');
  for (const file of files) if (!inside(longrun, file)) throw new Error('Input files must stay under .bin/longrun');
  if (files.some((file) => file === output)) throw new Error('Output cannot overwrite an input file');
  const result = await analyzeLongrunBalanceFiles(files, maxGap);
  await writeFile(output, result.markdown, 'utf8');
  console.log(`Wrote ${output}; ${result.windows.length} window(s), ${result.windows.filter((window) => window.valid).length} valid.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : 'Long-run balance analysis failed');
    process.exitCode = 1;
  });
}

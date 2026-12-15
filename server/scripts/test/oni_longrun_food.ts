import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Parsed JSON object. */
export type FoodObject = Record<string, unknown>;

/** One JSONL monitor row. */
export type FoodMonitorRow = FoodObject;

/** One ordered monitor file. */
export interface FoodWindowInput {
  /** Source filename without extension. */
  name: string;
  /** JSONL rows in file order. */
  rows: FoodMonitorRow[];
}

/** Shared save and simulation identity. */
export interface FoodIdentity {
  /** Selected save identifier. */
  saveId?: string;
  /** Live session identifier. */
  session?: string;
  /** World analyzed from the input files. */
  world?: number;
  /** Production meter RAM generation. */
  generation?: string;
}

/** Exclusive primary inventory category, with risk and location tracked from source fields. */
export interface FoodStockClasses {
  /** Confirmed edible, fresh or natively non-rotting, food-poisoning-free, unreserved and reachable calories. */
  sterileReachableKcal: number;
  /** Food listed in a production storage. */
  productionStorageKcal: number;
  /** Item calories proportionally covered by native reserved mass. */
  reservedKcal: number;
  /** Calories physically in a duplicant inventory. */
  carriedKcal: number;
  /** Food that cannot currently be reached or is not allowed for an eat chore. */
  inaccessibleKcal: number;
  /** Food with stale/unknown safety, unknown permissions or other unclassified risk. */
  otherRiskKcal: number;
  /** Reachable production-storage calories that meet the same safety checks. */
  reachableInProcessKcal: number;
}

/** Stock at a time point, grouped by food prefab. */
export interface FoodStockSnapshot {
  /** Whether the access query proves the listed item set is complete. */
  complete: boolean;
  /** Count of listed food objects. */
  itemCount: number;
  /** Category totals by prefab. */
  byPrefab: Record<string, FoodStockClasses>;
  /** Total confirmed immediately reachable stock from listed objects. */
  sterileReachableKcal: number;
  /** Total confirmed reachable in-process stock from listed objects. */
  reachableInProcessKcal: number;
}

/** Food prefab balance from endpoint stocks and actual ingestion counters. */
export interface FoodPrefabBalance {
  /** Food prefab as named by food_access or production_meter. */
  foodPrefab: string;
  /** Start/end immediately reachable calories, if both snapshots are complete. */
  startReachableKcal?: number;
  endReachableKcal?: number;
  /** Start/end reachable in-process calories. */
  startInProcessKcal?: number;
  endInProcessKcal?: number;
  /** Full exclusive category counts from first/last food_access snapshots. */
  startClasses?: FoodStockClasses;
  endClasses?: FoodStockClasses;
  /** Strictly measured ingestion difference for this prefab. */
  actualIngestedKcal?: number;
  /** Known subset of ingestion where another counter lacked a baseline or continuity. */
  knownPartialIngestedKcal: number;
  /** (end reachable+process stock − start reachable+process stock) + actual ingestion. */
  netReplenishmentResidualKcal?: number;
  /** Existing opening items newly cached as reachable; explanatory subset of stock delta. */
  existingItemsBecameReachableKcal: number;
  /** Newly observed non-process items; origin may be local production or external transport. */
  newlyObservedNonProcessKcal: number;
  /** Newly observed production-storage items; not counted as harvest. */
  newlyObservedProcessKcal: number;
  /** Lowest observed immediately reachable calories for this prefab. */
  lowestObservedReachableKcal?: number;
  /** Why the residual could not be established. */
  warnings: string[];
}

/** Per-duplicant body reserve and measured food consumption. */
export interface DuplicantFoodReport {
  /** Stable native duplicant id. */
  duplicantId: number;
  /** Start/end stored calorie value. */
  startBodyCalories?: number;
  endBodyCalories?: number;
  /** Body reserve endpoint difference, independent of ingested food. */
  bodyCaloriesDelta?: number;
  /** Food meter delta, only when all relevant prefab counters are continuous. */
  actualIngestedKcal?: number;
  /** Known counter deltas when total intake cannot be proven. */
  knownPartialIngestedKcal: number;
  /** Food prefab keys with missing baseline, gaps or resets. */
  unknownFoodPrefabs: string[];
  /** Start/end population counts include all duplicants observed in selected world. */
  warnings: string[];
}

/** Actual fruit objects produced by one native crop source during a proven counter interval. */
export interface CropYieldReport {
  /** Source world, source entity ID/key, prefab and observed coordinates. */
  world: number;
  sourceInstanceId: number;
  sourceKey: string;
  sourcePrefab: string;
  sourceX: number;
  sourceY: number;
  /** Native ReceptacleMonitor classification; unknown is retained as unknown. */
  origin: string;
  /** Classification sampled at OnSpawn, provisional until an actual fruit output occurs. */
  originAtSpawn?: string;
  productPrefab: string;
  /** Cumulative-counter differences, absent when baseline or continuity is unproven. */
  actualFruitInstances?: number;
  actualUnits?: number;
  actualKcal?: number;
  /** Last output instance and simulation clock observed at the endpoint. */
  lastFruitInstanceId?: number;
  lastGameSeconds?: number;
  warnings: string[];
}

/** Native food freshness observations without attributing vanished items to spoilage. */
export interface FoodRotReport {
  /** Latest complete snapshot counts and risky calories, or unknown if no such listing exists. */
  latestComplete: boolean;
  nativeNonRottingItems?: number;
  nativeRottingItems?: number;
  unknownRotConfigurationItems?: number;
  staleOrSpoiledRottingKcal?: number;
  /** Sum of consecutive same-instance decreases in native remainingRotFraction. */
  itemsWithObservedRotDecrease: number;
  observedRotFractionDecrease: number;
  /** Item IDs disappearing from complete visible snapshots; cause remains unresolved. */
  unresolvedVisibleExits: number;
  warnings: string[];
}

/** Deduplicated continuous observation across adjacent JSONL windows. */
export interface FoodContinuityRun {
  /** Windows represented by this identity- and clock-bounded run. */
  sourceWindows: string[];
  startGameSeconds?: number;
  endGameSeconds?: number;
  sampledGameSeconds: number;
  observedCycles: number;
  minimumReachableKcal?: number;
  actualHarvestFruitInstances?: number;
  actualHarvestUnits?: number;
  actualHarvestKcal?: number;
  /** Measured kcal from confirmed cultivated sources with native kcal, excluding wild/unclassified or unknown-calorie output. */
  cultivatedKnownHarvestKcalLowerBound?: number;
  /** Known cultivated fruit instances included in the conservative kcal lower bound. */
  cultivatedKnownHarvestFruitInstances?: number;
  /** Measured wild-source kcal deliberately excluded from cultivated supply. */
  excludedWildHarvestKcal?: number;
  /** Measured wild-source fruit instances, regardless of whether Edible kcal exists. */
  excludedWildHarvestFruitInstances?: number;
  /** Measured kcal from sources whose cultivation origin is not classified. */
  excludedUnclassifiedHarvestKcal?: number;
  /** Measured fruit instances whose source origin is not classified. */
  excludedUnclassifiedHarvestFruitInstances?: number;
  /** Measured fruit instances whose kcal could not be read from native Edible data. */
  excludedUnknownKcalHarvestFruitInstances?: number;
  harvestOutputComplete: boolean;
  harvestKcalPerObservedCycle?: number;
  actualIngestedKcal?: number;
  actualIngestedKcalPerObservedCycle?: number;
  windowsAllFormal: boolean;
  publicFoodCheck: string;
  warnings: string[];
}

/** One per-cycle or per-window trend. */
export interface FoodTrendReport {
  /** Window name or cycle number. */
  label: string;
  /** Files contributing deduplicated samples. */
  sourceWindows: string[];
  /** Start/end simulation times for the observed samples. */
  startGameSeconds?: number;
  endGameSeconds?: number;
  /** Sum of adjacent sample intervals within this trend. */
  sampledGameSeconds: number;
  /** Number of deduplicated samples in this trend. */
  sampleCount: number;
  /** Duplicant counts at first/last samples and observed extrema. */
  peopleStart?: number;
  peopleEnd?: number;
  minPeople?: number;
  maxPeople?: number;
  /** Minimum observed accessible calories; incomplete query coverage is flagged. */
  minimumReachableKcal?: number;
  minimumReachableCoverage: number;
  /** Stock and intake analysis, separately by food prefab. */
  prefabs: FoodPrefabBalance[];
  /** Per-duplicant consumption and body reserve changes. */
  duplicants: DuplicantFoodReport[];
  /** Actual Crop.SpawnAndGetSomeFruit measurements, never configured yield estimates. */
  cropYields: CropYieldReport[];
  /** Number of samples containing the separate crop_meter query. */
  cropMeterSamples: number;
  /** Freshness and native rot configuration evidence from visible food instances. */
  foodRot: FoodRotReport;
  /** Explicit missing data and continuity warnings. */
  warnings: string[];
}

/** One monitor window control outcome and its food trend. */
export interface FoodWindowReport extends FoodTrendReport {
  /** Save/session/world/meter generation used by this window. */
  identity: FoodIdentity;
  /** Whether all rows inside this window use one proven identity. */
  identityValid: boolean;
  /** Classified control outcome. */
  outcome: 'formal-candidate' | 'rescue-or-exception' | 'failed' | 'incomplete';
  /** True only for a normal time-limit end with pause, speed restore and stable identity. */
  formalPass: boolean;
  /** End-event reason, if present. */
  endReason?: string;
  /** End-event control verifications. */
  endPaused?: boolean;
  endSpeedRestored?: boolean;
  /** Food access and consumption meter data sample counts. */
  foodAccessSamples: number;
  productionMeterSamples: number;
}

/** Whole report for selected windows. */
export interface FoodAnalysisResult {
  /** Whether every input window qualifies as a formal pass. */
  formalPass: boolean;
  /** Selected windows, preserving input order. */
  windows: FoodWindowReport[];
  /** Deduplicated per-cycle trends that never cross identity or long time gaps. */
  cycles: FoodTrendReport[];
  /** Continuous multi-file runs using deduplicated samples and cumulative endpoints once. */
  continuousRuns: FoodContinuityRun[];
  /** Unique simulation time credited after overlap removal and gap checks. */
  accumulatedGameSeconds: number;
  /** Identity changes and sampling gaps between input files. */
  continuityWarnings: string[];
  /** Report markdown. */
  markdown: string;
}

/** Group by primary inventory classification. */
const CATEGORY_KEYS: (keyof FoodStockClasses)[] = [
  'sterileReachableKcal', 'productionStorageKcal', 'reservedKcal', 'carriedKcal',
  'inaccessibleKcal', 'otherRiskKcal', 'reachableInProcessKcal',
];
const DEFAULT_MAX_SAMPLE_GAP_SECONDS = 10;
const NORMAL_TIME_LIMIT_REASON = '游戏内时间上限达到。';
const COUNTER_EPSILON = 1e-7;

/** Narrows JSON values to records. */
function object(value: unknown): FoodObject | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as FoodObject : undefined;
}

/** Accepts finite numeric values only. */
function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Reads a data payload for the first successful named query. */
function queryData(row: FoodMonitorRow, group: string): FoodObject | undefined {
  if (!Array.isArray(row.queries)) return undefined;
  for (const value of row.queries as unknown[]) {
    const query = object(value);
    if (!query || object(query.query)?.group !== group || query.error !== undefined) continue;
    return object(query.data);
  }
  return undefined;
}

/** Creates an empty exclusive classification record. */
function emptyClasses(): FoodStockClasses {
  return {
    sterileReachableKcal: 0, productionStorageKcal: 0, reservedKcal: 0,
    carriedKcal: 0, inaccessibleKcal: 0, otherRiskKcal: 0, reachableInProcessKcal: 0,
  };
}

/** Adds a numeric amount to one classification. */
function addCategory(target: FoodStockClasses, key: keyof FoodStockClasses, kcal: number): void {
  target[key] += kcal;
}

/** Resolves an item's conservative inventory amounts using only food_access evidence. */
function classifyFood(item: FoodObject, worldDuplicantIds?: Set<number>): { prefab: string; classes: FoodStockClasses; eligibleStockKcal: number; itemId?: string; reachable: boolean; navigation?: boolean; production: boolean; productionStorageKcal: number; nativeNonRotting?: boolean; freshness?: string; remainingRotFraction?: number; caloriesKcal?: number; warnings: string[] } {
  const warnings: string[] = [];
  const prefab = typeof item.prefab === 'string' && item.prefab ? item.prefab : typeof item.foodPrefab === 'string' ? item.foodPrefab : 'unknown';
  const kcal = number(item.caloriesKcal);
  const mass = number(item.massKg);
  const classes = emptyClasses();
  if (kcal === undefined || kcal < 0) {
    warnings.push(`${prefab}: caloriesKcal missing or invalid`);
    return { prefab, classes, eligibleStockKcal: 0, itemId: item.id === undefined ? undefined : String(item.id), reachable: item.canNavigateToByAnyDuplicantCached === true && item.nativeEatChoreAllowed === true, navigation: typeof item.canNavigateToByAnyDuplicantCached === 'boolean' ? item.canNavigateToByAnyDuplicantCached : undefined, production: item.productionStorage === true, productionStorageKcal: 0, warnings };
  }
  const foodPoisoning = object(item.disease)?.foodPoisoning;
  const freshness = object(item.freshness)?.state;
  const freshnessName = typeof freshness === 'string' ? freshness : undefined;
  const rotSafe = freshness === 'fresh' || item.nativeNonRotting === true;
  let permittedByDiet: boolean | undefined = true;
  if (Object.prototype.hasOwnProperty.call(item, 'permittedDuplicantIds')) {
    if (!Array.isArray(item.permittedDuplicantIds)) permittedByDiet = undefined;
    else if (item.permittedDuplicantIds.length === 0) permittedByDiet = false;
    else if (!worldDuplicantIds) permittedByDiet = undefined;
    else {
      const permittedIds = item.permittedDuplicantIds.map(number).filter((id): id is number => id !== undefined);
      permittedByDiet = permittedIds.length === item.permittedDuplicantIds.length && permittedIds.some((id) => worldDuplicantIds.has(id));
    }
  }
  const safeFood = item.edibleComponent === true && item.nativeEatChoreAllowed === true &&
    item.canNavigateToByAnyDuplicantCached === true && foodPoisoning === false && rotSafe && permittedByDiet === true;
  const isProduction = item.productionStorage === true;
  const isCarried = item.location === 'duplicant_inventory' || item.location === 'carried';
  const nav = item.canNavigateToByAnyDuplicantCached;
  const eatAllowed = item.nativeEatChoreAllowed;
  const itemId = item.id === undefined || item.id === null ? undefined : String(item.id);
  let eligibleStockKcal = 0;
  if (isProduction) {
    addCategory(classes, 'productionStorageKcal', kcal);
    const reserved = number(item.reservedAmount);
    const noReservation = reserved === 0;
    const canReachProcess = safeFood && noReservation;
    if (canReachProcess) {
      addCategory(classes, 'reachableInProcessKcal', kcal);
      eligibleStockKcal = kcal;
    } else warnings.push(`${prefab}: production storage excluded from reachable in-process balance`);
  } else if (isCarried) {
    addCategory(classes, 'carriedKcal', kcal);
  } else {
    const reservedAmount = number(item.reservedAmount);
    let reservedKcal = 0;
    if (reservedAmount !== undefined && reservedAmount > 0 && mass !== undefined && mass > 0)
      reservedKcal = kcal * Math.min(1, reservedAmount / mass);
    else if (reservedAmount === undefined) warnings.push(`${prefab}: reservation amount unknown; item is not treated as unreserved`);
    addCategory(classes, 'reservedKcal', reservedKcal);
    const unreservedKcal = Math.max(0, kcal - reservedKcal);
    if (nav === false || eatAllowed === false || permittedByDiet === false) addCategory(classes, 'inaccessibleKcal', unreservedKcal);
    else if (safeFood && reservedAmount === 0) {
      addCategory(classes, 'sterileReachableKcal', unreservedKcal);
      eligibleStockKcal = unreservedKcal;
    } else addCategory(classes, 'otherRiskKcal', unreservedKcal);
  }
  if (foodPoisoning === true) warnings.push(`${prefab}: food-poisoning risk reported`);
  if (permittedByDiet === false) warnings.push(`${prefab}: permittedDuplicantIds proves no current-world duplicant can eat this prefab`);
  else if (permittedByDiet === undefined) warnings.push(`${prefab}: permittedDuplicantIds is null or cannot be checked against the world crew; excluded from available stock`);
  else if (!Object.prototype.hasOwnProperty.call(item, 'permittedDuplicantIds')) warnings.push(`${prefab}: legacy food_access has no permittedDuplicantIds; native eat permission is used for compatibility`);
  if (freshness !== 'fresh' && item.nativeNonRotting !== true && !isProduction && !isCarried) warnings.push(`${prefab}: freshness is ${String(freshness ?? 'unknown')} and native non-rotting configuration is unproven; excluded from sterile reachable stock`);
  if (nav === false) warnings.push(`${prefab}: native cached navigation says unreachable by any duplicant`);
  if (item.productionStorage === null || item.productionStorage === undefined) {
    if (item.location === 'storage') warnings.push(`${prefab}: storage production status unknown; not counted as production output`);
  }
  return {
    prefab, classes, eligibleStockKcal, itemId,
    reachable: nav === true && eatAllowed === true,
    navigation: typeof nav === 'boolean' ? nav : undefined,
    production: isProduction, productionStorageKcal: isProduction ? kcal : 0,
    nativeNonRotting: item.nativeNonRotting === true ? true : item.nativeNonRotting === false ? false : undefined,
    freshness: freshnessName, remainingRotFraction: number(object(item.freshness)?.remainingRotFraction), caloriesKcal: kcal,
    warnings,
  };
}

/** Reads a complete, paginated food_access snapshot; other groups are never used as fallback. */
function foodSnapshot(sample: FoodMonitorRow, world: number | undefined): { snapshot?: FoodStockSnapshot; items: Map<string, ReturnType<typeof classifyFood>>; warnings: string[] } {
  const data = queryData(sample, 'food_access');
  if (!data || !Array.isArray(data.items)) return { items: new Map(), warnings: ['food_access query missing or failed'] };
  const rawItems = (data.items as unknown[]).map(object).filter((item): item is FoodObject => !!item);
  const offset = number(data.offset) ?? 0;
  const total = number(data.total);
  const visibleTotal = number(data.totalVisibleFoodInstances);
  const complete = offset === 0 && total !== undefined && rawItems.length >= total && (visibleTotal === undefined || rawItems.length >= visibleTotal);
  const warnings: string[] = [];
  if (!complete) warnings.push(`food_access listing incomplete: items=${rawItems.length}, total=${total ?? 'unknown'}, visibleTotal=${visibleTotal ?? 'unknown'}, offset=${offset}`);
  const crewData = queryData(sample, 'duplicants');
  const crewItems = Array.isArray(crewData?.items) ? (crewData.items as unknown[]).map(object).filter((entry): entry is FoodObject => !!entry) : undefined;
  const worldDuplicantIds = crewItems ? new Set(crewItems.filter((entry) => world === undefined || number(entry.world) === world).map((entry) => number(entry.id)).filter((id): id is number => id !== undefined)) : undefined;
  if (!worldDuplicantIds && rawItems.some((item) => Object.prototype.hasOwnProperty.call(item, 'permittedDuplicantIds')))
    warnings.push('permittedDuplicantIds present but duplicants query is missing; matching eaters cannot be verified');
  const items = new Map<string, ReturnType<typeof classifyFood>>();
  const byPrefab: Record<string, FoodStockClasses> = {};
  let sterileReachableKcal = 0;
  let reachableInProcessKcal = 0;
  for (const raw of rawItems) {
    const itemWorld = number(raw.world);
    if (world !== undefined && itemWorld !== undefined && itemWorld !== world) continue;
    const classified = classifyFood(raw, worldDuplicantIds);
    const target = byPrefab[classified.prefab] ??= emptyClasses();
    for (const key of CATEGORY_KEYS) target[key] += classified.classes[key];
    sterileReachableKcal += classified.classes.sterileReachableKcal;
    reachableInProcessKcal += classified.classes.reachableInProcessKcal;
    warnings.push(...classified.warnings);
    if (classified.itemId !== undefined) items.set(`${itemWorld ?? world ?? 'unknown'}|${classified.itemId}`, classified);
    else warnings.push(`${classified.prefab}: item id missing; opening-item attribution unavailable`);
  }
  return { snapshot: { complete, itemCount: rawItems.length, byPrefab, sterileReachableKcal, reachableInProcessKcal }, items, warnings };
}

/** Resolves save/session/world and meter generation for one row. */
function rowIdentity(row: FoodMonitorRow): FoodIdentity {
  const meter = queryData(row, 'production_meter');
  return {
    saveId: typeof row.saveId === 'string' ? row.saveId : undefined,
    session: typeof row.session === 'string' ? row.session : undefined,
    world: number(row.world),
    generation: typeof meter?.generation === 'string' ? meter.generation : undefined,
  };
}

/** Stable key used to avoid merging samples across saves, sessions or meter generations. */
function identityKey(identity: FoodIdentity): string {
  return `${identity.saveId ?? '?'}|${identity.session ?? '?'}|${identity.world ?? '?'}|${identity.generation ?? '?'}`;
}

/** Determines whether every row in a window has the same rooted identity and meter generation. */
function validateIdentity(rows: FoodMonitorRow[]): { identity: FoodIdentity; valid: boolean; warnings: string[] } {
  const identities = rows.map(rowIdentity);
  const identity = identities.find((value) => value.saveId && value.session && value.world !== undefined && value.generation) ?? {};
  const warnings: string[] = [];
  for (const key of ['saveId', 'session', 'world', 'generation'] as const) {
    const values = identities.map((value) => value[key]);
    if (values.some((value) => value === undefined) || new Set(values.map(String)).size !== 1)
      warnings.push(`${key} missing or changed inside window`);
  }
  return { identity, valid: warnings.length === 0, warnings };
}

/** Selects a data-bearing timeline sample; end control rows remain available separately. */
function sampleRows(rows: FoodMonitorRow[]): FoodMonitorRow[] {
  return rows.filter((row) => row.kind !== 'end' || ['food_access', 'production_meter', 'duplicants', 'crop_meter'].some((group) => !!queryData(row, group)));
}

/** Returns known category stock; complete listings establish absent-prefab zero. */
function stockForPrefab(snapshot: FoodStockSnapshot | undefined, prefab: string, key: keyof FoodStockClasses): number | undefined {
  if (!snapshot?.complete) return undefined;
  return snapshot.byPrefab[prefab]?.[key] ?? 0;
}

/** Reads a food meter counter map keyed by world, duplicant, and food prefab. */
function foodMeterMap(row: FoodMonitorRow, world: number | undefined): { map?: Map<string, { world: number; duplicantId: number; prefab: string; kcal: number }>; coverageComplete: boolean } {
  const data = queryData(row, 'production_meter');
  const query = Array.isArray(row.queries) ? (row.queries as unknown[]).map(object).find((record) => object(record)?.query && object(object(record)?.query)?.group === 'production_meter') : undefined;
  const queryWorld = number(object(object(query)?.query)?.world);
  if (!data || !Array.isArray(data.foodKcal)) return { coverageComplete: false };
  const result = new Map<string, { world: number; duplicantId: number; prefab: string; kcal: number }>();
  let rowsValid = true;
  for (const value of data.foodKcal as unknown[]) {
    const item = object(value);
    if (!item) { rowsValid = false; continue; }
    const itemWorld = number(item.world); const duplicantId = number(item.duplicantId);
    const prefab = typeof item.foodPrefab === 'string' ? item.foodPrefab : undefined;
    const kcal = number(item.actualKcalSinceReset);
    if (itemWorld === undefined || duplicantId === undefined || !prefab || kcal === undefined || (world !== undefined && itemWorld !== world)) { rowsValid = false; continue; }
    const key = `${itemWorld}|${duplicantId}|${prefab}`;
    if (result.has(key)) { rowsValid = false; continue; }
    result.set(key, { world: itemWorld, duplicantId, prefab, kcal });
  }
  return { map: result, coverageComplete: !!data.installed && data.foodCountersComplete === true && queryWorld !== undefined && world !== undefined && queryWorld === world && rowsValid };
}

/** Strictly differences cumulative food counters, skipping new, missing and reset values. */
function ingestionDeltas(rows: FoodMonitorRow[], world: number | undefined, allowCompare = true): { byPrefab: Map<string, { kcal: number; complete: boolean; partial: number; keys: number }>; byPerson: Map<number, { kcal: number; complete: boolean; partial: number; prefabs: string[] }>; complete: boolean; warnings: string[] } {
  const warnings = new Set<string>();
  const snapshots = rows.map((row) => ({ row, ...foodMeterMap(row, world) }));
  const dataRows = snapshots.filter((entry) => !!entry.map) as { row: FoodMonitorRow; map: Map<string, { world: number; duplicantId: number; prefab: string; kcal: number }>; coverageComplete: boolean }[];
  if (dataRows.length !== rows.length) warnings.add('production_meter or foodKcal missing on one or more samples; ingestion deltas are incomplete');
  const generations = rows.map((row) => rowIdentity(row).generation).filter((value): value is string => !!value);
  if (new Set(generations).size > 1 || generations.length !== rows.length) warnings.add('production_meter generation missing or changed; ingestion counters not comparable');
  const coverageComplete = snapshots.length === rows.length && snapshots.every((entry) => entry.coverageComplete) && dataRows.length === rows.length && generations.length === rows.length && new Set(generations).size === 1;
  if (!coverageComplete) warnings.add('foodCountersComplete must be explicitly true for every sample before inferring zero counter baselines');
  const allKeys = new Set(dataRows.flatMap((entry) => [...entry.map.keys()]));
  const deltas: { world: number; duplicantId: number; prefab: string; delta?: number }[] = [];
  for (const key of allKeys) {
    const entries = dataRows.map((entry) => entry.map.get(key));
    const first = entries.find((entry): entry is NonNullable<typeof entry> => !!entry);
    if (!first || (world !== undefined && first.world !== world)) continue;
    const firstIndex = entries.findIndex((entry) => !!entry);
    const values = entries.map((entry, index) => !entry && coverageComplete && index < firstIndex ? 0 : entry?.kcal);
    let delta: number | undefined;
    if (!allowCompare || !coverageComplete || dataRows.length < rows.length || values[0] === undefined || values.at(-1) === undefined || values.some((value, index) => value === undefined || (index > firstIndex && entries[index] === undefined))) {
      warnings.add(`${first.prefab}: food counter missing at endpoint or intermediate sample; delta omitted`);
    } else if (values.some((value, index) => index > 0 && value! < values[index - 1]! - COUNTER_EPSILON)) {
      warnings.add(`${first.prefab}: food counter reset or decreased; delta omitted`);
    } else {
      delta = values.at(-1)! - values[0]!;
    }
    deltas.push({ world: first.world, duplicantId: first.duplicantId, prefab: first.prefab, delta });
  }
  const byPrefab = new Map<string, { kcal: number; complete: boolean; partial: number; keys: number }>();
  const byPerson = new Map<number, { kcal: number; complete: boolean; partial: number; prefabs: string[] }>();
  const prefabNames = new Set(deltas.map((entry) => entry.prefab));
  const people = new Set(deltas.map((entry) => entry.duplicantId));
  for (const prefab of prefabNames) {
    const entries = deltas.filter((entry) => entry.prefab === prefab);
    const known = entries.map((entry) => entry.delta).filter((value): value is number => value !== undefined);
    byPrefab.set(prefab, {
      kcal: known.length === entries.length ? known.reduce((sum, value) => sum + value, 0) : 0,
      complete: known.length === entries.length && coverageComplete && allowCompare,
      partial: known.reduce((sum, value) => sum + value, 0), keys: entries.length,
    });
  }
  for (const person of people) {
    const entries = deltas.filter((entry) => entry.duplicantId === person);
    const known = entries.map((entry) => entry.delta).filter((value): value is number => value !== undefined);
    byPerson.set(person, {
      kcal: known.length === entries.length && dataRows.length === rows.length ? known.reduce((sum, value) => sum + value, 0) : 0,
      complete: known.length === entries.length && coverageComplete && allowCompare,
      partial: known.reduce((sum, value) => sum + value, 0),
      prefabs: [...new Set(entries.filter((entry) => entry.delta === undefined).map((entry) => entry.prefab))],
    });
  }
  return { byPrefab, byPerson, complete: coverageComplete && allowCompare && [...deltas].every((entry) => entry.delta !== undefined), warnings: [...warnings] };
}

/** Reads each duplicant's stored calorie endpoint and reserve difference. */
function bodyCalories(rows: FoodMonitorRow[], world: number | undefined, allowCompare = true): { byPerson: Map<number, { start?: number; end?: number; delta?: number; warnings: string[] }>; peopleStart?: number; peopleEnd?: number; minPeople?: number; maxPeople?: number; warnings: string[] } {
  const crewSnapshots = rows.map((row) => {
    const data = queryData(row, 'duplicants');
    const items = Array.isArray(data?.items) ? (data.items as unknown[]).map(object).filter((item): item is FoodObject => !!item) : undefined;
    const selected = items?.filter((item) => world === undefined || number(item.world) === undefined || number(item.world) === world);
    return { data, items: selected };
  });
  const valid = crewSnapshots.filter((snapshot) => snapshot.items !== undefined);
  const warnings: string[] = [];
  if (valid.length !== rows.length) warnings.push('duplicants query missing on one or more samples');
  const countRows = crewSnapshots.map((snapshot) => snapshot.items?.length).filter((value): value is number => value !== undefined);
  const toCrewMap = (items: FoodObject[] | undefined): Map<number, FoodObject> => new Map(
    (items ?? []).flatMap((item): [number, FoodObject][] => {
      const id = number(item.id);
      return id === undefined ? [] : [[id, item]];
    }),
  );
  const firstMap = toCrewMap(valid[0]?.items);
  const lastMap = toCrewMap(valid.at(-1)?.items);
  const ids = new Set([...firstMap.keys(), ...lastMap.keys()]);
  const byPerson = new Map<number, { start?: number; end?: number; delta?: number; warnings: string[] }>();
  for (const id of ids) {
    const personWarnings: string[] = [];
    const start = number(firstMap.get(id)?.calories);
    const end = number(lastMap.get(id)?.calories);
    const occursEverywhere = crewSnapshots.every((snapshot) => snapshot.items?.some((item) => number(item.id) === id));
    if (!occursEverywhere) personWarnings.push('duplicant missing in one or more crew snapshots');
    if (!allowCompare) personWarnings.push('identity or sample continuity invalid; body calorie difference omitted');
    if (start === undefined || end === undefined) personWarnings.push('body calorie endpoint missing');
    byPerson.set(id, { start, end, delta: start !== undefined && end !== undefined && occursEverywhere && allowCompare ? end - start : undefined, warnings: personWarnings });
  }
  return {
    byPerson,
    peopleStart: valid[0]?.items?.length,
    peopleEnd: valid.at(-1)?.items?.length,
    minPeople: countRows.length ? Math.min(...countRows) : undefined,
    maxPeople: countRows.length ? Math.max(...countRows) : undefined,
    warnings,
  };
}

/** Computes each item's eligible stock so access changes and new observations remain separate. */
function eligibleItems(snapshotItems: Map<string, ReturnType<typeof classifyFood>>): Map<string, { prefab: string; kcal: number; production: boolean; productionStorageKcal: number; reachable: boolean; navigation?: boolean }> {
  return new Map([...snapshotItems].map(([id, item]) => [id, {
    prefab: item.prefab, kcal: item.eligibleStockKcal, production: item.production,
    productionStorageKcal: item.productionStorageKcal, reachable: item.reachable,
    navigation: item.navigation,
  }]));
}

/** Computes per-prefab net replenishment residuals from stock endpoints and proven actual ingestion. */
function prefabBalances(
  samples: FoodMonitorRow[], world: number | undefined,
  snapshotRecords: { row: FoodMonitorRow; snapshot?: FoodStockSnapshot; items: Map<string, ReturnType<typeof classifyFood>> }[],
  ingest: ReturnType<typeof ingestionDeltas>,
): { balances: FoodPrefabBalance[]; minimumReachableKcal?: number; minimumCoverage: number; warnings: string[] } {
  const warnings = new Set<string>();
  const validSnapshots = snapshotRecords.filter((entry): entry is typeof entry & { snapshot: FoodStockSnapshot } => !!entry.snapshot);
  if (validSnapshots.length !== snapshotRecords.length) warnings.add('food_access missing on one or more samples; inventory trend has gaps');
  const first = validSnapshots[0]; const last = validSnapshots.at(-1);
  const prefabs = new Set<string>();
  for (const snapshot of validSnapshots) for (const prefab of Object.keys(snapshot.snapshot.byPrefab)) prefabs.add(prefab);
  for (const prefab of ingest.byPrefab.keys()) prefabs.add(prefab);
  const minimumByPrefab = new Map<string, number>();
  const totalAvailable: number[] = [];
  for (const record of validSnapshots) {
    const snapshot = record.snapshot;
    totalAvailable.push(snapshot.sterileReachableKcal);
    for (const prefab of prefabs) {
      const value = snapshot.byPrefab[prefab]?.sterileReachableKcal ?? (snapshot.complete ? 0 : undefined);
      if (value !== undefined) minimumByPrefab.set(prefab, Math.min(minimumByPrefab.get(prefab) ?? Number.POSITIVE_INFINITY, value));
    }
  }
  const balances: FoodPrefabBalance[] = [];
  const firstItems = first ? eligibleItems(first.items) : new Map();
  const lastItems = last ? eligibleItems(last.items) : new Map();
  for (const prefab of [...prefabs].sort()) {
    const localWarnings: string[] = [];
    const startReachableKcal = stockForPrefab(first?.snapshot, prefab, 'sterileReachableKcal');
    const endReachableKcal = stockForPrefab(last?.snapshot, prefab, 'sterileReachableKcal');
    const startInProcessKcal = stockForPrefab(first?.snapshot, prefab, 'reachableInProcessKcal');
    const endInProcessKcal = stockForPrefab(last?.snapshot, prefab, 'reachableInProcessKcal');
    const startClasses = first?.snapshot.byPrefab[prefab] ?? (first?.snapshot.complete ? emptyClasses() : undefined);
    const endClasses = last?.snapshot.byPrefab[prefab] ?? (last?.snapshot.complete ? emptyClasses() : undefined);
    const consumption = ingest.byPrefab.get(prefab);
    const actualIngestedKcal = consumption?.complete ? consumption.kcal : !consumption && ingest.complete ? 0 : undefined;
    const knownPartialIngestedKcal = consumption?.partial ?? 0;
    const netReplenishmentResidualKcal =
      startReachableKcal !== undefined && endReachableKcal !== undefined &&
      startInProcessKcal !== undefined && endInProcessKcal !== undefined && actualIngestedKcal !== undefined
        ? endReachableKcal + endInProcessKcal - startReachableKcal - startInProcessKcal + actualIngestedKcal : undefined;
    if (!first?.snapshot?.complete || !last?.snapshot?.complete) localWarnings.push('start/end food_access listing is missing or incomplete');
    if (actualIngestedKcal === undefined) localWarnings.push('actual ingestion delta for this prefab is unknown; no counter baseline or continuous counter');
    let existingItemsBecameReachableKcal = 0;
    let newlyObservedNonProcessKcal = 0;
    let newlyObservedProcessKcal = 0;
    if (first?.snapshot.complete && last?.snapshot.complete) {
      for (const [id, ending] of lastItems) {
        if (ending.prefab !== prefab) continue;
        const starting = firstItems.get(id);
        if (!starting && ending.production) newlyObservedProcessKcal += ending.productionStorageKcal;
        else if (!starting && !ending.production && ending.kcal > 0) newlyObservedNonProcessKcal += ending.kcal;
        else if (starting?.navigation === false && ending.navigation === true && ending.kcal > 0)
          existingItemsBecameReachableKcal += ending.kcal;
      }
    } else localWarnings.push('opening-item and newly observed item attribution requires complete endpoint listings');
    balances.push({
      foodPrefab: prefab, startReachableKcal, endReachableKcal, startInProcessKcal, endInProcessKcal, startClasses, endClasses,
      actualIngestedKcal, knownPartialIngestedKcal, netReplenishmentResidualKcal,
      existingItemsBecameReachableKcal, newlyObservedNonProcessKcal, newlyObservedProcessKcal,
      lowestObservedReachableKcal: minimumByPrefab.get(prefab), warnings: localWarnings,
    });
    for (const warning of localWarnings) warnings.add(`${prefab}: ${warning}`);
  }
  return {
    balances,
    minimumReachableKcal: totalAvailable.length ? Math.min(...totalAvailable) : undefined,
    minimumCoverage: validSnapshots.length,
    warnings: [...warnings],
  };
}

/** Audits visible rot configuration and exact native rot fraction changes by object instance. */
function foodRotAnalysis(records: { snapshot?: FoodStockSnapshot; items: Map<string, ReturnType<typeof classifyFood>> }[]): FoodRotReport {
  const completeRecords = records.filter((record) => record.snapshot?.complete);
  const latest = completeRecords.at(-1);
  const warnings: string[] = [];
  if (completeRecords.length !== records.length) warnings.push('food_access listing gaps limit instance-level rot comparisons');
  if (!latest) warnings.push('no complete food_access snapshot; rot risk totals are unknown');
  let nativeNonRottingItems: number | undefined;
  let nativeRottingItems: number | undefined;
  let unknownRotConfigurationItems: number | undefined;
  let staleOrSpoiledRottingKcal: number | undefined;
  if (latest) {
    nativeNonRottingItems = 0; nativeRottingItems = 0; unknownRotConfigurationItems = 0; staleOrSpoiledRottingKcal = 0;
    for (const item of latest.items.values()) {
      if (item.nativeNonRotting === true) nativeNonRottingItems++;
      else if (item.nativeNonRotting === false) {
        nativeRottingItems++;
        if (item.freshness === 'stale' || item.freshness === 'spoiled') staleOrSpoiledRottingKcal += item.caloriesKcal ?? 0;
      } else unknownRotConfigurationItems++;
    }
  }
  let itemsWithObservedRotDecrease = 0;
  let observedRotFractionDecrease = 0;
  let unresolvedVisibleExits = 0;
  const first = records[0]; const last = records.at(-1);
  if (first?.snapshot?.complete && last?.snapshot?.complete) {
    for (const id of first.items.keys()) if (!last.items.has(id)) unresolvedVisibleExits++;
  }
  for (let index = 1; index < records.length; index++) {
    const previous = records[index - 1]; const current = records[index];
    if (!previous.snapshot?.complete || !current.snapshot?.complete) continue;
    for (const [id, after] of current.items) {
      const before = previous.items.get(id);
      if (!before || before.prefab !== after.prefab || before.nativeNonRotting !== false || after.nativeNonRotting !== false) continue;
      if (before.remainingRotFraction === undefined || after.remainingRotFraction === undefined) continue;
      const decrease = before.remainingRotFraction - after.remainingRotFraction;
      if (decrease > 0) {
        itemsWithObservedRotDecrease++;
        observedRotFractionDecrease += decrease;
      }
    }
  }
  return {
    latestComplete: !!latest, nativeNonRottingItems, nativeRottingItems, unknownRotConfigurationItems,
    staleOrSpoiledRottingKcal, itemsWithObservedRotDecrease, observedRotFractionDecrease,
    unresolvedVisibleExits, warnings,
  };
}

/** Diffs native crop output counters without treating new sources or missing rows as zero. */
function cropYieldDeltas(rows: FoodMonitorRow[], world: number | undefined, allowCompare: boolean): { yields: CropYieldReport[]; samples: number; warnings: string[] } {
  type CropCounterRow = {
    world: number; sourceInstanceId: number; sourceKey: string; sourcePrefab: string; sourceX: number; sourceY: number;
    origin: string; originAtSpawn?: string; productPrefab: string; instances: number; units?: number; kcal?: number; kcalKnown: boolean;
    visibleOutputObserved: boolean;
    lastFruitInstanceId?: number; lastGameSeconds?: number;
  };
  const queryRows = rows.map((row) => {
    if (!Array.isArray(row.queries)) return undefined;
    return (row.queries as unknown[]).map(object).find((record) => !!record && object(record.query)?.group === 'crop_meter' && record.error === undefined);
  });
  const data = queryRows.map((record) => object(record?.data));
  const samples = data.filter((entry) => !!entry).length;
  const warnings = new Set<string>();
  if (samples !== rows.length) warnings.add('crop_meter query missing on one or more samples; actual crop output deltas are incomplete');
  const pageComplete = rows.map((row, index) => {
    const record = queryRows[index]; const query = object(record?.query); const payload = data[index];
    const harvests = Array.isArray(payload?.harvests) ? payload.harvests : undefined;
    const total = number(payload?.total); const offset = number(payload?.offset);
    const sampleWorld = number(row.world); const dataWorld = number(payload?.world); const requestedWorld = number(query?.world);
    return record !== undefined && payload?.installed === true && harvests !== undefined && total !== undefined &&
      offset === 0 && harvests.length >= total && sampleWorld !== undefined && dataWorld === sampleWorld &&
      (requestedWorld === undefined || requestedWorld === dataWorld);
  });
  const pagesComplete = pageComplete.length === rows.length && pageComplete.every(Boolean);
  if (!pagesComplete) warnings.add('crop_meter must be installed with offset 0, a complete total listing, and matching sample/query worlds; affected deltas are unknown');
  const generations = data.map((entry) => typeof entry?.generation === 'string' ? entry.generation : undefined);
  const generationValid = pagesComplete && generations.length === rows.length && generations.every((value) => !!value) && new Set(generations).size === 1;
  if (!generationValid) warnings.add('crop_meter generation missing or changed; actual crop output deltas are unknown');
  if (!allowCompare) warnings.add('save/session/world/time continuity invalid; crop counter differences omitted');

  const maps: Map<string, CropCounterRow>[] = data.map((entry) => {
    const map = new Map<string, CropCounterRow>();
    if (!Array.isArray(entry?.harvests)) return map;
    for (const raw of entry.harvests as unknown[]) {
      const item = object(raw);
      if (!item) continue;
      const itemWorld = number(item.world); const sourceInstanceId = number(item.sourceInstanceId);
      const sourceKey = typeof item.sourceKey === 'string' ? item.sourceKey : undefined;
      const sourcePrefab = typeof item.sourcePrefab === 'string' ? item.sourcePrefab : undefined;
      const productPrefab = typeof item.productPrefab === 'string' ? item.productPrefab : undefined;
      const instances = number(item.actualFruitInstancesSinceReset);
      if (itemWorld === undefined || (world !== undefined && itemWorld !== world) || sourceInstanceId === undefined || !sourceKey || !sourcePrefab || !productPrefab || instances === undefined) continue;
      const sourceX = number(item.sourceX); const sourceY = number(item.sourceY);
      if (sourceX === undefined || sourceY === undefined) continue;
      const units = item.unitsKnown === true ? number(item.actualUnitsSinceReset) : undefined;
      const kcal = item.kcalKnown === true ? number(item.actualKcalSinceReset) : undefined;
      const key = `${itemWorld}|${sourceKey}|${productPrefab}`;
      map.set(key, {
        world: itemWorld, sourceInstanceId, sourceKey, sourcePrefab, sourceX, sourceY,
        origin: typeof item.origin === 'string' ? item.origin : 'unknown',
        originAtSpawn: typeof item.originAtSpawn === 'string' ? item.originAtSpawn : undefined,
        productPrefab, instances,
        units, kcal, kcalKnown: item.kcalKnown === true,
        visibleOutputObserved: item.visibleOutputObserved === true || instances > 0,
        lastFruitInstanceId: number(item.lastFruitInstanceId), lastGameSeconds: number(item.lastGameSeconds),
      });
    }
    return map;
  });
  const keys = new Set(maps.flatMap((map) => [...map.keys()]));
  const yields: CropYieldReport[] = [];
  for (const key of keys) {
    const values = maps.map((map) => map.get(key));
    const firstKnownIndex = values.findIndex((value) => !!value);
    const lastKnownIndex = values.findLastIndex((value) => !!value);
    const exemplar = values[lastKnownIndex] ?? values[firstKnownIndex] ?? values.find((value): value is CropCounterRow => !!value);
    if (!exemplar) continue;
    const localWarnings: string[] = [];
    let actualFruitInstances: number | undefined;
    let actualUnits: number | undefined;
    let actualKcal: number | undefined;
    const firstOutputIndex = values.findIndex((value) => !!value && value.visibleOutputObserved);
    const missingAfterOutput = firstOutputIndex >= 0 && values.some((value, index) => index > firstOutputIndex && !value);
    const completeRows = pagesComplete && generationValid && values.length === rows.length && !missingAfterOutput;
    const counters = values.map((value, index) => value ?? (completeRows ? {
      ...exemplar, instances: 0, units: 0, kcal: 0, kcalKnown: true, visibleOutputObserved: false,
      firstFruitInstanceId: undefined, lastFruitInstanceId: undefined, lastGameSeconds: undefined,
    } : undefined)).filter((value): value is CropCounterRow => !!value);
    const normalizedComplete = completeRows && counters.length === rows.length;
    const monotonic = completeRows && counters.every((value, index) => {
      if (index === 0) return true;
      const previous = counters[index - 1];
      return !!previous && value.instances >= previous.instances &&
        (value.units === undefined || previous.units === undefined || value.units >= previous.units) &&
        (value.kcal === undefined || previous.kcal === undefined || value.kcal >= previous.kcal);
    });
    if (!completeRows || !normalizedComplete) localWarnings.push('source/product row absent after an observed fruit output or snapshot is incomplete; counter baseline is unknown');
    else if (!monotonic) localWarnings.push('native crop counter decreased; reset or source reuse suspected');
    else if (!generationValid || !allowCompare || !pagesComplete) localWarnings.push('counter identity, complete listing, or sample continuity is not proven');
    else {
      const first = counters[0]; const last = counters.at(-1)!;
      actualFruitInstances = last.instances - first.instances;
      if (counters.every((value) => value.units !== undefined)) actualUnits = last.units! - first.units!;
      else localWarnings.push('actual output units are incomplete or unavailable');
      if (counters.every((value) => value.kcalKnown && value.kcal !== undefined)) actualKcal = last.kcal! - first.kcal!;
      else localWarnings.push('native Edible calories are missing for one or more output instances');
    }
    yields.push({
      world: exemplar.world, sourceInstanceId: exemplar.sourceInstanceId, sourceKey: exemplar.sourceKey,
      sourcePrefab: exemplar.sourcePrefab, sourceX: exemplar.sourceX, sourceY: exemplar.sourceY,
      origin: values.at(-1)?.origin ?? exemplar.origin, originAtSpawn: values.at(-1)?.originAtSpawn ?? exemplar.originAtSpawn, productPrefab: exemplar.productPrefab,
      actualFruitInstances, actualUnits, actualKcal,
      lastFruitInstanceId: values.at(-1)?.lastFruitInstanceId, lastGameSeconds: values.at(-1)?.lastGameSeconds,
      warnings: localWarnings,
    });
    for (const warning of localWarnings) warnings.add(`${exemplar.sourcePrefab}#${exemplar.sourceInstanceId}/${exemplar.productPrefab}: ${warning}`);
  }
  return { yields: yields.sort((left, right) => left.sourceInstanceId - right.sourceInstanceId || left.productPrefab.localeCompare(right.productPrefab)), samples, warnings: [...warnings] };
}

/** Analyzes one window/cycle subset, without using the general food group as fallback. */
function analyzeTrend(label: string, samples: FoodMonitorRow[], sourceWindows: string[], identity: FoodIdentity, maxGapSeconds: number): FoodTrendReport {
  const warnings = new Set<string>();
  if (samples.length < 2) warnings.add('fewer than two samples; endpoint trends are incomplete');
  const times = samples.map((row) => number(row.gameTimeSeconds));
  if (times.some((time) => time === undefined)) warnings.add('game time missing from one or more samples');
  let sampledGameSeconds = 0;
  let sampleContinuityValid = times.length >= 2 && times.every((time) => time !== undefined);
  for (let index = 1; index < times.length; index++) {
    const previous = times[index - 1]; const current = times[index];
    if (previous === undefined || current === undefined) continue;
    const gap = current - previous;
    if (gap < 0) { warnings.add('game clock moved backwards; trend rejected'); sampleContinuityValid = false; }
    else if (gap > maxGapSeconds) { warnings.add(`sample interval ${gap.toFixed(2)}s exceeds ${maxGapSeconds}s; gap not credited`); sampleContinuityValid = false; }
    else sampledGameSeconds += gap;
  }
  const stableIdentity = !!identity.saveId && !!identity.session && identity.world !== undefined && !!identity.generation &&
    samples.every((row) => identityKey(rowIdentity(row)) === identityKey(identity));
  if (!stableIdentity) warnings.add('save, session, world or meter generation changed; cross-identity differences omitted');
  const allowCompare = sampleContinuityValid && stableIdentity;
  const snapshotRecords = samples.map((row) => {
    const { snapshot, items, warnings: snapshotWarnings } = foodSnapshot(row, identity.world);
    for (const warning of snapshotWarnings) warnings.add(warning);
    return { row, snapshot, items };
  });
  const foodRot = foodRotAnalysis(snapshotRecords);
  for (const warning of foodRot.warnings) warnings.add(warning);
  const accessSamples = snapshotRecords.filter((entry) => !!entry.snapshot);
  if (!accessSamples.length) warnings.add('no food_access samples; visible food quantities remain unknown');
  if (accessSamples.length !== samples.length) warnings.add('food_access sample gap; minimum is only over observed snapshots');
  const meterSamples = samples.filter((row) => !!queryData(row, 'production_meter'));
  if (meterSamples.length !== samples.length) warnings.add('production_meter sample gap; counter differences may be unavailable');
  const ingest = ingestionDeltas(samples, identity.world, allowCompare);
  for (const warning of ingest.warnings) warnings.add(warning);
  const inventory = prefabBalances(samples, identity.world, snapshotRecords, ingest);
  for (const warning of inventory.warnings) warnings.add(warning);
  const body = bodyCalories(samples, identity.world, allowCompare);
  for (const warning of body.warnings) warnings.add(warning);
  const crop = cropYieldDeltas(samples, identity.world, allowCompare);
  for (const warning of crop.warnings) warnings.add(warning);
  const meterPeople = ingest.byPerson;
  const dupeIds = new Set([...body.byPerson.keys(), ...meterPeople.keys()]);
  const duplicants: DuplicantFoodReport[] = [...dupeIds].sort((a, b) => a - b).map((duplicantId) => {
    const bodyValue = body.byPerson.get(duplicantId);
    const intake = meterPeople.get(duplicantId);
    const unknownFoodPrefabs = intake && !intake.complete ? [...intake.prefabs] : [];
    const personWarnings = [...(bodyValue?.warnings ?? [])];
    if (!intake || !intake.complete) personWarnings.push('actual food intake is incomplete or lacks a proven baseline');
    return {
      duplicantId, startBodyCalories: bodyValue?.start, endBodyCalories: bodyValue?.end,
      bodyCaloriesDelta: bodyValue?.delta, actualIngestedKcal: intake?.complete ? intake.kcal : !intake && ingest.complete ? 0 : undefined,
      knownPartialIngestedKcal: intake?.partial ?? 0, unknownFoodPrefabs, warnings: personWarnings,
    };
  });
  const peopleRows = samples.map((row) => queryData(row, 'duplicants')).filter((data): data is FoodObject => !!data);
  const peopleCounts = peopleRows.map((data) => number(data.count)).filter((value): value is number => value !== undefined);
  const allWarnings = [...warnings];
  return {
    label, sourceWindows, startGameSeconds: times.find((time): time is number => time !== undefined),
    endGameSeconds: [...times].reverse().find((time): time is number => time !== undefined),
    sampledGameSeconds, sampleCount: samples.length,
    peopleStart: body.peopleStart, peopleEnd: body.peopleEnd,
    minPeople: peopleCounts.length ? Math.min(...peopleCounts) : body.minPeople,
    maxPeople: peopleCounts.length ? Math.max(...peopleCounts) : body.maxPeople,
    minimumReachableKcal: inventory.minimumReachableKcal, minimumReachableCoverage: inventory.minimumCoverage,
    prefabs: inventory.balances, duplicants, cropYields: crop.yields, cropMeterSamples: crop.samples, foodRot, warnings: allWarnings,
  };
}

/** Identifies terminal control status without treating incident recovery as a formal success. */
function endOutcome(rows: FoodMonitorRow[]): { outcome: FoodWindowReport['outcome']; pass: boolean; reason?: string; paused?: boolean; speedRestored?: boolean } {
  const end = [...rows].reverse().find((row) => row.kind === 'end');
  if (!end) return { outcome: 'incomplete', pass: false };
  const reason = typeof end.reason === 'string' ? end.reason : undefined;
  const paused = typeof end.paused === 'boolean' ? end.paused : undefined;
  const speedRestored = typeof end.restoredSpeed === 'boolean' ? end.restoredSpeed : undefined;
  if (end.ok === false) return { outcome: 'failed', pass: false, reason, paused, speedRestored };
  if (end.ok === true && paused === true && speedRestored === true && reason === NORMAL_TIME_LIMIT_REASON)
    return { outcome: 'formal-candidate', pass: true, reason, paused, speedRestored };
  return { outcome: 'rescue-or-exception', pass: false, reason, paused, speedRestored };
}

/** Returns a report for a single input file, with its own counter baseline. */
function analyzeWindow(input: FoodWindowInput, maxGapSeconds: number): FoodWindowReport {
  const samples = sampleRows(input.rows);
  const identityCheck = validateIdentity(samples);
  const identity = identityCheck.identity;
  const trend = analyzeTrend(input.name, samples, [input.name], identity, maxGapSeconds);
  const outcome = endOutcome(input.rows);
  const warnings = new Set([...identityCheck.warnings, ...trend.warnings]);
  if (!identityCheck.valid) warnings.add('window identity is not stable; dynamic stock/ingestion differences are not a formal comparison');
  if (outcome.outcome !== 'formal-candidate') warnings.add(`window not a formal pass: ${outcome.outcome}${outcome.reason ? ` (${outcome.reason})` : ''}`);
  const accessSamples = samples.filter((row) => !!queryData(row, 'food_access')).length;
  const meterSamples = samples.filter((row) => !!queryData(row, 'production_meter')).length;
  const dataContinuityValid = !trend.warnings.some((warning) => warning.includes('game clock moved backwards') || warning.includes('exceeds'));
  const formalPass = outcome.pass && identityCheck.valid && dataContinuityValid;
  return {
    ...trend, identity, identityValid: identityCheck.valid,
    outcome: identityCheck.valid ? outcome.outcome : 'incomplete', formalPass,
    endReason: outcome.reason, endPaused: outcome.paused, endSpeedRestored: outcome.speedRestored,
    foodAccessSamples: accessSamples, productionMeterSamples: meterSamples,
    warnings: [...warnings],
  };
}

/** Converts one input row into a globally unique timeline sample. */
function timelineSamples(windows: FoodWindowInput[]): { row: FoodMonitorRow; name: string; identity: FoodIdentity; time: number }[] {
  const deduplicated = new Map<string, { row: FoodMonitorRow; name: string; identity: FoodIdentity; time: number; richness: number }>();
  for (const window of windows) for (const row of sampleRows(window.rows)) {
    const time = number(row.gameTimeSeconds);
    if (time === undefined) continue;
    const identity = rowIdentity(row);
    const key = `${identityKey(identity)}|${time}`;
    const richness = Array.isArray(row.queries) ? row.queries.length : 0;
    const previous = deduplicated.get(key);
    if (!previous || richness > previous.richness)
      deduplicated.set(key, { row, name: window.name, identity, time, richness });
  }
  return [...deduplicated.values()].sort((left, right) => left.time - right.time || left.name.localeCompare(right.name));
}

/** Sums simulation intervals once, merging overlapping monitor windows and excluding long gaps. */
function accumulatedSeconds(windows: FoodWindowInput[], maxGapSeconds: number): number {
  const intervals = windows.flatMap((window) => {
    const samples = sampleRows(window.rows);
    const start = samples.map((row) => number(row.gameTimeSeconds)).find((value): value is number => value !== undefined);
    const sampleEnd = [...samples].reverse().map((row) => number(row.gameTimeSeconds)).find((value): value is number => value !== undefined);
    const endRow = [...window.rows].reverse().find((row) => row.kind === 'end');
    const terminalTime = number(endRow?.gameTimeSeconds);
    const end = terminalTime !== undefined && sampleEnd !== undefined && terminalTime >= sampleEnd && terminalTime - sampleEnd <= maxGapSeconds
      ? terminalTime : sampleEnd;
    const identity = validateIdentity(samples);
    const times = samples.map((row) => number(row.gameTimeSeconds)).filter((value): value is number => value !== undefined);
    const monotonic = times.every((time, index) => index === 0 || time >= times[index - 1]);
    return start !== undefined && end !== undefined && end >= start && identity.valid && monotonic
      ? [{ start, end, identity: identityKey(identity.identity), valid: true }] : [];
  }).sort((a, b) => a.start - b.start);
  let total = 0;
  let current: { start: number; end: number; identity: string; valid: boolean } | undefined;
  for (const interval of intervals) {
    if (!current) { current = { ...interval }; continue; }
    const gap = interval.start - current.end;
    if (interval.identity === current.identity && interval.valid && current.valid && gap <= maxGapSeconds) {
      current.end = Math.max(current.end, interval.end);
    } else {
      total += current.end - current.start;
      current = { ...interval };
    }
  }
  if (current) total += current.end - current.start;
  return total;
}

/** Audits gaps, overlaps and identity changes at adjacent supplied window boundaries. */
function windowContinuityWarnings(windows: FoodWindowInput[], maxGapSeconds: number): string[] {
  const warnings: string[] = [];
  for (const window of windows) {
    const samples = sampleRows(window.rows);
    const sampleEnd = [...samples].reverse().map((row) => number(row.gameTimeSeconds)).find((value): value is number => value !== undefined);
    const terminal = [...window.rows].reverse().find((row) => row.kind === 'end');
    const terminalTime = number(terminal?.gameTimeSeconds);
    if (sampleEnd !== undefined && terminalTime !== undefined && terminalTime - sampleEnd > maxGapSeconds)
      warnings.push(`${window.name}: end event is ${ (terminalTime - sampleEnd).toFixed(2)}s after the last sample; unobserved tail excluded from accumulated time`);
    else if (sampleEnd !== undefined && terminalTime !== undefined && terminalTime < sampleEnd)
      warnings.push(`${window.name}: end event clock precedes last sample; terminal time is inconsistent`);
  }
  for (let index = 1; index < windows.length; index++) {
    const previous = windows[index - 1]; const current = windows[index];
    const previousSamples = sampleRows(previous.rows); const currentSamples = sampleRows(current.rows);
    const previousIdentity = validateIdentity(previousSamples); const currentIdentity = validateIdentity(currentSamples);
    if (!previousIdentity.valid || !currentIdentity.valid || identityKey(previousIdentity.identity) !== identityKey(currentIdentity.identity)) {
      warnings.push(`${previous.name} → ${current.name}: save/session/world/generation changed or unproven; windows are not combined`);
      continue;
    }
    const previousEndRow = [...previous.rows].reverse().find((row) => row.kind === 'end');
    const previousEnd = number(previousEndRow?.gameTimeSeconds) ?? [...previousSamples].reverse().map((row) => number(row.gameTimeSeconds)).find((value): value is number => value !== undefined);
    const currentStart = currentSamples.map((row) => number(row.gameTimeSeconds)).find((value): value is number => value !== undefined);
    if (previousEnd === undefined || currentStart === undefined) {
      warnings.push(`${previous.name} → ${current.name}: boundary game time unknown`);
      continue;
    }
    const gap = currentStart - previousEnd;
    if (gap > maxGapSeconds) warnings.push(`${previous.name} → ${current.name}: unobserved gap ${gap.toFixed(2)}s exceeds ${maxGapSeconds}s`);
    else if (gap < 0) warnings.push(`${previous.name} → ${current.name}: windows overlap by ${Math.abs(gap).toFixed(2)}s; accumulated time is unioned`);
  }
  return warnings;
}

/** Builds per-cycle trends without crossing identity boundaries or long gaps. */
function cycleTrends(windows: FoodWindowInput[], maxGapSeconds: number): FoodTrendReport[] {
  const timeline = timelineSamples(windows);
  const episodes: { key: string; samples: typeof timeline }[] = [];
  let current: { key: string; samples: typeof timeline } | undefined;
  let previous: typeof timeline[number] | undefined;
  for (const sample of timeline) {
    const cycle = number(queryData(sample.row, 'status')?.cycle);
    if (cycle === undefined) continue;
    const key = `${identityKey(sample.identity)}|${cycle}`;
    const gap = previous ? sample.time - previous.time : 0;
    if (!current || current.key !== key || gap < 0 || gap > maxGapSeconds) {
      current = { key, samples: [] };
      episodes.push(current);
    }
    current.samples.push(sample);
    previous = sample;
  }
  return episodes.map((episode) => {
    const cycle = episode.key.split('|').at(-1) ?? 'unknown';
    const sourceWindows = [...new Set(episode.samples.map((sample) => sample.name))];
    return analyzeTrend(`周期 ${cycle}`, episode.samples.map((sample) => sample.row), sourceWindows, episode.samples[0]?.identity ?? {}, maxGapSeconds);
  });
}

/** Builds identity-, crop-generation- and gap-bounded timelines across supplied JSONL windows. */
function continuousFoodRuns(windows: FoodWindowInput[], windowReports: FoodWindowReport[], maxGapSeconds: number): FoodContinuityRun[] {
  const timeline = timelineSamples(windows);
  const episodes: { key: string; samples: typeof timeline }[] = [];
  let current: { key: string; samples: typeof timeline } | undefined;
  let previous: typeof timeline[number] | undefined;
  for (const sample of timeline) {
    const cropGeneration = queryData(sample.row, 'crop_meter')?.generation;
    const key = `${identityKey(sample.identity)}|crop:${typeof cropGeneration === 'string' ? cropGeneration : '?'}`;
    const gap = previous ? sample.time - previous.time : 0;
    if (!current || current.key !== key || gap < 0 || gap > maxGapSeconds) {
      current = { key, samples: [] };
      episodes.push(current);
    }
    current.samples.push(sample);
    previous = sample;
  }
  const reportsByName = new Map(windowReports.map((report) => [report.label, report]));
  return episodes.filter((episode) => episode.samples.length >= 2).map((episode) => {
    const sourceWindows = [...new Set(episode.samples.map((sample) => sample.name))];
    const trend = analyzeTrend(`连续窗口 ${sourceWindows.join('、')}`, episode.samples.map((sample) => sample.row), sourceWindows, episode.samples[0].identity, maxGapSeconds);
    const sourceReports = sourceWindows.map((name) => reportsByName.get(name)).filter((report): report is FoodWindowReport => !!report);
    const windowsAllFormal = sourceReports.length === sourceWindows.length && sourceReports.every((report) => report.formalPass);
    const harvestWarnings = trend.warnings.filter((warning) => warning.includes('crop_meter') || warning.includes('source/') || warning.includes('native crop counter') || warning.includes('crop output'));
    const harvestOutputComplete = trend.cropMeterSamples === trend.sampleCount && harvestWarnings.length === 0 &&
      trend.cropYields.every((item) => item.actualFruitInstances !== undefined && item.actualUnits !== undefined && item.actualKcal !== undefined);
    const actualHarvestFruitInstances = harvestOutputComplete ? trend.cropYields.reduce((sum, item) => sum + (item.actualFruitInstances ?? 0), 0) : undefined;
    const actualHarvestUnits = harvestOutputComplete ? trend.cropYields.reduce((sum, item) => sum + (item.actualUnits ?? 0), 0) : undefined;
    const actualHarvestKcal = harvestOutputComplete ? trend.cropYields.reduce((sum, item) => sum + (item.actualKcal ?? 0), 0) : undefined;
    const harvestStructuralWarnings = trend.warnings.filter((warning) =>
      (warning.includes('crop_meter') || warning.includes('source/') || warning.includes('native crop counter') || warning.includes('crop output')) &&
      !warning.includes('native Edible calories are missing'));
    const reliableCropRows = trend.cropMeterSamples === trend.sampleCount && harvestStructuralWarnings.length === 0 &&
      trend.cropYields.every((item) => item.actualFruitInstances !== undefined && item.actualUnits !== undefined &&
        item.warnings.every((warning) => warning === 'native Edible calories are missing for one or more output instances'));
    const cultivatedKnownRows = trend.cropYields.filter((item) => item.origin === 'cultivated' && item.actualKcal !== undefined && item.actualFruitInstances !== undefined && item.actualUnits !== undefined && item.warnings.length === 0);
    const cultivatedKnownHarvestKcalLowerBound = reliableCropRows ? cultivatedKnownRows.reduce((sum, item) => sum + item.actualKcal!, 0) : undefined;
    const cultivatedKnownHarvestFruitInstances = reliableCropRows ? cultivatedKnownRows.reduce((sum, item) => sum + item.actualFruitInstances!, 0) : undefined;
    const excludedWildHarvestKcal = reliableCropRows ? trend.cropYields.filter((item) => item.origin === 'wild' && item.actualKcal !== undefined && item.warnings.length === 0).reduce((sum, item) => sum + item.actualKcal!, 0) : undefined;
    const excludedWildHarvestFruitInstances = reliableCropRows ? trend.cropYields.filter((item) => item.origin === 'wild' && item.actualFruitInstances !== undefined && item.warnings.every((warning) => warning === 'native Edible calories are missing for one or more output instances')).reduce((sum, item) => sum + item.actualFruitInstances!, 0) : undefined;
    const excludedUnclassifiedHarvestKcal = reliableCropRows ? trend.cropYields.filter((item) => item.origin !== 'wild' && item.origin !== 'cultivated' && item.actualKcal !== undefined && item.warnings.length === 0).reduce((sum, item) => sum + item.actualKcal!, 0) : undefined;
    const excludedUnclassifiedHarvestFruitInstances = reliableCropRows ? trend.cropYields.filter((item) => item.origin !== 'wild' && item.origin !== 'cultivated' && item.actualFruitInstances !== undefined && item.warnings.every((warning) => warning === 'native Edible calories are missing for one or more output instances')).reduce((sum, item) => sum + item.actualFruitInstances!, 0) : undefined;
    const excludedUnknownKcalHarvestFruitInstances = reliableCropRows ? trend.cropYields.filter((item) => item.actualKcal === undefined && item.actualFruitInstances !== undefined).reduce((sum, item) => sum + item.actualFruitInstances!, 0) : undefined;
    const observedCycles = trend.sampledGameSeconds / 600;
    const harvestKcalPerObservedCycle = actualHarvestKcal !== undefined && observedCycles > 0 ? actualHarvestKcal / observedCycles : undefined;
    const consumption = ingestionDeltas(episode.samples.map((sample) => sample.row), episode.samples[0].identity.world, trend.sampledGameSeconds > 0);
    const consumptionComplete = consumption.complete;
    const actualIngestedKcal = consumptionComplete ? [...consumption.byPrefab.values()].reduce((sum, entry) => sum + entry.kcal, 0) : undefined;
    const actualIngestedKcalPerObservedCycle = actualIngestedKcal !== undefined && observedCycles > 0 ? actualIngestedKcal / observedCycles : undefined;
    const warnings = new Set<string>([...trend.warnings, ...harvestWarnings, ...consumption.warnings]);
    if (!windowsAllFormal) warnings.add('continuity run includes rescue, failed, incomplete or otherwise non-formal source windows');
    if (trend.sampledGameSeconds < 600) warnings.add(`observed continuous duration ${trend.sampledGameSeconds.toFixed(1)}s is below the 600s public-check minimum`);
    if (actualIngestedKcal === undefined) warnings.add('actual food consumption has no complete continuous counter baseline; stock loss is not substituted');
    let publicFoodCheck = '未验证：阶段公共检查要求连续观测满 600 游戏秒、无失败窗口，并证明食物补给/实耗或有足够可用储备。';
    if (!windowsAllFormal) publicFoodCheck = '阻断：连续窗口含失败、救援或不正式窗口；不可作为通过证据。';
    else if (trend.sampledGameSeconds < 600) publicFoodCheck = '证据不足：连续观测不足 600 游戏秒。';
    else if (!harvestOutputComplete) publicFoodCheck = '证据不足：实际作物输出计量不完整。';
    else if (actualIngestedKcal === undefined) publicFoodCheck = '证据不足：实耗计量基线不连续；库存变化不能代替实耗。';
    return {
      sourceWindows, startGameSeconds: trend.startGameSeconds, endGameSeconds: trend.endGameSeconds,
      sampledGameSeconds: trend.sampledGameSeconds, observedCycles,
      minimumReachableKcal: trend.minimumReachableKcal,
      actualHarvestFruitInstances, actualHarvestUnits, actualHarvestKcal, harvestOutputComplete,
      cultivatedKnownHarvestKcalLowerBound, cultivatedKnownHarvestFruitInstances,
      excludedWildHarvestKcal, excludedWildHarvestFruitInstances,
      excludedUnclassifiedHarvestKcal, excludedUnclassifiedHarvestFruitInstances, excludedUnknownKcalHarvestFruitInstances,
      harvestKcalPerObservedCycle, actualIngestedKcal, actualIngestedKcalPerObservedCycle,
      windowsAllFormal, publicFoodCheck, warnings: [...warnings],
    };
  });
}

/** Formats optional numeric report fields without converting unknown to zero. */
function fmt(value: number | undefined): string {
  return value === undefined ? '未知' : value.toFixed(1);
}

/** Makes a Markdown cell safe without copying dialogue or private query text. */
function cell(value: unknown): string {
  return String(value ?? '未知').replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Renders a Chinese audit report, leaving each prefab as its own accounting line. */
function render(result: Omit<FoodAnalysisResult, 'markdown'>): string {
  const lines = [
    '# 缺氧长线食物可达性与消耗审计', '',
    `正式通过窗口：${result.windows.filter((window) => window.formalPass).length}/${result.windows.length}；全部输入均正式通过：${result.formalPass ? '是' : '否'}。`,
    `去重后的累计模拟时长：${fmt(result.accumulatedGameSeconds)} 游戏秒。`,
    '累计时长和周期趋势仅作观测统计，可能包含失败或救援窗口；是否正式通过只看单窗口结果。',
    '只使用 food_access、production_meter.foodKcal 与 duplicants；不使用 food 或其他可见库存查询作为兜底。库存变化与摄入按 foodPrefab 分开，残差不是收成或生产产量。', '',
    '## 监测窗口', '',
    '| 窗口 | 结果 | 游戏秒 | 样本数 | food_access | production_meter | crop_meter | 人数起→止 | 最低可取库存 kcal（观察值） | 结束原因 |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
  ];
  for (const window of result.windows) {
    lines.push(`| ${cell(window.label)} | ${window.formalPass ? '正式通过候选' : window.outcome} | ${fmt(window.startGameSeconds)}→${fmt(window.endGameSeconds)} / ${fmt(window.sampledGameSeconds)} | ${window.sampleCount} | ${window.foodAccessSamples} | ${window.productionMeterSamples} | ${window.cropMeterSamples} | ${fmt(window.peopleStart)}→${fmt(window.peopleEnd)} | ${fmt(window.minimumReachableKcal)}（${window.minimumReachableCoverage} 次） | ${cell(window.endReason)} |`);
  }
  lines.push('', '## 窗口逐 prefab 库存与净补给残差', '',
    '净补给残差 = 期末“无菌可取现货 + 可达在制品” − 期初同类库存 + 实际摄入差。新增可见旧物与新出现物是该库存变化的解释项，不要再次加到残差上。不同 prefab 不跨类求和，避免把原料转成餐食重复计供给。', '',
    '| 窗口 | foodPrefab | 无菌可取 kcal 起→止 | 不可达 kcal 起→止 | 生产仓 kcal 起→止 | 随身 kcal 起→止 | 预留 kcal 起→止 | 其他风险 kcal 起→止 | 可达在制品 kcal 起→止 | 实际摄入差 kcal | 净补给残差 kcal | 旧物新可达 kcal | 新观察非生产仓 kcal | 新观察生产仓 kcal | 最低现货 kcal |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const window of result.windows) for (const prefab of window.prefabs) {
    const s = prefab.startClasses; const e = prefab.endClasses;
    lines.push(`| ${cell(window.label)} | ${cell(prefab.foodPrefab)} | ${fmt(s?.sterileReachableKcal)}→${fmt(e?.sterileReachableKcal)} | ${fmt(s?.inaccessibleKcal)}→${fmt(e?.inaccessibleKcal)} | ${fmt(s?.productionStorageKcal)}→${fmt(e?.productionStorageKcal)} | ${fmt(s?.carriedKcal)}→${fmt(e?.carriedKcal)} | ${fmt(s?.reservedKcal)}→${fmt(e?.reservedKcal)} | ${fmt(s?.otherRiskKcal)}→${fmt(e?.otherRiskKcal)} | ${fmt(prefab.startInProcessKcal)}→${fmt(prefab.endInProcessKcal)} | ${fmt(prefab.actualIngestedKcal)}（已知局部 ${fmt(prefab.knownPartialIngestedKcal)}） | ${fmt(prefab.netReplenishmentResidualKcal)} | ${fmt(prefab.existingItemsBecameReachableKcal)} | ${fmt(prefab.newlyObservedNonProcessKcal)} | ${fmt(prefab.newlyObservedProcessKcal)} | ${fmt(prefab.lowestObservedReachableKcal)} |`);
  }
  lines.push('', '## 原生实际作物产出', '',
    '计数来自每次原生 Crop.SpawnAndGetSomeFruit 成功返回的果实实例，按作物来源和成品 prefab 分开；只计来源格同世界且当时已可见的实例。数量与 kcal 来自实际 PrimaryElement.Units 和 Edible.Calories；不是额定产量、成熟估算或之后的复制人摄取。最终野生/栽培来源在果物输出时用 Growing.IsWildPlanted() 刷新；OnSpawn 来源只作暂定，因为 Replanted 可能尚未初始化。新增、隐藏或基线缺失的来源不给窗口差值。', '',
    '| 窗口 | 来源类型 | OnSpawn 暂定 | 来源实例/坐标 | 来源作物 | 成品 prefab | 果物实例数 | 实际 units | 实际 kcal | 最后果物实例/游戏秒 | 缺口 |',
    '|---|---|---|---|---|---|---:|---:|---:|---|---|');
  for (const window of result.windows) for (const crop of window.cropYields) {
    lines.push(`| ${cell(window.label)} | ${cell(crop.origin)} | ${cell(crop.originAtSpawn)} | ${crop.sourceInstanceId} @ ${crop.sourceX},${crop.sourceY} | ${cell(crop.sourcePrefab)} | ${cell(crop.productPrefab)} | ${fmt(crop.actualFruitInstances)} | ${fmt(crop.actualUnits)} | ${fmt(crop.actualKcal)} | ${fmt(crop.lastFruitInstanceId)} / ${fmt(crop.lastGameSeconds)} | ${cell(crop.warnings.join('; '))} |`);
  }
  lines.push('', '## 连续窗口合并与日均供给证据', '',
    '以下汇总对相邻 JSONL 的重复时间样本去重后，只差分一次累计端点；不要再把此段合计与窗口明细相加。周期等效量 = 本段实测作物 kcal ÷ (连续观察游戏秒 ÷ 600)。不足完整周期、含失败窗口或实耗缺基线时，只作观测等效值，不称为可持续日均。', '',
    '| 连续窗口 | 游戏秒 | 观察周期 | 实际果物数 | 实际 units | 实际收成 kcal | kcal/600s 观察等效 | 实际摄入 kcal | 摄入 kcal/600s | 最低可取 kcal | 阶段公共食物检查 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|');
  for (const run of result.continuousRuns) {
    lines.push(`| ${cell(run.sourceWindows.join(', '))} | ${fmt(run.sampledGameSeconds)} | ${fmt(run.observedCycles)} | ${fmt(run.actualHarvestFruitInstances)} | ${fmt(run.actualHarvestUnits)} | ${fmt(run.actualHarvestKcal)} | ${fmt(run.harvestKcalPerObservedCycle)} | ${fmt(run.actualIngestedKcal)} | ${fmt(run.actualIngestedKcalPerObservedCycle)} | ${fmt(run.minimumReachableKcal)} | ${cell(run.publicFoodCheck)} |`);
    for (const warning of run.warnings) lines.push(`| ${cell(run.sourceWindows.join(', '))} |  |  |  |  |  |  |  |  |  | ${cell(warning)} |`);
  }
  lines.push('', '### 栽培且原生热量可知的实际收成下限', '',
    '此下限只加总来源确认为 cultivated 且实际果实计数、units 与原生 kcal 差均有效的行。wild、来源未分类和热量未知都不按 0 填入收成；它们只在排除风险列展示。它是已核实栽培来源的可见输出下限，不代表全图总产量。', '',
    '| 连续窗口 | 栽培已知热量 kcal 下限 | 纳入果实数 | 排除野生果实数 | 野生中已知 kcal | 排除来源未分类果实数 | 未分类中已知 kcal | 热量未知果实总数 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const run of result.continuousRuns) {
    lines.push(`| ${cell(run.sourceWindows.join(', '))} | ${fmt(run.cultivatedKnownHarvestKcalLowerBound)} | ${fmt(run.cultivatedKnownHarvestFruitInstances)} | ${fmt(run.excludedWildHarvestFruitInstances)} | ${fmt(run.excludedWildHarvestKcal)} | ${fmt(run.excludedUnclassifiedHarvestFruitInstances)} | ${fmt(run.excludedUnclassifiedHarvestKcal)} | ${fmt(run.excludedUnknownKcalHarvestFruitInstances)} |`);
  }
  lines.push('', '## 腐败与库存退出审计', '',
    '只把同一可见食物实例的原生 remainingRotFraction 连续下降计为腐败进度。freshness 状态、CanRot 配置和剩余腐败比例分开列出；物品从完整可见列表消失仅标为未解释退出，不据此归为腐败或摄入。摄入只用 production_meter.foodKcal 差分。', '',
    '| 窗口 | 最新完整快照 | 原生不腐烂实例 | 可腐烂实例 | 腐败配置未知 | 陈腐/腐烂库存 kcal | 观察到腐败比例下降实例数 | 比例下降总和 | 可见列表未解释退出 |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const window of result.windows) {
    const rot = window.foodRot;
    lines.push(`| ${cell(window.label)} | ${rot.latestComplete ? '完整' : '未知/不完整'} | ${fmt(rot.nativeNonRottingItems)} | ${fmt(rot.nativeRottingItems)} | ${fmt(rot.unknownRotConfigurationItems)} | ${fmt(rot.staleOrSpoiledRottingKcal)} | ${rot.itemsWithObservedRotDecrease} | ${fmt(rot.observedRotFractionDecrease)} | ${rot.unresolvedVisibleExits} |`);
  }
  lines.push('', '## 每人真实摄入与体内热量变化', '',
    '实际摄入来自 foodKcal 累计计量差；仅当每个样本明确 foodCountersComplete=true、安装状态与代次稳定且可见计量键连续时，才允许首次出现前按零基线，也允许完整空数组确认零摄入。旧日志没有完整性字段时保持未知。体内 calories 差是复制人体内储量变化，不等同于进食量。', '',
    '| 窗口 | duplicantId | 实际摄入 kcal | 已知局部 kcal | 体内热量起→止 | 体内差 kcal | 缺口 |',
    '|---|---:|---:|---:|---:|---:|---|');
  for (const window of result.windows) for (const dupe of window.duplicants) {
    lines.push(`| ${cell(window.label)} | ${dupe.duplicantId} | ${fmt(dupe.actualIngestedKcal)} | ${fmt(dupe.knownPartialIngestedKcal)} | ${fmt(dupe.startBodyCalories)}→${fmt(dupe.endBodyCalories)} | ${fmt(dupe.bodyCaloriesDelta)} | ${cell([...dupe.unknownFoodPrefabs, ...dupe.warnings].join('; '))} |`);
  }
  lines.push('', '## 按周期趋势', '',
    '| 周期段 | 来源窗口 | 游戏秒 | 样本数 | 人数起→止 | 最低可取库存 kcal |',
    '|---|---|---:|---:|---:|---:|');
  for (const cycle of result.cycles) {
    lines.push(`| ${cell(cycle.label)} | ${cell(cycle.sourceWindows.join(', '))} | ${fmt(cycle.startGameSeconds)}→${fmt(cycle.endGameSeconds)} / ${fmt(cycle.sampledGameSeconds)} | ${cycle.sampleCount} | ${fmt(cycle.peopleStart)}→${fmt(cycle.peopleEnd)} | ${fmt(cycle.minimumReachableKcal)}（${cycle.minimumReachableCoverage} 次观测） |`);
  }
  lines.push('', '### 周期段 prefab 库存与摄入', '',
    '| 周期段 | foodPrefab | 无菌可取 kcal 起→止 | 可达在制品 kcal 起→止 | 实际摄入 kcal | 净补给残差 kcal | 最低可取 kcal |',
    '|---|---|---:|---:|---:|---:|---:|');
  for (const cycle of result.cycles) for (const prefab of cycle.prefabs) {
    lines.push(`| ${cell(cycle.label)} | ${cell(prefab.foodPrefab)} | ${fmt(prefab.startReachableKcal)}→${fmt(prefab.endReachableKcal)} | ${fmt(prefab.startInProcessKcal)}→${fmt(prefab.endInProcessKcal)} | ${fmt(prefab.actualIngestedKcal)} | ${fmt(prefab.netReplenishmentResidualKcal)} | ${fmt(prefab.lowestObservedReachableKcal)} |`);
  }
  lines.push('', '## 数据缺口与分类限制', '');
  for (const window of result.windows) {
    lines.push(`### ${cell(window.label)} — ${window.formalPass ? '正式通过候选' : window.outcome}`, '');
    const warnings = new Set(window.warnings);
    for (const prefab of window.prefabs) for (const warning of prefab.warnings) warnings.add(`${prefab.foodPrefab}: ${warning}`);
    for (const dupe of window.duplicants) for (const warning of dupe.warnings) warnings.add(`duplicant ${dupe.duplicantId}: ${warning}`);
    if (!warnings.size) lines.push('未发现数据缺口。');
    else for (const warning of warnings) lines.push(`- ${warning}`);
    lines.push('');
  }
  lines.push('分类定义：无菌可取现货要求 food_access 同时确认可食、Eat chore 允许、任意复制人缓存可达、无 food-poisoning，且 freshness=fresh 或 nativeNonRotting=true（源自 Edible.FoodInfo.CanRot=false）；不可达按原生导航/进食许可字段；生产仓和复制人随身物单列；reservedAmount 按质量比例估算预留热量；其余或字段不全归其他风险。导航仅为任意复制人缓存结果，不代表每个人都能到达。',
    '来源限制：food_access 只报告已查询世界与可见物品；production_meter 仅在来源可见时记累计摄入；食物加工投入、产品转换、腐败和隐藏/新生成的物品未形成完整物料账。新出现物品可能来自本地生成、加工或外部运输，不能归因为运入或收成。预留的 chore 未知；随身库存不自动认作公共可取。', '');
  if (result.continuityWarnings.length) {
    lines.push('', '## 窗口边界核验', '');
    for (const warning of result.continuityWarnings) lines.push(`- ${warning}`);
    lines.push('');
  }
  return lines.join('\n');
}

/** Analyzes input windows independently, then builds identity-bounded cycle trends. */
export function analyzeFoodWindows(windows: FoodWindowInput[], maxGapSeconds = DEFAULT_MAX_SAMPLE_GAP_SECONDS): FoodAnalysisResult {
  if (!Number.isFinite(maxGapSeconds) || maxGapSeconds <= 0) throw new Error('maxGapSeconds must be positive');
  const reports = windows.map((window) => analyzeWindow(window, maxGapSeconds));
  const cycles = cycleTrends(windows, maxGapSeconds);
  const continuousRuns = continuousFoodRuns(windows, reports, maxGapSeconds);
  const accumulatedGameSeconds = accumulatedSeconds(windows, maxGapSeconds);
  const continuityWarnings = windowContinuityWarnings(windows, maxGapSeconds);
  const result = {
    formalPass: reports.length > 0 && reports.every((window) => window.formalPass),
    windows: reports, cycles, continuousRuns, accumulatedGameSeconds, continuityWarnings,
  };
  return { ...result, markdown: render(result) };
}

/** Reads each JSONL file locally; no game, MCP or network calls are made. */
export async function analyzeFoodFiles(paths: string[], maxGapSeconds = DEFAULT_MAX_SAMPLE_GAP_SECONDS): Promise<FoodAnalysisResult> {
  const windows = await Promise.all(paths.map(async (path) => {
    const text = await readFile(path, 'utf8');
    const rows: FoodMonitorRow[] = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const row = object(JSON.parse(line));
      if (row) rows.push(row);
    }
    return { name: basename(path, '.jsonl'), rows };
  }));
  return analyzeFoodWindows(windows, maxGapSeconds);
}

/** Ensures file inputs and output stay within the longrun evidence directory. */
function inside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** CLI requires explicit input and output paths under .bin/longrun. */
async function main(argv: string[]) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  const longrun = resolve(root, '.bin/longrun');
  const files: string[] = [];
  let output: string | undefined;
  let maxGapSeconds = DEFAULT_MAX_SAMPLE_GAP_SECONDS;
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
      else maxGapSeconds = Number(value);
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  if (!files.length) throw new Error('Provide one or more JSONL files with --files');
  if (!output) throw new Error('Provide --output under .bin/longrun');
  if (!inside(longrun, output)) throw new Error('Output must stay under .bin/longrun');
  for (const file of files) if (!inside(longrun, file)) throw new Error('Input files must stay under .bin/longrun');
  if (files.some((file) => file === output)) throw new Error('Output cannot overwrite an input file');
  const result = await analyzeFoodFiles(files, maxGapSeconds);
  await writeFile(output, result.markdown, 'utf8');
  console.log(`已生成 ${output}；窗口 ${result.windows.length} 个，正式通过候选 ${result.windows.filter((window) => window.formalPass).length} 个，周期段 ${result.cycles.length} 个。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : '食物离线分析失败');
    process.exitCode = 1;
  });
}

import { randomUUID } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { guardFrom, type OperationGuard } from '../ai_game_helper/lila_oni_mcp/duty_protocol.js';

type Query = Record<string, unknown> & { group: string };
type Compare = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte';

/** 游戏内可注册的一次性提前停止条件，例如设施 complete=true。 */
export interface ColonyStopCondition {
  /** 条件对应的原生查询。 */
  query: Query;
  /** 查询回执中的字段路径。 */
  path: string;
  /** 与目标值比较的方式。 */
  op: Compare;
  /** 达到条件时由游戏暂停。 */
  value: unknown;
}

/** 有限普通生存推进参数；saveId/session/world 必须明确指定。 */
export interface AdvanceColonyOptions {
  /** 目标存档的 32 位 ID。 */
  saveId: string;
  /** 当前读档会话 ID。 */
  session: string;
  /** 当前游戏世界编号。 */
  world: number;
  /** 最多推进的游戏秒数。 */
  duration: number;
  /** 恢复后使用的速度，默认三档。 */
  speed?: 1 | 2 | 3;
  /** 明确允许最多 5 游戏秒的启动库存预热。 */
  allowWarmup?: boolean;
  /** 已经核对退路工单后，针对单个现有被困事件作短时救援，事件解除即暂停。 */
  rescueIncident?: string;
  /** 下水等短时施工可提高呼吸暂停阈值，不能调低常规保护。 */
  minimumBreath?: number;
  /** JSONL 输出路径。 */
  output: string;
  /** 每次采样附加的原生查询，适合加局部设施/电力/区域数据。 */
  queries?: Query[];
  /** 达成任一条件即暂停并结束。 */
  stopWhen?: ColonyStopCondition[];
  /** 便于离线夹具验证；正式调用默认使用本机 OniTransport。 */
  transport?: Pick<OniTransport, 'call' | 'assist' | 'memoryContext'>;
  /** 墙钟轮询间隔，默认 1000ms。 */
  pollMs?: number;
  /** 墙钟总时限，默认按游戏秒数折算并至少 30 秒。 */
  wallTimeoutMs?: number;
}

/** 最终状态和停止原因；ok=false 表示安全条件未满足或推进中断。 */
export interface AdvanceColonyResult {
  ok: boolean;
  reason: string;
  samples: number;
  startTimeSeconds?: number;
  endTimeSeconds?: number;
  paused: boolean;
  restoredSpeed: boolean;
}

const LAST_EVENT = 2_147_483_647;
const CLEANUP_MS = 8_000;
const MAX_QUERY_BATCH = 16;
const DEFAULT_QUERIES: Query[] = [
  { group: 'status' },
  { group: 'duplicants', limit: 200 },
  { group: 'food', limit: 200 },
  { group: 'oxygen_report' },
];
const SEVERE_TYPES = new Set(['death', 'duplicant_death', 'health_critical', 'scalding', 'trapped', 'starving', 'starvation']);

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

/** 采集 food_access 的窗口中，发现可能取食的带菌成品就暂停核查。含预留和随身食物。 */
function checkFoodSafety(queries:Query[],rows:ReadonlyArray<{data?:unknown}>){
  const roster=record(rows[queries.findIndex(item=>item.group==='duplicants')]?.data);
  const crew=roster?.items;
  const haulingOnly=Array.isArray(crew)&&crew.length>0&&roster?.total===crew.length&&
    crew.some(i=>['FoodFetch','CookFetch','StorageFetch'].includes(String(record(i)?.chore)))&&crew.every(i=>{
      const chore=record(i)?.chore;
      return (chore===null||typeof chore==='string')&&!/eat|consume/i.test(String(chore));
    });
  for(const [index,query] of queries.entries()){
    if(query.group!=='food_access')continue;
    const page=record(rows[index]?.data);
    if(!Array.isArray(page?.items))throw Error('食物检查没有有效清单。');
    if(Number(page.offset)>0||Number(page.total)>page.items.length)throw Error('可见食物清单不完整，暂停复查。');
    for(const value of page.items){
      const item=record(value);
      if(!item||record(item.disease)?.foodPoisoning!==true||item.productionStorage===true)continue;
      const carrier=item.location==='duplicant_inventory'&&Array.isArray(crew)
        ?crew.map(record).find(i=>i?.id===item.storageOwnerId):undefined;
      // 只允许刚被原生 MoveTo 中断的禁食者携带不可转取的物品离开。落地、入箱或重新进食须立即复查。
      if(carrier?.chore==='MoveTo'&&Number.isSafeInteger(carrier.id)&&item.reservedAmount===0&&
        Array.isArray(item.permittedDuplicantIds)&&!item.permittedDuplicantIds.includes(carrier.id))continue;
      // 原生禁食不一定会取消已开始的吃饭任务。手持时还要核实携带者确在搬运。
      if(Array.isArray(item.permittedDuplicantIds)&&!item.permittedDuplicantIds.length){
        if(item.location==='duplicant_inventory'){
          if(carrier&&['FoodFetch','CookFetch','StorageFetch'].includes(String(carrier.chore)))continue;
        }else if((item.location==='ground'||item.location==='storage')&&
          (item.reservedAmount===0||(Number(item.reservedAmount)>0&&haulingOnly)))continue;
      }
      if(item.location!=='duplicant_inventory'&&
        (item.canNavigateToByAnyDuplicantCached===false||item.nativeEatChoreAllowed===false))continue;
      throw Error('发现可能取食的带菌食物，暂停复查。实例 '+item.id+'，位置 '+item.x+','+item.y);
    }
  }
}

/** 与 MOD 的监测路径一致，支持单格区域等数组项。 */
export function getPath(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((at, key) => Array.isArray(at)
    ? (/^\d+$/.test(key)?at[Number(key)]:undefined)
    : record(at)?.[key], value);
}

function matches(actual: unknown, op: Compare, expected: unknown): boolean {
  switch (op) {
    case 'eq': return actual === expected;
    case 'ne': return actual !== expected;
    case 'gt': return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case 'gte': return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case 'lt': return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case 'lte': return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
  }
}

function extractResults(data: unknown) {
  const rows = record(data)?.results;
  if (!Array.isArray(rows)) throw new Error('查询回执缺少 results 数组。');
  return rows.map((row) => record(row) ?? {});
}

function severeEvent(event: Record<string, unknown>): boolean {
  const payload = record(event.data) ?? {};
  const type = String(event.type ?? payload.type ?? '').toLowerCase();
  const kind = String(event.kind ?? '').toLowerCase();
  // MOD 的 suffocating 可在健康复制人短暂屏息时出现，刻意不据此停止。
  return kind === 'incident' && SEVERE_TYPES.has(type);
}

function summarize(group: string, value: unknown): unknown {
  const data = record(value);
  if (!data || !Array.isArray(data.items)) return value;
  if (group === 'duplicants') {
    return {
      count: data.items.length,
      items: data.items.map((item) => {
        const row = record(item) ?? {};
        return Object.fromEntries(['id', 'name', 'world', 'x', 'y', 'breath', 'health', 'calories', 'stress', 'stamina', 'bladder', 'temperatureK', 'chore', 'status', 'infected', 'sicknesses', 'surfaceGermCount'].flatMap((key) =>
          row[key] === undefined ? [] : [[key, row[key]]]));
      }),
    };
  }
  if (group === 'food') {
    const totals: Record<string, { count: number; amountKg: number }> = {};
    const kcalByWorld: Record<string, number> = {};
    for (const item of data.items) {
      const row = record(item) ?? {};
      const key = String(row.tag ?? row.prefab ?? row.prefabId ?? row.element ?? row.name ?? 'unknown');
      const amount = Number(row.amountKg ?? row.amount ?? row.massKg ?? 0);
      totals[key] ??= { count: 0, amountKg: 0 };
      totals[key].count++;
      if (Number.isFinite(amount)) totals[key].amountKg += amount;
      const kcal = Number(row.kcal ?? 0);
      if (Number.isFinite(kcal) && row.world !== undefined) kcalByWorld[String(row.world)] = (kcalByWorld[String(row.world)] ?? 0) + kcal;
    }
    const total = typeof data.total === 'number' ? data.total : data.items.length;
    return { count: data.items.length, total, truncated: total > data.items.length, kcalByWorld, accessibleInventory: false, totals };
  }
  return value;
}

async function appendSample(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  await appendFile(path, JSON.stringify(value) + '\n', 'utf8');
}

/**
 * 在已经打开且暂停的普通生存档中做一次有上限的推进并持续写 JSONL。
 * 不保存、不切档、不调用模型或订阅；若中止，独立收尾会尝试暂停、回读速度并撤销本次规则。
 */
export async function advanceColony(options: AdvanceColonyOptions): Promise<AdvanceColonyResult> {
  const transport = options.transport ?? new OniTransport();
  const output = resolve(options.output);
  const speed = options.speed ?? 3;
  const pollMs = options.pollMs ?? 1_000;
  const duration = options.duration;
  const minimumBreath=options.minimumBreath??15;
  if(!Number.isFinite(minimumBreath)||minimumBreath<15||minimumBreath>100)throw Error('呼吸保护阈值须在 15 到 100 之间。');
  if (!/^[a-f0-9]{32}$/i.test(options.saveId) || !options.session.trim()) throw new Error('必须提供有效 saveId 和 session。');
  if (!Number.isSafeInteger(options.world) || options.world < 0) throw new Error('world 必须为非负整数。');
  if (!Number.isFinite(duration) || duration < 1 || duration > 86_400) throw new Error('duration 必须为 1 到 86400 游戏秒。');
  if (![1, 2, 3].includes(speed) || !Number.isSafeInteger(pollMs) || pollMs < 100) throw new Error('speed 或 pollMs 无效。');
  if (options.stopWhen?.some((condition) => !condition.query?.group || !condition.path || !['eq', 'ne', 'gt', 'gte', 'lt', 'lte'].includes(condition.op)))
    throw new Error('stopWhen 查询、path 或比较操作符无效。');
  // 在访问实机前拒绝超额请求，不注册随后必然需要撤回的值守。不同 limit 不能视作相同回执。
  const queries = [...DEFAULT_QUERIES, ...(options.queries ?? []), ...(options.stopWhen ?? []).map(condition => condition.query)]
    .filter((query, index, all) => all.findIndex(candidate => JSON.stringify(candidate) === JSON.stringify(query)) === index);
  if (queries.length > MAX_QUERY_BATCH)
    throw new Error(`监测查询 ${queries.length} 项超过上限 ${MAX_QUERY_BATCH}。已包含 status、duplicants(limit=200)、food(limit=200) 和 oxygen_report，停止条件可复用相同查询。`);

  const signal = AbortSignal.timeout(options.wallTimeoutMs ?? Math.max(30_000, duration * 10_000));
  const watchIds: string[] = [];
  let session = '';
  let saveId: string | null = null;
  let world: number | undefined;
  let startTimeSeconds: number | undefined;
  let endTimeSeconds: number | undefined;
  let originalSpeed: number | undefined;
  let mayHaveResumed = false;
  let registeredAny = false;
  let samples = 0;
  let eventCursor = LAST_EVENT;
  let eventSession = '';
  let initialCrewCount: number | undefined;
  let reason = '墙钟超时，未达到模拟期限。';
  let ok = false;
  let paused = false;
  let restoredSpeed = false;
  let guard: OperationGuard | undefined;
  const assertIdentity = (current: { session: string; saveId: string | null; world: number }) => {
    if (current.session !== session || current.saveId !== saveId || current.world !== world) throw new Error('存档、会话或世界已变化，停止推进。');
  };
  const call = async (name: string, args: Record<string, unknown>, signalArg?: AbortSignal) => {
    const reply = await transport.call(name, name === 'oni_execute'
      ? { requestId: randomUUID(), guard, ...args } : args, signalArg);
    if (!reply.ok || record(reply.data)?.ok === false) throw new Error(`${name} 失败：${JSON.stringify(reply.data).slice(0, 400)}`);
    return reply.data;
  };
  const execute = (actions: Record<string, unknown>[], signalArg?: AbortSignal) => call('oni_execute', { actions }, signalArg);

  try {
    const identity = await transport.memoryContext(signal);
    const initial = await transport.assist({}, signal);
    guard = guardFrom(initial);
    session = options.session;
    saveId = options.saveId.toLowerCase();
    world = options.world;
    if (identity.session !== session || identity.saveId.toLowerCase() !== saveId || identity.timeline?.world !== world || identity.sandbox !== false ||
        initial.session !== session || initial.saveId?.toLowerCase() !== saveId || initial.world !== world)
      throw new Error('当前存档身份或世界与显式参数不符。');
    if (!initial.paused || initial.emergencyPaused) throw new Error('开始前游戏必须处于非紧急暂停状态。');
    const rescue = options.rescueIncident===undefined ? undefined : initial.active.find(event =>
      event.id===options.rescueIncident && event.type==='trapped' && /^dupe:\d+$/.test(event.subject));
    if (options.rescueIncident!==undefined && (!rescue||!rescue.id||speed!==1||duration>45||pollMs>1000||options.allowWarmup||options.stopWhen?.length))
      throw Error('仅允许已确认的单一被困事件、原速一档且不超过 45 秒的救援。');
    if (initial.active.some(event => SEVERE_TYPES.has(event.type)&&event!==rescue)) throw new Error('已有严重事件，需先核对现场。');
    /** 已有被困事件单独监测，其他危险和新事件仍触发暂停。 */
    const checkRescue=(crew:unknown)=>{
      if (!rescue) return;
      const items=record(crew)?.items;
      const target=Array.isArray(items)?items.map(record).find(i=>'dupe:'+i?.id===rescue.subject):undefined;
      if(!target||!(Number(target.breath)>=65)||!(Number(target.health)>=95)||!(Number(target.calories)>=1_000_000)||!(Number(target.stress)<60))
        throw Error('被困人员信息不全或风险升高，停止推进。');
    };
    if (initial.mode !== 'standby' || initial.online || initial.offer) throw new Error('值守未处于空闲待命，拒绝占用中的游戏。');
    if (!Number.isInteger(initial.speed) || initial.speed < 1 || initial.speed > 3) throw new Error('无法确认原始速度。');
    originalSpeed = initial.speed;
    const baseline = extractResults(await call('oni_query', { queries: [{ group: 'status' }] }, signal))[0];
    const status = record(baseline.data);
    if (baseline.error || !status || status.paused !== true || status.activeWorld !== world)
      throw new Error('状态未暂停或世界不符。');
    if (typeof status.timeSeconds !== 'number' || !Number.isFinite(status.timeSeconds)) throw new Error('无法读取游戏内时间。');
    startTimeSeconds = status.timeSeconds;
    initialCrewCount = typeof status.duplicants === 'number' ? status.duplicants : undefined;

    const eventHead = record(await call('oni_events', { after: LAST_EVENT }, signal));
    if (!eventHead?.session || !Number.isSafeInteger(eventHead.last)) throw new Error('无法确认本轮事件流会话。');
    eventSession = String(eventHead.session);
    eventCursor = eventHead.last as number;
    if (status.inventoryReady !== true) {
      const warmStartTime = Number(status.timeSeconds);
      if (!options.allowWarmup) throw new Error('库存扫描未就绪；需显式 allowWarmup=true 才会预热最多 5 游戏秒。');
      const watches = record(await call('oni_watches', {}, signal));
      const rows = Array.isArray(watches?.watches) ? watches.watches : [];
      if (rows.length >= 16) throw new Error('监测规则已达 16 条上限，不能安全预热。');
      const id = `oni-warm-${randomUUID()}`;
      const spec = { id, query: { group: 'status' }, path: 'timeSeconds', op: 'gte', value: status.timeSeconds + 5, once: true, action: 'pause' };
      const registered = await transport.call('oni_watch', {...spec, guard}, signal);
      if (!registered.ok) throw new Error('无法注册库存预热截止暂停。');
      watchIds.push(id); registeredAny = true;
      const listed = record(await call('oni_watches', {}, signal));
      if (!Array.isArray(listed?.watches) || !listed.watches.some((row) => record(record(row)?.spec)?.id === id)) throw new Error('未能回读预热监测规则。');
      await execute([{ action: 'speed', args: { level: speed } }, { action: 'resume' }], signal);
      mayHaveResumed = true;
      let ready = false;
      const until = Date.now() + 10_000;
      while (Date.now() < until) {
        await delay(250, undefined, { signal });
        const current = await transport.assist({}, signal);
        assertIdentity({ session: current.session, saveId: current.saveId, world: current.world });
        if (current.mode !== 'standby' || current.online || current.offer || current.active.some((item) => SEVERE_TYPES.has(item.type))) throw new Error('预热期间值守占用或出现生命风险。');
        const page = record(await call('oni_events', { after: eventCursor }, signal));
        if (page?.session !== eventSession || page.gap || !Array.isArray(page.events)) throw new Error('预热期间事件流中断。');
        eventCursor = Number.isSafeInteger(page.next) ? page.next as number : eventCursor;
        if (page.events.some((item) => { const event = record(item); return !!event && severeEvent(event); })) throw new Error('预热期间出现严重事件。');
        const warm = record(extractResults(await call('oni_query', { queries: [{ group: 'status' }] }, signal))[0].data);
        if (typeof warm?.timeSeconds === 'number' && warm.timeSeconds - warmStartTime > 5.1) throw new Error('库存预热超过 5 游戏秒。');
        if (warm?.inventoryReady === true) { ready = true; break; }
        if (current.paused) break;
      }
      await execute([{ action: 'pause' }], AbortSignal.timeout(CLEANUP_MS)).catch(() => undefined);
      const after = await transport.assist({}, AbortSignal.timeout(CLEANUP_MS));
      if (!after.paused || after.session !== session || after.saveId?.toLowerCase() !== saveId || after.world !== world) throw new Error('预热后暂停或身份回读失败。');
      await execute([{ action: 'speed', args: { level: originalSpeed } }], AbortSignal.timeout(CLEANUP_MS));
      if ((await transport.assist({}, AbortSignal.timeout(CLEANUP_MS))).speed !== originalSpeed) throw new Error('预热后速度恢复失败。');
      await transport.call('oni_unwatch', { id, guard }, AbortSignal.timeout(CLEANUP_MS));
      watchIds.splice(watchIds.indexOf(id), 1); registeredAny = false; mayHaveResumed = false;
      if (!ready) throw new Error('库存未在 5 游戏秒内就绪。');
      const readyStatus = record(extractResults(await call('oni_query', { queries: [{ group: 'status' }] }, signal))[0].data);
      if (readyStatus?.inventoryReady !== true || readyStatus.paused !== true) throw new Error('预热后库存或暂停未确认。');
      status.timeSeconds = Number(readyStatus.timeSeconds);
      startTimeSeconds = Number(status.timeSeconds);
    }
    const conditions: ColonyStopCondition[] = [
      { query: { group: 'status' }, path: 'timeSeconds', op: 'gte', value: startTimeSeconds + duration },
      ...(options.stopWhen ?? []),
    ];
    const watchList = record(await call('oni_watches', {}, signal));
    const existingWatches = Array.isArray(watchList?.watches) ? watchList.watches.length : 16;
    if (existingWatches + conditions.length > 16) throw new Error('截止规则会超过游戏监测规则 16 条上限。');
    for (const condition of conditions) {
      const id = `oni-lr-${randomUUID()}`;
      const spec = { id, query: condition.query, path: condition.path, op: condition.op, value: condition.value, once: true, action: 'pause' };
      const reply = await transport.call('oni_watch', {...spec, guard}, signal);
      if (!reply.ok) throw new Error('注册游戏内截止/提前停止暂停规则失败。');
      watchIds.push(id);
      registeredAny = true;
      const listed = record(await call('oni_watches', {}, signal));
      const found = Array.isArray(listed?.watches) ? listed.watches.map(record).find((row) => record(row?.spec)?.id === id) : undefined;
      if (!found || found.fault === true || JSON.stringify(found.spec) !== JSON.stringify(spec)) throw new Error('监测规则回读不匹配或有 fault。');
    }

    const startRows = extractResults(await call('oni_query', { queries }, signal));
    if (startRows.length !== queries.length || startRows.some(row=>row.error || row.data == null))
      throw Error('初始采样不完整，未推进。');
    checkRescue(startRows[queries.findIndex(q=>q.group==='duplicants')].data);
    await appendSample(output, { kind:'start', at:new Date().toISOString(), saveId, session, world, rescueIncident:rescue?.id, gameTimeSeconds:startTimeSeconds,
      queries: queries.map((query, i) => ({query,data:summarize(query.group,startRows[i].data)})) });
    checkFoodSafety(queries,startRows);
    if (options.stopWhen?.some(c => matches(getPath(startRows[queries.findIndex(q=>JSON.stringify(q)===JSON.stringify(c.query))].data,c.path),c.op,c.value)))
      throw Error('提前停止条件已成立，未推进。');
    await execute([{ action: 'speed', args: { level: speed } }, { action: 'resume' }], signal);
    mayHaveResumed = true;
    const deadline = Date.now() + (options.wallTimeoutMs ?? Math.max(30_000, duration * 10_000));
    while (Date.now() < deadline) {
      await delay(pollMs, undefined, { signal });
      signal.throwIfAborted();
      const page = record(await call('oni_events', { after: eventCursor }, signal));
      if (page?.session !== eventSession || page.gap === true || !Array.isArray(page.events)) throw new Error('事件流中断或会话变化，停止推进。');
      eventCursor = Number.isSafeInteger(page.next) ? page.next as number : eventCursor;
      for (const item of page.events) {
        const event = record(item);
        if (event?.kind === 'unloaded') throw new Error('存档已卸载，停止推进。');
        if (event && severeEvent(event)) throw new Error(`检测到严重安全事件：${String(event.type ?? record(event.data)?.type)}。`);
      }
      const current = await transport.assist({}, signal);
      assertIdentity({ session: current.session, saveId: current.saveId, world: current.world });
      const liveIdentity = await transport.memoryContext(signal);
      if (liveIdentity.session !== session || liveIdentity.saveId.toLowerCase() !== saveId || liveIdentity.timeline?.world !== world || liveIdentity.sandbox !== false)
        throw new Error('推进期间身份、世界或普通生存状态变化。');
      if (current.mode !== 'standby' || current.online || current.offer || current.playerEpoch !== guard.playerEpoch || current.emergencyPaused)
        throw new Error('推进期间玩家接管、紧急暂停或值守被占用，停止推进。');
      const results = extractResults(await call('oni_query', { queries }, signal));
      const byIndex = results.map((row, index) => ({ query: queries[index], error: row.error, data: row.data }));
      if (results.length !== queries.length || results.some((row) => row.error || row.data == null)) throw new Error('采样查询失败或返回空值，停止推进。');
      const state = record(byIndex[0].data);
      const crewData = record(results.find((_, index) => queries[index].group === 'duplicants')?.data);
      const crewCount = typeof crewData?.total === 'number' ? crewData.total : Array.isArray(crewData?.items) ? crewData.items.length : undefined;
      if (typeof crewCount === 'number' && initialCrewCount !== undefined && crewCount < initialCrewCount) throw new Error('复制人人数减少，按死亡/失踪风险停止。');
      if (typeof crewCount === 'number' && typeof status.duplicants === 'number' && crewCount < status.duplicants) throw new Error('复制人人数减少，按死亡/失踪风险停止。');
      if (state && typeof state.timeSeconds === 'number') endTimeSeconds = state.timeSeconds;
      await appendSample(output, { at: new Date().toISOString(), saveId, session, world, gameTimeSeconds: endTimeSeconds,
        locations: byIndex.filter((row) => Number.isInteger(row.query.x) && Number.isInteger(row.query.y)).map((row) => ({ world: Number.isInteger(row.query.world) ? row.query.world : world, x: row.query.x, y: row.query.y, group: row.query.group })),
        queries: byIndex.map((row) => ({ ...row, data: summarize(row.query.group, row.data) })) });
      samples++;
      checkFoodSafety(queries,results);
      if (Array.isArray(crewData?.items) && crewData.items.some(c=>Number(record(c)?.breath)<minimumBreath || Number(record(c)?.health)<75 || Number(record(c)?.stress)>80))
        throw Error('呼吸、健康或压力即将越限，停止推进。');
      checkRescue(crewData);
      const incident = current.active.find(event => SEVERE_TYPES.has(event.type) &&
        !(rescue && event.type==='trapped' && event.id===rescue.id && event.subject===rescue.subject));
      if (incident) throw new Error(`检测到严重安全事件 ${incident.type}：${incident.summary}`);
      if(rescue && !current.active.some(event=>event.id===rescue.id&&event.type==='trapped'&&event.subject===rescue.subject)){
        reason='指定被困事件已解除，需复核退路。';
        break;
      }
      if (options.stopWhen?.some((condition) => {
        const index = queries.findIndex((query) => JSON.stringify(query) === JSON.stringify(condition.query));
        return index >= 0 && matches(getPath(results[index].data, condition.path), condition.op, condition.value);
      })) { reason = '达到提前停止条件。'; break; }
      if (current.paused || state?.paused === true) {
        if(rescue)throw Error('救援窗口结束，仍需核实被困人员。');
        if (endTimeSeconds !== undefined && startTimeSeconds !== undefined && endTimeSeconds >= startTimeSeconds + duration)
          reason = '游戏内时间上限达到。';
        else throw new Error('游戏被外部暂停，停止推进。');
        break;
      }
    }
    ok = reason === '游戏内时间上限达到。' || reason === '达到提前停止条件。' || reason==='指定被困事件已解除，需复核退路。';
  } catch (error) {
    reason = error instanceof Error ? error.message : String(error);
  } finally {
    const cleanup = AbortSignal.timeout(CLEANUP_MS);
    try {
      const state = await transport.assist({}, cleanup);
      const same = !!session && state.session === session && state.saveId?.toLowerCase() === saveId && state.world === world;
      if (same && (mayHaveResumed || registeredAny)) {
        guard = guardFrom(state);
        await execute([{ action: 'pause' }], cleanup).catch(() => undefined);
        const confirmed = await transport.assist({}, cleanup).catch(() => undefined);
        paused = confirmed?.session === session && confirmed.paused;
        if (paused && originalSpeed !== undefined) {
          await execute([{ action: 'speed', args: { level: originalSpeed } }], cleanup).catch(() => undefined);
          const afterSpeed = await transport.assist({}, cleanup).catch(() => undefined);
          restoredSpeed = afterSpeed?.session === session && afterSpeed.speed === originalSpeed;
        }
        if (paused) {
          for (const id of watchIds) await transport.call('oni_unwatch', { id, guard }, cleanup).catch(() => undefined);
          const listing = record(await transport.call('oni_watches', {}, cleanup).then((reply) => reply.data).catch(() => undefined));
          const remaining = Array.isArray(listing?.watches) ? listing.watches : [];
          if (!Array.isArray(listing?.watches) || watchIds.some((id) => remaining.some((row) => record(record(row)?.spec)?.id === id))) {
            ok = false;
            reason += ' 未能核实规则已清理。';
          }
        }
      } else paused = !!state.paused;
    } catch { paused = false; }
    try {
      const final = await transport.call('oni_query', { queries: [{ group: 'status' }] }, cleanup);
      const status = record(extractResults(final.data)[0]?.data);
      if (typeof status?.timeSeconds === 'number') endTimeSeconds = status.timeSeconds;
      paused = status?.paused === true;
    } catch { /* 收尾状态未知，最终结果反映未能确认。 */ }
    try {
      const finalState = await transport.assist({}, cleanup);
      if (finalState.session !== session || finalState.saveId?.toLowerCase() !== saveId || finalState.world !== world ||
          finalState.mode !== 'standby' || finalState.online || finalState.offer || !finalState.paused ||
          (originalSpeed !== undefined && finalState.speed !== originalSpeed)) ok = false;
      const finalIdentity = await transport.memoryContext(cleanup);
      if (finalIdentity.session !== session || finalIdentity.saveId.toLowerCase() !== saveId || finalIdentity.timeline?.world !== world || finalIdentity.sandbox !== false) ok = false;
    } catch { ok = false; }
    if (!paused || (originalSpeed !== undefined && !restoredSpeed)) ok = false;
    await appendSample(output, { at: new Date().toISOString(), kind: 'end', saveId, session, world, reason, ok, samples, gameTimeSeconds: endTimeSeconds, paused, restoredSpeed }).catch((error) => {
      ok = false;
      reason += `；写入结束记录失败：${String(error)}`;
    });
  }
  return { ok, reason, samples, startTimeSeconds, endTimeSeconds, paused, restoredSpeed };
}

/** CLI: node --import tsx server/scripts/test/oni_longrun_monitor.ts --saveId ... --session ... */
async function main(argv: string[]) {
  const parsed: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (!key.startsWith('--') || i + 1 >= argv.length) throw new Error(`无效参数：${key}`);
    const name = key.slice(2).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    parsed[name] = argv[++i];
  }
  const required = ['saveId', 'session', 'world', 'duration', 'output'];
  for (const key of required) if (!parsed[key]) throw new Error(`缺少 --${key}`);
  const result = await advanceColony({
    saveId: parsed.saveId, session: parsed.session, world: Number(parsed.world), duration: Number(parsed.duration),
    speed: parsed.speed ? Number(parsed.speed) as 1 | 2 | 3 : 3,
    allowWarmup: parsed.allowWarmup === 'true',
    output: parsed.output,
    queries: parsed.queriesJson ? JSON.parse(parsed.queriesJson) as Query[] : undefined,
    stopWhen: parsed.stopWhenJson ? JSON.parse(parsed.stopWhenJson) as ColonyStopCondition[] : undefined,
  });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main(process.argv.slice(2)).catch((error) => { console.error(error); process.exitCode = 1; });
}

import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DATA_ROOT } from '../../lilanode/server/scripts/utility/data_paths.js';

export const LONGRUN_START_TASK = 'd353d5d4-a088-440e-b378-895135c760c7';

/** Per-call billing fields; absent source values remain unknown. */
export interface BillingUsage {
  input?: number;
  cached?: number;
  output?: number;
  calls?: number;
  elapsedMs?: number;
  at?: string;
  source: string;
}

/** One task output and only its numeric usage metadata. */
export interface LongrunTask {
  id: string;
  name: string;
  at: string;
  cycle?: number;
  timeSeconds?: number;
  world?: number;
  stage: string;
  outputPath: string;
  helperPath: string;
  errorLogPresent: boolean;
  /** Assistant model usage rows recorded for this task. */
  usage: BillingUsage[];
  /** Librarian model usage rows recorded separately from assistant usage. */
  librarianUsage: BillingUsage[];
  /** Task-level simulation seconds from kind=measurement, when present. */
  simulationSeconds?: number;
}

/** Summarized long-run monitor JSONL window. */
export interface ProgressWindow {
  name: string;
  path: string;
  startSeconds?: number;
  endSeconds?: number;
  durationSeconds?: number;
  peopleStart?: number;
  peopleEnd?: number;
  minHealth?: number;
  minBreath?: number;
  maxStress?: number;
  foodStart?: string;
  foodEnd?: string;
  anomalies: string[];
  sampleLines: number;
  endedCleanly: boolean;
}

/** A stage label begins at the referenced task UUID and continues until the next label. */
export interface StageSegment {
  label: string;
  fromTaskId: string;
}

/** Offline source and report options. */
export interface LongrunIndexOptions {
  rootDir: string;
  /** CLI 使用共享数据目录，离线样例默认从指定项目目录读取。 */
  journalDir?: string;
  outputPath: string;
  startTaskId?: string;
  defaultStage?: string;
  segments?: StageSegment[];
}

/** Parsed report data, useful for offline tests. */
export interface LongrunIndexResult {
  markdown: string;
  tasks: LongrunTask[];
  windows: ProgressWindow[];
  billing: BillingUsage[];
  /** Librarian usage rows, kept separate from assistant billing. */
  librarianBilling: BillingUsage[];
}

const TASK_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USAGE_PATTERN = /\{\s*input:\s*(\d+)\s*,\s*cached:\s*(\d+)\s*,\s*output:\s*(\d+)\s*,\s*calls:\s*(\d+)\s*,\s*elapsedMs:\s*(\d+)\s*\}/g;

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function safeCell(value: unknown): string {
  return String(value ?? '未知').replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').trim();
}

function relativeEvidence(root: string, file: string): string {
  return relative(root, file).split(sep).join('/');
}

function inside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel));
}

async function firstLine(path: string): Promise<string> {
  const text = await readFile(path, 'utf8').catch(() => '');
  return text.split(/\r?\n/, 1)[0] ?? '';
}

function firstLineMeta(line: string, filename: string): { id?: string; cycle?: number; timeSeconds?: number; world?: number } {
  const sentinel = new RegExp(`^(${LONGRUN_START_TASK})\\b`, 'i').exec(line.trim());
  const task = /^\s*TASK\s+([0-9a-f-]{36})\b/i.exec(line);
  const id = sentinel?.[1] ?? task?.[1];
  const cycle = /\bcycle\s*:\s*(-?\d+(?:\.\d+)?)/i.exec(line);
  const time = /\btimeSeconds\s*:\s*(-?\d+(?:\.\d+)?)/i.exec(line);
  const world = /\bworld\s*:\s*(-?\d+)/i.exec(line);
  return {
    id: id && TASK_UUID.test(id) ? id.toLowerCase() : undefined,
    cycle: cycle ? Number(cycle[1]) : undefined,
    timeSeconds: time ? Number(time[1]) : undefined,
    world: world ? Number(world[1]) : undefined,
  };
}

async function usageFromHelper(path: string, id: string, kind: 'assistant' | 'librarian'): Promise<BillingUsage[]> {
  const text = await readFile(path, 'utf8').catch(() => '');
  const result: BillingUsage[] = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    try {
      const row = object(JSON.parse(line));
      const usage = object(row?.usage);
      if (row?.taskId !== id || row.kind !== kind || !usage) continue;
      result.push({
        input: number(usage.input), cached: number(usage.cached), output: number(usage.output),
        calls: number(usage.calls), elapsedMs: number(usage.elapsedMs),
        at: typeof row.utc === 'string' ? row.utc : undefined,
        source: `${id}:${basename(path)}:${index + 1}`,
      });
    } catch { /* Malformed private log rows are skipped and never copied to the report. */ }
  }
  return result;
}

/** Reads one task-level simulation measurement; zero is a valid measured value. */
async function simulationSecondsFromHelper(path: string, id: string): Promise<number | undefined> {
  const text = await readFile(path, 'utf8').catch(() => '');
  let measurement: number | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const row = object(JSON.parse(line));
      if (row?.taskId === id && row.kind === 'measurement') {
        const seconds = number(row.simulationSeconds);
        if (seconds !== undefined) measurement = seconds;
      }
    } catch { /* Malformed private log rows are skipped. */ }
  }
  return measurement;
}

function usageFromOut(text: string, source: string): BillingUsage[] {
  const rows: BillingUsage[] = [];
  for (const match of text.matchAll(USAGE_PATTERN)) {
    rows.push({ input: Number(match[1]), cached: Number(match[2]), output: Number(match[3]), calls: Number(match[4]), elapsedMs: Number(match[5]), source });
  }
  return rows;
}

function query(row: Record<string, unknown>, group: string): Record<string, unknown> | undefined {
  const queries = Array.isArray(row.queries) ? row.queries : [];
  const match = queries.map(object).find((entry) => object(entry?.query)?.group === group);
  return object(match?.data);
}

function crewItems(row: Record<string, unknown>): Record<string, unknown>[] {
  const data = query(row, 'duplicants');
  return Array.isArray(data?.items) ? data.items.map(object).filter((entry): entry is Record<string, unknown> => !!entry) : [];
}

function population(row: Record<string, unknown>): number | undefined {
  const data = query(row, 'duplicants');
  return number(data?.count) ?? number(data?.total) ?? number(query(row, 'status')?.duplicants);
}

function gameTime(row: Record<string, unknown>): number | undefined {
  return number(row.gameTimeSeconds) ?? number(query(row, 'status')?.timeSeconds);
}

function foodSummary(row: Record<string, unknown>): string | undefined {
  const food = query(row, 'food');
  if (!food) return undefined;
  const kcal = object(food.kcalByWorld);
  const kcalText = kcal ? Object.entries(kcal).map(([world, amount]) => `world${world}:${number(amount)?.toFixed(0) ?? '未知'} kcal`).join(', ') : 'kcal未知';
  const count = number(food.count) ?? number(food.total);
  return `${kcalText}; items=${count === undefined ? '未知' : count}${food.truncated === true ? ' (truncated)' : ''}`;
}

function monitorAnomalies(rows: Record<string, unknown>[]): string[] {
  const anomalies = new Set<string>();
  let initialPeople: number | undefined;
  for (const row of rows) {
    const status = query(row, 'status');
    const people = population(row);
    if (initialPeople === undefined) initialPeople = people;
    if (people !== undefined && initialPeople !== undefined && people < initialPeople) anomalies.add('复制人数减少');
    if (status?.paused === true && row.kind !== 'start' && row.kind !== 'end') anomalies.add('样本时游戏已暂停');
    for (const dupe of crewItems(row)) {
      const health = number(dupe.health);
      const breath = number(dupe.breath);
      const stress = number(dupe.stress);
      if (health !== undefined && health < 90) anomalies.add('存在复制人生命低于90');
      if (breath !== undefined && breath < 20) anomalies.add('存在复制人呼吸低于20');
      if (stress !== undefined && stress >= 50) anomalies.add('存在复制人压力达到50');
    }
    const queries = Array.isArray(row.queries) ? row.queries : [];
    if (queries.some((item) => object(item)?.error)) anomalies.add('存在查询错误');
  }
  return [...anomalies];
}

async function readWindow(path: string, root: string): Promise<ProgressWindow> {
  const text = await readFile(path, 'utf8');
  const parsed: { row: Record<string, unknown>; line: number }[] = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    try { const row = object(JSON.parse(line)); if (row) parsed.push({ row, line: index + 1 }); }
    catch { /* Invalid JSONL rows are omitted, not copied. */ }
  }
  const rows = parsed.map((entry) => entry.row);
  const sampleRows = rows.filter((row) => Array.isArray(row.queries));
  const startRow = rows.find((row) => row.kind === 'start') ?? sampleRows[0];
  const endRow = [...rows].reverse().find((row) => row.kind === 'end');
  const lastRow = sampleRows.at(-1);
  const companionOut = await readFile(path.replace(/\.jsonl$/i, '.out'), 'utf8').catch(() => '');
  const outStart = /\bstartTimeSeconds\s*:\s*(-?\d+(?:\.\d+)?)/i.exec(companionOut);
  const outEnd = /\bendTimeSeconds\s*:\s*(-?\d+(?:\.\d+)?)/i.exec(companionOut);
  const startSeconds = (outStart ? Number(outStart[1]) : undefined) ?? (startRow ? gameTime(startRow) : undefined);
  const endSeconds = (outEnd ? Number(outEnd[1]) : undefined) ?? (endRow ? gameTime(endRow) : undefined) ?? (lastRow ? gameTime(lastRow) : undefined);
  const crewSnapshots = sampleRows.map((row) => crewItems(row));
  const allDupes = crewSnapshots.flat();
  const health = allDupes.map((item) => number(item.health)).filter((item): item is number => item !== undefined);
  const breath = allDupes.map((item) => number(item.breath)).filter((item): item is number => item !== undefined);
  const stress = allDupes.map((item) => number(item.stress)).filter((item): item is number => item !== undefined);
  const startCrew = startRow ? population(startRow) : crewSnapshots[0]?.length;
  const endCrew = (endRow ? population(endRow) : undefined) ?? (lastRow ? population(lastRow) : undefined);
  const foodRows = sampleRows.map(foodSummary).filter((value): value is string => value !== undefined);
  const error = endRow && endRow.ok === false;
  const reason = endRow && typeof endRow.reason === 'string' ? endRow.reason : '';
  const anomalies = monitorAnomalies(rows);
  const outFailed = /\bok\s*:\s*false\b/i.test(companionOut);
  const outReason = /\breason\s*:\s*'([^']*)'/i.exec(companionOut)?.[1] ?? '';
  if (error || outFailed) anomalies.push('推进未成功');
  if (!endRow && !outEnd) anomalies.push('缺少结束记录');
  if ((reason || outReason) && !['游戏内时间上限达到。', '达到提前停止条件。'].includes(reason || outReason)) anomalies.push('非标准结束原因');
  const statInfo = await stat(path);
  return {
    name: basename(path, extname(path)), path: relativeEvidence(root, path),
    startSeconds, endSeconds, durationSeconds: startSeconds !== undefined && endSeconds !== undefined ? endSeconds - startSeconds : undefined,
    peopleStart: startCrew, peopleEnd: endCrew,
    minHealth: health.length ? Math.min(...health) : undefined,
    minBreath: breath.length ? Math.min(...breath) : undefined,
    maxStress: stress.length ? Math.max(...stress) : undefined,
    foodStart: foodRows[0], foodEnd: foodRows.at(-1),
    anomalies: [...new Set(anomalies)], sampleLines: statInfo.size > 0 ? parsed.length : 0,
    endedCleanly: (endRow?.ok === true && endRow.paused === true && endRow.restoredSpeed === true) ||
      (!endRow && !outFailed && /\bpaused\s*:\s*true\b/i.test(companionOut) && /\brestoredSpeed\s*:\s*true\b/i.test(companionOut)),
  };
}

function fmt(value: number | undefined, digits = 0): string {
  return value === undefined ? '未知' : value.toFixed(digits);
}

function totalField(rows: BillingUsage[], key: keyof Pick<BillingUsage, 'input' | 'cached' | 'output' | 'calls' | 'elapsedMs'>): string {
  if (!rows.length) return '未知';
  const values = rows.map((row) => row[key]);
  const known = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  if (!known.length) return '未知';
  const total = known.reduce((sum, value) => sum + value, 0);
  return known.length === values.length ? String(total) : `${total}（另 ${values.length - known.length} 条未知）`;
}

/** Summarizes available task measurements without treating missing values as zero. */
function measuredTaskSeconds(tasks: LongrunTask[]): string {
  const measured = tasks.map((task) => task.simulationSeconds).filter((value): value is number => value !== undefined);
  if (!measured.length) return '未知';
  const total = measured.reduce((sum, value) => sum + value, 0);
  const missing = tasks.length - measured.length;
  return missing ? `${total.toFixed(1)}（${missing} 个任务未记录）` : total.toFixed(1);
}

/** 按阶段和角色计量，调用时间与同档监测推进分开。本表不把没有审核记录的任务归给管理员。 */
function billingByStage(tasks: LongrunTask[]): string[] {
  const output = ['## 阶段用量', '',
    '仅汇总有记录的调用。缓存是输入的一部分。同一任务的游戏秒只在各角色内去重，两个角色的秒数不能相加。无审核记录的阶段不列审核行。', '',
    '| 阶段 | 角色 | 有记录任务 | 调用 | 输入 | 缓存 | 输出 | 现实毫秒 | 所属任务游戏秒 |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|'];
  for (const stage of new Set(tasks.map(t => t.stage))) {
    const group = tasks.filter(t => t.stage === stage);
    for (const [role, key] of [['助手', 'usage'], ['审核', 'librarianUsage']] as const) {
      const active = group.filter(t => t[key].length > 0);
      if (!active.length) continue;
      const rows = active.flatMap(t => t[key]);
      const totals = (['calls', 'input', 'cached', 'output', 'elapsedMs'] as const).map(k => totalField(rows, k));
      output.push(['', safeCell(stage), role, active.length, ...totals, measuredTaskSeconds(active), ''].join(' | ').trim());
    }
  }
  return output;
}

/** Adds a distinct librarian usage table and totals, without combining assistant calls. */
function appendLibrarianBilling(lines: string[], tasks: LongrunTask[], billing: BillingUsage[]): void {
  lines.push('', '## 图书馆管理员模型用量（librarian）', '',
    '此表只统计独立审核记录（kind=librarian）。最后一列为所属任务的 simulationSeconds，按任务去重。', '',
    '| TASK UUID | 来源行 | input | cached | output | calls | elapsedMs | 任务游戏秒 |',
    '|---|---|---:|---:|---:|---:|---:|---:|');
  for (const task of tasks.filter(t=>t.librarianUsage.length)) {
    const rows = billing.filter((row) => row.source.startsWith(`${task.id}:`));
    if (!rows.length) lines.push(`| \`${task.id}\` | 未记录 | 未知 | 未知 | 未知 | 未知 | 未知 | ${fmt(task.simulationSeconds, 1)} |`);
    for (const row of rows) lines.push(`| \`${task.id}\` | ${safeCell(row.source)} | ${fmt(row.input)} | ${fmt(row.cached)} | ${fmt(row.output)} | ${fmt(row.calls)} | ${fmt(row.elapsedMs)} | ${fmt(task.simulationSeconds, 1)} |`);
  }
  lines.push(`| **总计** | ${billing.length} 条用量记录 | **${totalField(billing, 'input')}** | **${totalField(billing, 'cached')}** | **${totalField(billing, 'output')}** | **${totalField(billing, 'calls')}** | **${totalField(billing, 'elapsedMs')}** | **${measuredTaskSeconds(tasks.filter(t => t.librarianUsage.length))}** |`);
  lines.push('', '## 任务游戏时间（measurement）', '',
    '| TASK UUID | simulationSeconds | 来源 |', '|---|---:|---|');
  for (const task of tasks) {
    const measurementSource = task.simulationSeconds === undefined ? '未知' : `${safeCell(task.helperPath)}（kind=measurement）`;
    lines.push(`| \`${task.id}\` | ${fmt(task.simulationSeconds, 1)} | ${measurementSource} |`);
  }
  lines.push(`| **总计** | **${measuredTaskSeconds(tasks)}** | 按已知值求和，缺失任务单独标出 |`);
}

function render(tasks: LongrunTask[], windows: ProgressWindow[], billing: BillingUsage[], librarianBilling: BillingUsage[]): string {
  const durations = windows.map((window) => window.durationSeconds).filter((value): value is number => value !== undefined);
  const totalGameSeconds = windows.length > 0 && durations.length === windows.length
    ? durations.reduce((sum, value) => sum + value, 0).toFixed(1) : '未知';
  const lines = [
    '# 缺氧长线任务离线索引',
    '',
    `起始任务为 \`${tasks[0]?.id ?? '未知'}\`。本报告只含该 UUID 及之后可匹配的本机任务输出。`,
    '',
    ...billingByStage(tasks),
    '',
    '## 任务',
    '',
    '| 时间 | 阶段 | 任务文件 | TASK UUID | 世界/周期/起始秒 | 助手用量记录 | 证据 |',
    '|---|---|---|---|---|---:|---|',
  ];
  for (const task of tasks) {
    lines.push(`| ${safeCell(task.at)} | ${safeCell(task.stage)} | ${safeCell(task.name)} | \`${task.id}\` | world ${fmt(task.world)}, cycle ${fmt(task.cycle)}, ${fmt(task.timeSeconds, 1)} | ${task.usage.length || '未知'} | ${safeCell(task.outputPath)}、${safeCell(task.helperPath)}${task.errorLogPresent ? '，有 .err 文件' : ''} |`);
  }
  lines.push('', '## 游戏助手模型用量（assistant）', '', '表中列出订阅模型的用量记录，calls 为实际调用次数。游戏推进由另一张表单独汇总。', '',
    '| TASK UUID | 来源行 | input | cached | output | calls | elapsedMs | 游戏秒 |',
    '|---|---|---:|---:|---:|---:|---:|---:|');
  for (const task of tasks) {
    const rows = billing.filter((row) => row.source.startsWith(`${task.id}:`));
    if (!rows.length) lines.push(`| \`${task.id}\` | 未记录 | 未知 | 未知 | 未知 | 未知 | 未知 | ${fmt(task.simulationSeconds, 1)} |`);
    for (const row of rows) lines.push(`| \`${task.id}\` | ${safeCell(row.source)} | ${fmt(row.input)} | ${fmt(row.cached)} | ${fmt(row.output)} | ${fmt(row.calls)} | ${fmt(row.elapsedMs)} | ${fmt(task.simulationSeconds, 1)} |`);
  }
  lines.push(`| **总计** | ${billing.length} 条用量记录 | **${totalField(billing, 'input')}** | **${totalField(billing, 'cached')}** | **${totalField(billing, 'output')}** | **${totalField(billing, 'calls')}** | **${totalField(billing, 'elapsedMs')}** | **${measuredTaskSeconds(tasks)}** |`);
  lines.push('', '## 推进窗口', '', '| 窗口 | 起止游戏秒 | 推进秒 | 人数 | 最低生命 | 最低呼吸 | 最高压力 | 食物起始 → 结束 | 异常 | 收尾核验 | 证据位置 |', '|---|---|---:|---|---:|---:|---:|---|---|---|---|');
  for (const window of windows) {
    lines.push(`| ${safeCell(window.name)} | ${fmt(window.startSeconds, 1)} → ${fmt(window.endSeconds, 1)} | ${fmt(window.durationSeconds, 1)} | ${fmt(window.peopleStart)} → ${fmt(window.peopleEnd)} | ${fmt(window.minHealth, 1)} | ${fmt(window.minBreath, 1)} | ${fmt(window.maxStress, 1)} | ${safeCell(window.foodStart)} → ${safeCell(window.foodEnd)} | ${window.anomalies.length ? safeCell(window.anomalies.join('; ')) : '未检测到阈值异常'} | ${window.endedCleanly ? 'paused=true 且速度恢复' : '未知/未通过'} | ${safeCell(window.path)}（${window.sampleLines} 行） |`);
  }
  lines.push('', `推进窗口累计游戏秒为 ${totalGameSeconds}${totalGameSeconds === '未知' ? '（至少一个窗口缺少起止时间）' : ''}。`);
  lines.push('', '健康阈值仅用于自动标记（生命 <90、呼吸 <20、压力 ≥50）。未写入推进 JSONL 的事件无法由本报告恢复。', '');
  appendLibrarianBilling(lines, tasks, librarianBilling);
  return lines.join('\n');
}

/** Build a private-data-safe report from local .bin outputs only. */
export async function buildLongrunIndex(options: LongrunIndexOptions): Promise<LongrunIndexResult> {
  const root = resolve(options.rootDir);
  const startId = (options.startTaskId ?? LONGRUN_START_TASK).toLowerCase();
  if (!TASK_UUID.test(startId)) throw new Error('起始 TASK UUID 格式无效。');
  const output = resolve(root, options.outputPath);
  if (inside(resolve(root, 'doc'), output)) throw new Error('输出路径不能位于 doc/ 下。');
  const longrunDir = resolve(root, '.bin/longrun');
  const helperDir = options.journalDir ?? resolve(root, '.bin/oni_helper');
  const names = await readdir(longrunDir).catch(() => []);
  const candidates: { path: string; id: string; at: Date; meta: ReturnType<typeof firstLineMeta> }[] = [];
  for (const name of names.filter((entry) => extname(entry).toLowerCase() === '.out')) {
    const path = join(longrunDir, name);
    const line = await firstLine(path);
    const meta = firstLineMeta(line, name);
    if (!meta.id) continue;
    const file = await stat(path);
    candidates.push({ path, id: meta.id, at: file.mtime, meta });
  }
  candidates.sort((a, b) => a.at.getTime() - b.at.getTime() || a.path.localeCompare(b.path));
  const startIndex = candidates.findIndex((entry) => entry.id === startId);
  if (startIndex < 0) throw new Error(`找不到起始任务 ${startId} 的 .out 日志。`);
  const selected = candidates.slice(startIndex);
  const segments = [...(options.segments ?? [])];
  const segmentIndices = segments.map((segment) => selected.findIndex((task) => task.id === segment.fromTaskId.toLowerCase()));
  if (segmentIndices.some((index) => index < 0)) throw new Error('阶段分段引用了起始 UUID 之后不存在的任务。');
  const tasks: LongrunTask[] = [];
  const billing: BillingUsage[] = [];
  const librarianBilling: BillingUsage[] = [];
  for (const [index, entry] of selected.entries()) {
    const outputText = await readFile(entry.path, 'utf8');
    const helperPath = join(helperDir, `${entry.id}.jsonl`);
    let usage = await usageFromHelper(helperPath, entry.id, 'assistant');
    if (!usage.length) usage = usageFromOut(outputText, `${entry.id}:out`);
    billing.push(...usage);
    const librarianUsage = await usageFromHelper(helperPath, entry.id, 'librarian');
    librarianBilling.push(...librarianUsage);
    const simulationSeconds = await simulationSecondsFromHelper(helperPath, entry.id);
    let stage = options.defaultStage ?? '未标注';
    const applicable = segments.map((segment, i) => ({ segment, at: segmentIndices[i] })).filter((item) => item.at <= index).sort((a, b) => b.at - a.at)[0];
    if (applicable) stage = applicable.segment.label;
    const errorPath = entry.path.slice(0, -4) + '.err';
    const errorLogPresent = await stat(errorPath).then(file => file.size > 0).catch(() => false);
    const logMeta = entry.meta;
    tasks.push({
      id: entry.id, name: basename(entry.path, '.out'), at: entry.at.toISOString(),
      cycle: logMeta.cycle, timeSeconds: logMeta.timeSeconds, world: logMeta.world, stage,
      outputPath: relativeEvidence(root, entry.path), helperPath: relativeEvidence(root, helperPath),
      errorLogPresent, usage, librarianUsage, simulationSeconds,
    });
  }
  const monitorNames = names.filter((name) => /^a\d+\.jsonl$/i.test(name)).sort((a, b) => Number(/\d+/.exec(a)?.[0]) - Number(/\d+/.exec(b)?.[0]));
  const windows: ProgressWindow[] = [];
  const startTime = candidates[startIndex].at.getTime();
  for (const name of monitorNames) {
    const path = join(longrunDir, name);
    if ((await stat(path)).mtime.getTime() >= startTime) windows.push(await readWindow(path, root));
  }
  const markdown = render(tasks, windows, billing, librarianBilling);
  await writeFile(output, markdown, { encoding: 'utf8', flag: 'w' });
  return { markdown, tasks, windows, billing, librarianBilling };
}

/** CLI: node --import tsx server/scripts/test/oni_longrun_index.ts --output .bin/longrun/index.md. */
async function main(argv: string[]) {
  const args: Record<string, string[]> = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (!key.startsWith('--')) throw new Error(`无效参数 ${key}`);
    const name = key.slice(2);
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error(`参数 ${key} 需要值`);
    (args[name] ??= []).push(argv[++i]);
  }
  const outputPath = args.output?.[0];
  if (!outputPath) throw new Error('必须指定 --output，输出不会写入 doc/。');
  const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  const segments = (args.segment ?? []).map((value) => {
    const colon = value.indexOf(':');
    if (colon < 1) throw new Error('--segment 格式为 标签:TASK-UUID');
    return { label: value.slice(0, colon), fromTaskId: value.slice(colon + 1) };
  });
  const result = await buildLongrunIndex({ rootDir, journalDir: resolve(DATA_ROOT, 'oni_helper'), outputPath, startTaskId: args.start?.[0], defaultStage: args.stage?.[0], segments });
  console.log(`已写入 ${resolve(rootDir, outputPath)}；任务 ${result.tasks.length} 项，推进窗口 ${result.windows.length} 个，助手用量记录 ${result.billing.length} 条。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  void main(process.argv.slice(2)).catch((error) => { console.error(error instanceof Error ? error.message : '索引生成失败'); process.exitCode = 1; });

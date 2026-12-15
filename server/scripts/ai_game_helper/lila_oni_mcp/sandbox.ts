import { documentGuide } from './documents.js';
import { TaskProgress } from './task_progress.js';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import profile from '../../../config/agents/game_helper/lila_oni_sandbox.json' with { type: 'json' };
import type { AgentRuntime } from '../../../lilanode/server/scripts/agent_tools/index.js';
import type { OniTransport } from './transport.js';
import { OniUsage } from './usage.js';
import { runOniTask } from './agent.js';
import { guardFrom, scopedTransport, type OperationGuard } from './duty_protocol.js';

const MAX_SIDE = 16;
const MAX_ACTIONS = 16;
const POLL_MS = 180;
const POLL_LIMIT = 25;
const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const PNG_END = Buffer.from('0000000049454e44ae426082', 'hex');
const COORD = z.int().nonnegative();
const POINT = { world: COORD.max(254), x: COORD, y: COORD };
const SIDE = z.int().min(1).max(MAX_SIDE);
const AREA = z.strictObject({ ...POINT, width: SIDE, height: SIDE });
const ACTION = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('sandbox_paint'), args: AREA.extend({
    element: z.enum(['Oxygen','CarbonDioxide','Water','SandStone']),
    massKg: z.number().min(0.001).max(2000), temperatureK: z.number().min(250).max(350),
  }) }),
  z.strictObject({ action: z.literal('sandbox_build'), args: z.strictObject({
    ...POINT, prefab: z.enum(['Ladder','Tile','StorageLocker']),
  }) }),
  z.strictObject({ action: z.literal('sandbox_debris'), args: z.strictObject({
    ...POINT, element: z.enum(['SandStone','Cuprite','Algae','Dirt']), massKg: z.number().min(0.001).max(2000),
  }) }),
]);
const PLAN = z.strictObject({ actions: z.array(ACTION).min(1).max(MAX_ACTIONS) });
const VERDICT = z.strictObject({ verified: z.boolean(), summary: z.string().min(1) });
const CELLS = z.object({ items: z.array(z.object({
  x: COORD, y: COORD, world: COORD, visible: z.literal(true), element: z.string(),
  massKg: z.number(), temperatureK: z.number(), foundation: z.boolean(),
})) });
const LAYERS = z.object({ items: z.array(z.object({
  x: COORD, y: COORD, world: COORD, visible: z.literal(true),
  layers: z.record(z.string(), z.object({ prefab: z.string(), id: z.int() })),
})) });
const STATE = z.object({ session:z.string().min(1), enabled: z.literal(true), writable: z.literal(true), paused: z.literal(true), world: COORD });
const QUERY = z.object({ok: z.literal(true), results: z.array(z.object({data:z.unknown()}))});
const RECEIPT = z.object({ ok: z.literal(true), results: z.tuple([z.object({result: z.record(z.string(), z.unknown())})]) });

/** 本地实验入口。普通管理页面和游戏消息均不能选择这个配置。 */
interface Experiment {
  /** 宿主明确授权布置，并独立授权普通策略任务。 */
  control: boolean;
  /** 宿主指定一块无建筑、无实体的试验区域。 */
  area: z.infer<typeof AREA>;
  /** 仅用于布置的任务。 */
  setup: string;
  /** 单独指定肉眼可识别的验收条件。精确物性和格数由宿主逐项回读。 */
  visualCheck: string;
  /** 可选的正常游戏阶段任务。 */
  strategy?: string;
  /** 支持图片输入的模型工厂。 */
  runtime: () => Promise<AgentRuntime>;
  /** 主动取消或超时。 */
  signal: AbortSignal;
  /** 服务端固定连接。 */
  transport: Pick<OniTransport, 'call' | 'status' | 'capture' | 'assist'> & Partial<Pick<OniTransport, 'taskStatus'>>;
  /** 宿主保存阶段证据。 */
  record: (data: object) => void | Promise<void>;
}

/** 在任何写入之前验证整份计划，包括覆盖区域和多格建筑。 */
export function validateSetupPlan(input: unknown, area: Experiment['area']) {
  const { actions } = PLAN.parse(input);
  const painted = new Set<string>();
  const objects = new Set<string>();
  for (const step of actions) {
    const { x, y, world } = step.args;
    const paint = step.action === 'sandbox_paint';
    const width = paint ? step.args.width : 1;
    const height = paint ? step.args.height : step.action === 'sandbox_build' && step.args.prefab === 'StorageLocker' ? 2 : 1;
    if (world !== area.world || x < area.x || y < area.y || x + width > area.x + area.width || y + height > area.y + area.height)
      throw new Error('布置操作超出授权区域');
    if (paint && objects.size) throw new Error('须先绘制环境再放置对象');
    for (let i = x; i < x + width; i++) for (let j = y; j < y + height; j++) {
      const key = i + ',' + j;
      const used = paint ? painted : objects;
      if (used.has(key)) throw new Error('同层布局重叠');
      used.add(key);
    }
  }
  return actions;
}

/** 等待游戏帧末异步生成的完整 PNG。只接受 MOD 的固定目录与随机文件名。 */
async function screenshot(path: string, signal: AbortSignal) {
  const local = process.env.LOCALAPPDATA;
  if (!local || dirname(resolve(path)) !== resolve(local, 'Lila.OniMcp')
    || !/^screenshot-\d{8}-\d{6}-\d{3}-[a-f0-9]{32}\.png$/.test(basename(path))) throw new Error('游戏截图路径无效');
  for (let i = 0; i < POLL_LIMIT; i++) {
    await wait(POLL_MS, undefined, {signal});
    const bytes = await readFile(path, { signal }).catch(() => undefined);
    if (bytes?.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) && bytes.subarray(-PNG_END.length).equals(PNG_END)) return bytes;
  }
  throw new Error('未收到完整的游戏截图');
}

/** 解析单轮结构化决策，拒绝附带解释的非 JSON 结果。 */
function decision(text: string) {
  return JSON.parse(text.trim().replace(/^```(?:json)?\s*|```$/gi, ''));
}

/** 仅本地实验脚本调用。规划、执行、只读验收和普通游戏使用独立权限。 */
export async function runOniExperiment(task: Experiment) {
  if (task.control !== true || profile.allowSandboxSetup !== true || !task.setup.trim() || !task.visualCheck.trim()) throw new Error('未授权沙盒布置');
  const { transport, signal, record } = task;
  const area = AREA.parse(task.area);
  const {world, ...rect} = area;
  let session: string | undefined;
  let guard: OperationGuard | undefined;
  const guardedTransport = () => scopedTransport(transport, guard);
  const usage = new OniUsage();
  const options = {abortSignal: signal, onEvent: (type: string, data: object) => usage.observe(type, data)};

  /** 任何分组失败都不接受部分数据。 */
  async function read(...queries: object[]) {
    signal.throwIfAborted();
    const reply = await transport.call('oni_query', {queries}, signal);
    if (!reply.ok) throw new Error('实验现场读取失败');
    return QUERY.parse(reply.data).results.map(row => row.data);
  }

  /** 开模前和下发每个动作前都重新验证暂停状态、活动世界与存档资格。 */
  async function check() {
    const status = await transport.status(signal);
    if (status.state !== 'playing' || !status.paused) throw new Error('需要已暂停的游戏存档');
    const stateNow = await transport.assist({}, signal);
    if (!stateNow.paused || !stateNow.saveId || stateNow.world !== world) throw new Error('无法确认实验档身份、暂停状态或活动世界');
    const live = guardFrom(stateNow);
    if (!guard) guard = live;
    else if (guard.session !== live.session || guard.saveId !== live.saveId || guard.world !== live.world || guard.playerEpoch !== live.playerEpoch)
      throw new Error('读档、世界或玩家控制状态已改变，废弃原实验指令');
    const [raw] = await read({group:'sandbox'});
    const state = STATE.safeParse(raw);
    if (!state.success || state.data.world !== world) throw new Error('沙盒未启用、未暂停或活动世界已改变');
    session ??= state.data.session;
    if (session !== state.data.session) throw new Error('存档已切换，废弃原布置计划');
  }

  /** 避免覆盖已有设施、物品、工单或角色。 */
  async function inspect() {
    const [raw, entities] = await read({group:'cells', ...rect}, {group:'layers', ...rect});
    const cells = CELLS.parse(raw).items;
    const layers = LAYERS.parse(entities).items;
    if (cells.length !== rect.width * rect.height || layers.length !== cells.length ||
      cells.some(c => c.world !== world || c.foundation) || layers.some(c => c.world !== world || Object.keys(c.layers).length))
      throw new Error('实验区必须已探索且没有地基、实体或工单');
    return cells.map(c => [c.x, c.y, c.element]);
  }

  /** 每个写请求只发一次，超时或回执异常时不自动重试。 */
  async function write(action: string, args: object) {
    await check();
    signal.throwIfAborted();
    if (action.startsWith('sandbox_')) args = {...args, session};
    const requestId = randomUUID();
    await record({kind:'tool-call',requestId,action,args});
    const reply = await guardedTransport().call('oni_execute', {requestId, actions:[{action,args}]}, signal);
    await record({kind:'tool-result',requestId,...reply});
    if (!reply.ok) throw new Error('布置受阻，请检查已提交的操作。');
    return RECEIPT.parse(reply.data).results[0].result;
  }

  /** 模拟队列和实体注册可能晚一帧，仅轮询读取，绝不重发动作。 */
  async function verify(step: z.infer<typeof ACTION>, result: Record<string,unknown>) {
    const {x,y} = step.args;
    for (let i = 0; i < POLL_LIMIT; i++) {
      await wait(POLL_MS, undefined, {signal});
      if (step.action === 'sandbox_paint') {
        const { width, height, element, massKg, temperatureK } = step.args;
        const [raw] = await read({group:'cells',x,y,width,height});
        const cells = CELLS.parse(raw).items;
        if (cells.length === width*height && cells.every(c => c.world === world && c.element === element &&
          Math.abs(c.massKg - massKg) < 0.001 && Math.abs(c.temperatureK - temperatureK) < 0.01)) return;
      } else if (step.action === 'sandbox_build') {
        const [raw] = await read({group:'facility',world,x,y});
        if (z.object({complete:z.literal(true),prefab:z.literal(step.args.prefab)}).safeParse(raw).success) return;
      } else {
        const [raw] = await read({group:'layers',x,y});
        const item = LAYERS.parse(raw).items[0]?.layers.Pickupables;
        if (item && item.id === result.id && item.prefab === step.args.element) return;
      }
    }
    throw new Error('布置操作回读不符，已停止后续操作。');
  }

  await check();
  const progress = new TaskProgress(transport);
  try {
    await progress.start('正在规划沙盒实验');
    const initial = await inspect();
    const runtime = await task.runtime();
    if (!runtime.supportsInputPng) throw new Error('实验验收需要支持截图输入的模型');
    const planner = await runtime.createSession({
      id: profile.id, name: profile.name, instructions: [documentGuide(), ...profile.instructions].join('\n'), tools:{}, maxSteps:1,
    });
    const response = await planner.generate(JSON.stringify({area, cellsXYElement:initial, setup:task.setup}), options);
    await record({kind:'decision',text:response.text,usage:usage.snapshot()});
    const input = decision(response.text);
    if (Array.isArray(input?.actions) && !input.actions.length)
      throw new Error('实验助手未提出布置操作。' + String(input.reason ?? ''));
    const actions = validateSetupPlan(input, area);
    await record({kind:'setup',area,setup:task.setup,actions,usage:usage.snapshot()});
    await check();
    if (JSON.stringify(initial) !== JSON.stringify(await inspect())) throw new Error('规划期间实验区已改变');
    await progress.set('正在布置沙盒实验区');
    for (const step of actions) {
      const args = step.action === 'sandbox_build' ? {...step.args,materials:['SandStone']} : step.args;
      const result = await write(step.action,args);
      await verify(step, result);
    }
    const zoom = Math.max(4, Math.ceil(Math.max(rect.width / 2, rect.height) * 0.75) + 1);
    await write('camera',{x:rect.x + Math.floor(rect.width/2),y:rect.y + Math.floor(rect.height/2),zoom});
    await wait(1000,undefined,{signal});
    await check();
    await progress.set('正在核对实验截图');
    const path = await transport.capture(signal);
    const inputPng = await screenshot(path,signal);
    await check();
    await record({kind:'capture',path,visualCheck:task.visualCheck});
    const reviewer = await runtime.createSession({
      id:profile.id + '_review',name:'实验截图验收',instructions:documentGuide() + "\n" + profile.verification,tools:{},maxSteps:1,
    });
    const reviewUsage = new OniUsage();
    const inspection = await reviewer.generate(task.visualCheck,{
      abortSignal:signal, inputPng, onEvent:(type,data)=>reviewUsage.observe(type,data),
    });
    const verdict = VERDICT.parse(decision(inspection.text));
    const report = {path,actions,verdict,reviewUsage:reviewUsage.snapshot()};
    await check();
    await record({kind:'review',...report});
    if (!verdict.verified) throw new Error('截图未通过验收。' + verdict.summary);
    if (!task.strategy?.trim()) return report;
    // 新任务重新装配普通工具，不转交临时配置或布置函数。
    const strategy = await runOniTask({
      control: true, prompt: task.strategy, signal, transport: guardedTransport(), runtime: task.runtime, record, emit: () => {},
    });
    await record({kind:'strategy',strategy});
    return {...report,strategy};
  } finally {
    await progress.end();
  }
}

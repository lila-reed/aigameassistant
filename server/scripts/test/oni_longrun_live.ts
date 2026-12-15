/** 独立长线测试宿主。复用服务器的任务、记忆与审核链，网站不导入本机订阅。 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { SHIFT_VIEW } from '../ai_game_helper/lila_oni_mcp/colony_shift.js';
import { TaskBaseline } from '../ai_game_helper/lila_oni_mcp/baseline.js';
import { guardFrom, scopedTransport } from '../ai_game_helper/lila_oni_mcp/duty_protocol.js';
import { OniJournal } from '../ai_game_helper/lila_oni_mcp/journal.js';
import { TaskMemory, ReviewQueue } from '../ai_game_helper/lila_oni_mcp/memory.js';
import { MemoryShelf, SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { DATA_ROOT } from '../../lilanode/server/scripts/utility/data_paths.js';
import { recentFoodPoints, crewTrail, TRAIL, STOCK_TRACE, compareStock, siteProbes, pathProbe, METER_TRACE, meterTrace } from './oni_longrun_trends.js';

const MODEL = 'gpt-6.1-terra';
const OWNER = 1;
const TIMEOUT_MS = 300_000;
const ROOT = resolve('.bin/longrun');
const LOCK = resolve(ROOT, 'task.lock');
const REQUEST = z.strictObject({
  saveId: z.string().regex(/^[a-f0-9]{32}$/), session: z.string().min(1), world: z.int().nonnegative(),
  prompt: z.string().trim().min(1), control: z.boolean(), shift: SHIFT_VIEW.optional(),
  trail:TRAIL.optional(),stockTrace:STOCK_TRACE.optional(),meterTrace:METER_TRACE.optional(),
  compareSurvey: z.strictObject({task:z.uuid(), x:z.int().nonnegative(), y:z.int().nonnegative(),
    width:z.int().min(1).max(16), height:z.int().min(1).max(10)}).optional(),
});

/** 只摘取同一会话、相同世界里先前任务的选区地形及原生订单，不转交自由文本。 */
async function comparison(request:z.infer<typeof REQUEST>, game:OniTransport, now:number) {
  const box=request.compareSurvey;
  if(!box) return;
  const log=(await readFile(resolve(DATA_ROOT,'oni_helper',box.task+'.jsonl'),'utf8')).trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const start=log.find(v=>v.kind==='baseline')?.start;
  if(log.some(v=>v.taskId!==box.task)||!start||start.saveId!==request.saveId||start.session!==request.session||
    start.timeline?.world!==request.world||!(start.timeline.timeSeconds<now)||start.sandbox!==false||
    !log.some(v=>v.kind==='end'&&v.paused&&v.same)) throw Error('历史任务与当前时间线不匹配');
  const crop=(data:any)=>{
    if(data?.world!==request.world||data.leftX>box.x||data.rightX<box.x+box.width-1) return;
    const rows:string[]=[];
    for(let y=box.y+box.height-1;y>=box.y;y--){
      const row=data.rows?.find((r:string)=>r.startsWith(y+' '))?.split(' ')[1]?.slice(box.x-data.leftX,box.x-data.leftX+box.width);
      if(!row||row.length!==box.width||!/^[.?BHRCS#~=!+]+$/.test(row)) return;
      rows.push(row);
    }
    return rows;
  };
  const results=log.filter(v=>v.kind==='tool-result'&&v.ok);
  const before=results.filter(v=>v.method==='oni_query').flatMap(v=>v.result.results??[]).filter(v=>v.group==='survey')
    .map(v=>crop(v.data)).find(Boolean);
  const orders=results.filter(v=>v.method==='oni_execute'&&v.result.ok).flatMap(v=>v.result.actions??[])
    .filter(v=>v.args?.world===request.world&&v.args.x>=box.x&&v.args.x<box.x+box.width&&v.args.y>=box.y&&v.args.y<box.y+box.height)
    .map(v=>[v.action,v.args.prefab,v.args.x,v.args.y]).slice(0,12);
  /** 两次均覆盖整个选区才报告分行氧气与二氧化碳质量，不从已知格外推。 */
  const air=(data:any)=>{
    const totals:number[][]=[];
    for(let y=box.y;y<box.y+box.height;y++){
      const cells=data?.items?.filter((c:any)=>c.world===request.world&&c.visible&&c.y===y&&
        c.x>=box.x&&c.x<box.x+box.width&&Number.isFinite(c.massKg));
      if(!cells||cells.length!==box.width||new Set(cells.map((c:any)=>c.x)).size!==box.width) return;
      const grams=(element:string)=>Math.round(cells.reduce((n:number,c:any)=>n+(c.element===element?c.massKg:0),0)*1000);
      totals.push([y,grams('Oxygen'),grams('CarbonDioxide')]);
    }
    return totals;
  };
  const oldAir=results.filter(v=>v.method==='oni_query').flatMap(v=>v.result.results??[]).filter(v=>v.group==='cells')
    .map(v=>air(v.data)).find(Boolean);
  const live=await game.call('oni_query',{queries:[{group:'survey',x:box.x+Math.floor(box.width/2),y:box.y+Math.floor(box.height/2),
    width:box.width,height:box.height},...(oldAir?[{group:'cells',x:box.x,y:box.y,width:box.width,height:box.height}]:[])]});
  const after=live.ok?crop((live.data as any).results?.[0]?.data):undefined;
  if(!before||!after) throw Error('历史或当前选区覆盖不完整');
  const newAir=oldAir&&air((live.data as any).results?.[1]?.data);
  const pair={...box,beforeAt:start.timeline.timeSeconds,afterAt:now,before,orders,after,legend:'由上到下，左下角(x,y)，+挖掘未完，=地板，H梯子，.气体，S沙'};
  const prior=siteProbes(log,request.world,box);
  // 对照实际下单的最先两个建筑，分别查询建成状态和原先相邻站位，不能把预检当作施工结果。
  const sites=prior.sites.filter(s=>orders.some((o:unknown[])=>o[0]==='build'&&o[1]===s.prefab&&o[2]===s.x&&o[3]===s.y));
  if(sites.length){
    const queries=[...sites.map(({x,y})=>({group:'facility',world:request.world,x,y})),
      ...prior.paths.map(({x,y})=>({group:'navigation',world:request.world,x,y}))];
    const check=await game.call('oni_query',{queries});
    const items=check.ok?(check.data as any).results:undefined;
    const reading=z.object({prefab:z.string().regex(/^[a-z0-9_]+$/i),complete:z.boolean(),operational:z.boolean().optional(),
      reachable:z.boolean().optional(),intakeDepth:z.number().optional(),waterKg:z.number().nonnegative().optional()});
    if(items?.length===queries.length){
      const confirmed=sites.map(({x,y},i)=>{
        const row=items[i], result=reading.safeParse(row.data);
        return row.group==='facility'&&result.success?{x,y,...result.data}:null;
      });
      const paths=prior.paths.map(({x,y},i)=>pathProbe(items[i+sites.length]?.data,request.world,x,y));
      const withChecks={...pair,preflight:{sites,paths:prior.paths},now:{confirmed,paths}};
      if(JSON.stringify(withChecks).length<=1400)return withChecks;
    }
  }
  const withAir={...pair,airRows:'快照[y,氧气克,二氧化碳克]，同期有其他工况，不能断定因果',oldAir,newAir};
  return newAir&&JSON.stringify(withAir).length<=1400?withAir:pair;
}

/** 所有模拟等待由外部监测器处理，保持助手工作时暂停。 */
async function main() {
  const accountId = process.env.ONI_TEST_ACCOUNT;
  if (!accountId || !process.argv[2]) throw Error('请显式指定本机订阅账户和请求文件');
  const request = REQUEST.parse(JSON.parse((await readFile(process.argv[2], 'utf8')).replace(/^\uFEFF/, '')));
  const game = new OniTransport();
  const start = await game.memoryContext();
  const state = await game.assist();
  if (!start.paused || start.sandbox || start.saveId !== request.saveId || start.session !== request.session ||
      start.timeline?.world !== request.world || state.session !== request.session || state.saveId !== request.saveId ||
      state.world !== request.world || !state.paused || state.online || state.mode !== 'standby' || state.offer ||
      state.emergencyPaused) throw Error('需要指定的暂停生存档，无占用和紧急事故');
  await mkdir(ROOT, { recursive: true });
  const lock = await open(LOCK, 'wx');
  const id = randomUUID();
  console.log('TASK', id, MODEL, start.timeline);
  const journal = new OniJournal(id, game);
  const baseline = new TaskBaseline(journal);
  const queue = new ReviewQueue();
  const usage = new OniUsage();
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let db: ReturnType<typeof getSqliteManager> | undefined;
  try {
    await lock.writeFile(JSON.stringify({ pid: process.pid, id }));
    initializeSqliteManager(resolve(ROOT, 'colony.sqlite'));
    db = getSqliteManager();
    const shelf = new MemoryShelf({ ...start, owner: OWNER }, new SharedLibrary(), getOniStore(db).memory, id, MODEL);
    const runtime = () => createCodexRuntime({ accountId, model: MODEL });
    const memory = new TaskMemory(shelf, queue, async () => baseline.runtime('librarian', runtime()),
      game, request.prompt, false, (e) => journal.write(e), (text) => console.log('MEMORY', text), MODEL);
    const scoped = scopedTransport(game, guardFrom(state));
    if([request.trail,request.compareSurvey,request.stockTrace,request.meterTrace].filter(Boolean).length>1)throw Error('单次只附一组实测证据');
    const readTask=async(task:string)=>(await readFile(resolve(DATA_ROOT,'oni_helper',task+'.jsonl'),'utf8')).trim().split(/\r?\n/).map(v=>JSON.parse(v));
    const pair=request.meterTrace?await meterTrace(ROOT,request,start.timeline.timeSeconds,request.meterTrace):
      request.stockTrace?compareStock([await readTask(request.stockTrace.before),await readTask(request.stockTrace.after)],
      request,start.timeline.timeSeconds,request.stockTrace):request.trail?await crewTrail(ROOT,request,start.timeline.timeSeconds,request.trail):
      await comparison(request,game,start.timeline.timeSeconds);
    const food=await recentFoodPoints(ROOT,request,start.timeline.timeSeconds);
    if(food.length) await journal.write({kind:'food-trend',points:food});
    if(pair) {
      await journal.write({kind:request.meterTrace?'meter-trace':request.stockTrace?'storage-comparison':request.trail?('itemId' in request.trail?'item-trail':'crew-trail'):'survey-comparison',pair});
      memory.compareSurveys(pair);
    }
    await journal.write({ kind: 'user', model: MODEL, librarian: MODEL, text: request.prompt, control: request.control });
    await baseline.begin(start);
    await journal.watch();
    const result = await runOniTask({
      prompt: request.prompt+(pair?'\n宿主核验的同档观测 '+JSON.stringify(pair):'')+
        (food.length?'\n同一会话历次窗口末 [游戏秒,人口,当前世界可见千卡] '+JSON.stringify(food)+
          '。含采集与收获，也可能有不可达或不能直接食用的食材。该数据仅是背景，不增加本次调查项目。':''),
      control: request.control, signal, usage, shift:request.shift,
      transport: {
        ...scoped,
        async call(name, args, abort) {
          if (['oni_work', 'oni_watch', 'oni_unwatch', 'oni_record', 'oni_send_message', 'oni_alert'].includes(name) ||
              (name === 'oni_execute' && (args.actions as {action:string}[]).some((a) =>
                ['save', 'resume', 'speed', 'pause'].includes(a.action)))) return { ok:false, data:'模拟、保存和通知由监督宿主管理' };
          return scoped.call(name, args, abort);
        },
      },
      runtime: async () => baseline.runtime('assistant', runtime()), openMemory: async () => memory,
      record: (entry) => journal.write(entry), playerUpdates: () => journal.playerUpdates(),
      emit(event) {
        if (['error','call'].includes(event.kind)) console.log(event.title, event.detail?.slice(0, 500));
      },
    });
    await journal.write({ kind: 'assistant', ...result, usage: usage.snapshot() });
    console.log('RESULT', result, usage.snapshot());
    if (result.blocked) process.exitCode = 1;
  } finally {
    try {
      await queue.drain();
      await baseline.finish(game, signal);
      const end = await game.assist();
      await journal.finish({ kind: 'end', paused: end.paused, same: end.session === start.session });
      if (journal.failed || !end.paused || end.session !== start.session) throw Error('日志或暂停核验失败');
    } finally {
      db?.close();
      await lock.close();
      await unlink(LOCK);
    }
  }
}
void main();

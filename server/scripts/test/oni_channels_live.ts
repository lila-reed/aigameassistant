import { SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { DeveloperCli } from '../ai_game_helper/lila_oni_mcp/developer_cli.js';
/** Opt-in real Terra + HTTP + MOD test with disposable users. No model is registered on the website. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ONI_API } from '../../resources/scripts/common/oni_helper/oni_helper_protocol.js';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { isChatGptLoggedIn } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { OniHelper } from '../ai_game_helper/lila_oni_mcp/service.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const SAVE = process.env.ONI_CHANNEL_SAVE;
const MODEL = 'gpt-6.1-terra';
test('Terra 训练派单、咨询与开发者收件', { skip: !ACCOUNT || !SAVE, timeout: 210_000 }, async t => {
  assert.ok(ACCOUNT && await isChatGptLoggedIn(ACCOUNT));
  const game = new OniTransport();
  const before = await game.memoryContext();
  assert.ok(before?.paused && before.sandbox && before.saveId === SAVE);
  const directory = mkdtempSync(join(tmpdir(), 'oni-channels-'));
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  const state=await game.assist();
  assert.ok(state.mode==='standby' && !state.online && state.session===before.session);
  // 本测试平台没有持久库，禁止代替正式平台确认旧消息迁移。
  const developer=new DeveloperCli(game);
  const cancel=new AbortController();
  const monitor=developer.listen({session:before.session,timeoutMs:210_000},cancel.signal).catch(error=>{
    if(!cancel.signal.aborted)throw error;
  });
  const service = new OniHelper({
    platform:args=>game.platform({...args,migrated:false}),
    assist:game.assist.bind(game),
    training:async()=>({enabled:false,delivered:false}),
    status: game.status.bind(game),
    memoryContext: game.memoryContext.bind(game),
    call: async (method, args, signal) => {
      if(method!=='oni_events') console.log(method,args.channel??'');
      if(method==='oni_send_message') {
        assert.equal(args.session,before.session);
        if(args.guard) assert.equal((args.guard as {training?:boolean}).training,true);
      }
      else assert.ok(['oni_events','oni_messages','oni_query','oni_get_status','oni_history','oni_catalog','oni_watches'].includes(method), method);
      return game.call(method,args,signal);
    },
  }, {
    listModels: async () => [{ id: MODEL, label: MODEL, requestModel: MODEL }],
    createRuntime: async () => createCodexRuntime({accountId: ACCOUNT, model: MODEL}),
  }, directory,new SharedLibrary(join(directory,'library'),true),undefined);
  const server = createServer(async (req,res) => {
    const response=await service.handle(req,new URL(req.url!, 'http://localhost'));
    res.writeHead(response.statusCode,response.headers).end(response.body);
  });
  t.after(async () => {
    await service.stop();
    cancel.abort();
    await monitor;
    if((await game.memoryContext())?.session===before.session)
      await game.platform({session:before.session,saveId:SAVE,mode:'standby',ai:false,developer:false,migrated:false});
    server.close();
    server.closeAllConnections();
    db.close();
    rmSync(directory,{recursive:true,force:true});
  });
  await once(server.listen(0,'127.0.0.1'),'listening');
  const address=server.address();
  assert.ok(address && typeof address!=='string');
  const port=address.port;
  /** Exercise loopback endpoints without a login credential. */
  async function api(path:string, data?:object) {
    const r=await fetch('http://127.0.0.1:'+port+ONI_API.root+path,{
      headers:{'Content-Type':'application/json'},
      method:data?'POST':'GET', body:data && JSON.stringify(data),
    });
    assert.ok(r.ok, path+' '+r.status);
    return r.json();
  }

  const session=before.session;
  const box=new DeveloperCli(game);
  const note='信道联调 · 开发者请核对助手回读。';
  await api('/messages',{channel:'player-dev',session,text:note});
  assert.equal((await box.list()).messages.at(-1)?.text,note);
  await box.send({channel:'group',session,text:'信道联调 · 开发者已就绪，仅读取数据。'});
  const ready=await api('/platform',{session,saveId:SAVE,model:MODEL,librarian:MODEL});
  assert.ok(ready.ai&&ready.developer);
  await api('/platform',{saveId:SAVE,mode:'training'});
  const prompt='理论问答，只读联调。本题无需新建或修改草稿。请讲解如何估算当前资源还能维持多久，并据此决定何时升级相关产业链；明确指出需要哪些库存、消耗速率和升级成本数据。题目刻意未提供某项参数，请指出缺少什么并在 player-ai 私聊向玩家提问。不要编造数值，也不要检索或提交知识候选；本轮通过前仅自查并汇报回答依据与尚缺信息。';
  const {id}=await api('/run',{model:MODEL,prompt,dispatch:{session,type:'theory',wait:true,developer:'等待助手报告后独立核对周期、暂停及人数。'}});
  const waiting=await api('/state');
  assert.ok(!waiting.busy && waiting.dispatchLocked && waiting.lessons[0].phase==='waiting');
  const start=await api('/assessment',{id,revision:waiting.lessons[0].revision,op:'retry',
    text:'测试讲解。当前时刻的瞬时发电功率不足以推断未来总发电量。请用自己的话说明原因，并在结尾汇报知识自查。',model:MODEL,session});
  console.log('task',id);
  const entry=await box.wait({session,taskId:id,timeoutMs:10000});
  assert.equal(entry.messages[0]?.kind,'feedback');
  const reports=await box.wait({session,taskId:id,after:entry.messages[0].id,timeoutMs:170_000});
  console.log(JSON.stringify(reports));
  const {messages}=await api('/messages');
  const rows=messages.filter((m:{taskId?:string})=>m.taskId===id);
  console.log(rows.map((m:{channel:string;text:string})=>[m.channel,m.text]));
  assert.equal(rows[0].kind,'assignment');
  assert.equal(rows.at(-1).kind,'report');
  assert.ok(rows.some((m:{channel:string})=>m.channel==='ai-dev'));
  assert.ok(rows.some((m:{channel:string})=>m.channel==='player-ai'));
  const after=await game.memoryContext();
  assert.ok(after?.paused && after.session===session);
  let snapshot=await api('/state?task='+start.id);
  for(let i=0;i<40 && snapshot.busy;i++){
    await new Promise(resolve=>setTimeout(resolve,100));
    snapshot=await api('/state?task='+start.id);
  }
  const {task,lessons}=snapshot;
  assert.equal(lessons[0].phase,'review');
  await api('/assessment',{id,op:'abort',revision:lessons[0].revision,text:'隔离联调完成，本测试不代表正式玩家验收。',developerAction:'exit'});
  const decision=await box.wait({session,taskId:id,after:reports.messages.at(-1)?.id,timeoutMs:10000});
  assert.equal(decision.developerAction?.decision,'stopped');
  assert.match(decision.developerAction?.nextStep??'',/总结/);
  assert.equal((await api('/state')).dispatchLocked,false);
  console.log(task.phase,task.usage,task.events.filter((e:{kind:string})=>['call','error'].includes(e.kind))
    .map((e:{title:string})=>e.title));
  assert.equal(task.phase,'done');
  assert.match(task.text,/自查|缺少|参数/);
  assert.ok(!task.events.some((e:{kind:string;title:string})=>e.kind==='call' && e.title==='oni_report'),
    '训练任务获玩家通过前不得调用 oni_report');
});

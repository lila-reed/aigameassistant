/** 本地订阅实测。先运行 range_live.mjs，提问读自当前游戏，不向正式网站注册模型。 */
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
import { SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { OniHelper } from '../ai_game_helper/lila_oni_mcp/service.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const SAVE = process.env.ONI_RANGE_SAVE;
const MODEL = 'gpt-6.1-terra';
test('Terra 独立识别三个区域，并验证草稿续接与游戏消息', { skip: !ACCOUNT || !SAVE, timeout: 630_000 }, async t => {
  assert.ok(ACCOUNT && await isChatGptLoggedIn(ACCOUNT));
  const game = new OniTransport();
  const before = await game.memoryContext();
  assert.ok(before?.paused && before.sandbox && before.saveId === SAVE && before.timeline?.world===0);
  assert.equal((await game.assist()).online,false);
  const directory = mkdtempSync(join(tmpdir(), 'oni-plans-'));
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  const codes = ['131,214:137,217','126,207:129,209','104,213:115,221'].map(xy=>'ONI1['+SAVE+'/0/'+xy+']');
  const samples = (await game.call('oni_messages',{})).data as { messages:{source:string,id:string,text:string}[] };
  const sent:string[]=[];
  const autoReplies:string[]=[];
  const auto = process.env.ONI_RANGE_REPLY==='1';
  let replyEnabled=false;
  const service = new OniHelper({
    assist: game.assist.bind(game),
    training: async () => { throw new Error('未授权训练反馈'); },
    status: game.status.bind(game),
    memoryContext: game.memoryContext.bind(game),
    call: async (method, args, signal) => {
      if (method==='oni_send_message' && args.id && typeof args.text==='string') {
        assert.equal(args.session,before.session);
        if (auto && !replyEnabled && args.sender==='assistant' && args.text.endsWith(codes[autoReplies.length]))
          autoReplies.push(args.text);
      } else if (replyEnabled && method==='oni_send_message' && !sent.length && typeof args.text==='string'
        && args.text.includes(codes[2]) && args.text.length<=500) {
        const live=await game.memoryContext();
        assert.ok(live.session===before.session && live.paused);
        sent.push(args.text);
      } else assert.ok(['oni_events','oni_messages','oni_query'].includes(method), method);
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
    server.close();
    server.closeAllConnections();
    db.close();
    rmSync(directory,{recursive:true,force:true});
  });
  await once(server.listen(0,'127.0.0.1'),'listening');
  const address=server.address();
  assert.ok(address && typeof address!=='string');
  const port=address.port;
  /** 通过固定本地用户运行独立任务，无需登录凭据。 */
  async function api(path:string, data?:object) {
    const r=await fetch('http://127.0.0.1:'+port+ONI_API.root+path,{
      headers:{'Content-Type':'application/json'},
      method:data?'POST':'GET', body:data && JSON.stringify(data),
    });
    assert.ok(r.ok, path+' '+r.status);
    return r.json();
  }
  /** 仅返回游戏助手最终回复及工具回执。 */
  async function run(input:object) {
    const start=Date.now();
    const {id}=await api('/run',{model:MODEL,...input});
    for(;;) {
      const {task,busy,conversation}=await api('/state?task='+id);
      if(!busy){
        const calls=task.events.filter((e:{kind:string})=>e.kind==='call').map((e:{title:string})=>e.title);
        console.log(task.phase,task.text,calls,Date.now()-start,task.usage);
        if(task.phase!=='done') console.log(task.events.filter((e:{kind:string})=>e.kind==='call').map((e:{detail:string})=>e.detail));
        assert.equal(task.phase,'done',JSON.stringify(task.events.filter((e:{kind:string})=>e.kind==='error')));
        assert.equal(task.reviews.length+task.pending,0);
        return {text:task.text,calls,events:task.events,channel:conversation[0]?.channel};
      }
      await new Promise(resolve=>setTimeout(resolve,500));
    }
  }
  const expect=[/种植|农业|农场|农作物|作物/,/宿舍|休息|睡眠|床位|卧室/,/电解|制氧/];
  if(process.env.ONI_RANGE_ONLY_DRAFT!=='1') for (const [index,code] of codes.entries()) {
    const question=samples.messages.findLast(m=>m.source==='game' && m.text.endsWith(code));
    assert.ok(question);
    const result=await run({messageId:question.id,rangeReplySession:auto?before.session:undefined});
    if (auto) {
      const history=(await game.call('oni_messages',{})).data as typeof samples;
      const latest=history.messages.at(-1);
      assert.ok(latest?.source==='external' && latest.text===autoReplies[index]);
      console.log('区域回信',latest.id);
    }
    assert.equal(result.channel,'player-ai');
    assert.deepEqual(result.calls,['oni_range']);
    assert.match(result.text,expect[index]);
    assert.ok(result.text.includes(code));
  }
  if(process.env.ONI_RANGE_DRAFT==='1') {
    const first=await run({chat:true,prompt:'请读 '+codes[2]+' 的现场数据，制定一份宏观规划草稿，目标是安全保障供氧。用 oni_draft 保存为 oxygen，并为它保存一条尚未核实的关键局部问题，编号 gas_check，附区域码。不写知识库，不动游戏。'});
    assert.ok(first.calls.includes('oni_range') && first.calls.includes('oni_draft'));
    replyEnabled=true;
    const next=await run({control:true,prompt:'请续接本档供氧草稿。读取上次记录的局部问题，核对现场，用 oni_range make 生成该问题引用的同一范围，再用 oni_send_message 将区域码和一句核查建议发到游戏，不超过 180 字。仅授权发送这一条消息，禁止其它游戏操作，不写知识库。'});
    assert.ok(next.events.some((e:{title:string,detail:string})=>e.title.startsWith('本档未完') && e.detail.includes('gas_check')));
    for(const key of ['oni_draft','oni_range','oni_send_message']) assert.ok(next.calls.includes(key));
    assert.equal(sent.length,1);
    const receipt=(await game.call('oni_messages',{})).data as typeof samples;
    const row=receipt.messages.findLast(m=>m.text===sent[0]?.trim());
    assert.ok(row?.source==='external' && row.text===sent[0].trim());
    console.log('游戏回信',row.id,row.text);
  }
  const after=await game.memoryContext();
  assert.ok(after.paused && after.session===before.session);
});

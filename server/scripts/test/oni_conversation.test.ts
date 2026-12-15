import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {SqliteDatabase} from '../../lilanode/server/scripts/sqlite/connection_types.js';
import {OniChannelStore} from '../ai_game_helper/lila_oni_mcp/sqlite/oni_channel_store.js';
import type {AgentContext,AgentRuntime} from '../../lilanode/server/scripts/agent_tools/common/runtime.js';
import {conversationRuntime} from '../ai_game_helper/lila_oni_mcp/conversation.js';

const DB=createRequire(import.meta.url)('better-sqlite3') as new(path:string)=>SqliteDatabase;
const identity={owner:1,saveId:'A',model:'model1',mode:'training',channel:'player-ai',solo:true};
const main={id:'main',name:'main',instructions:'',resumeConversation:true};

test('同档双人训练重启后续用主线程，未同步长消息无截断，历史只补一次',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'oni-chat-'));
  const path=join(dir,'chat.sqlite');
  let db=new DB(path);
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  let store=new OniChannelStore(db);
  store.initialize();
  const prompts:string[]=[];
  const runtime:AgentRuntime={async createSession(){return {async generate(prompt){
    prompts.push(prompt);
    return {text:'已收到'};
  }};}};
  const first:AgentContext={phase:'running'};
  const a=conversationRuntime(runtime,first,store,identity,'先考虑整体');
  assert.equal(first.continuity!.load(),undefined);
  first.continuity!.save('sdk-id');
  await (await a.createSession(main)).generate('工具协议不进备份');
  assert.doesNotMatch(JSON.stringify(first),/sdk-id|continuity/);
  db.close();
  db=new DB(path);
  store=new OniChannelStore(db);
  store.initialize();
  const utc=new Date().toISOString();
  store.ingest('A',[...Array.from({length:125},(_,i)=>({utc,id:String(i),text:'问题'+i+'-'+ '字'.repeat(550)+'末尾'})),
    {utc,id:'private',channel:'player-dev',text:'不应看到'},
    {utc,id:'now',text:'本轮消息'}]);
  const next:AgentContext={phase:'running'};
  const b=conversationRuntime(runtime,next,store,{...identity,channel:'dispatch'},'再看局部','now');
  assert.equal(next.continuity!.load(),'sdk-id');
  await (await b.createSession(main)).generate('继续');
  assert.match(prompts[1],/问题0-字{550}末尾/);
  assert.match(prompts[1],/问题124-/);
  assert.doesNotMatch(prompts[1],/不应看到|本轮消息|先考虑整体/);
  next.continuity!.save('sdk-id');
  const third:AgentContext={phase:'running'};
  await (await conversationRuntime(runtime,third,store,identity,'检查').createSession(main)).generate('检查');
  assert.equal(prompts[2],'检查');
  const backup=third.continuity!.fallback!();
  assert.match(backup,/先考虑整体/);
  assert.match(backup,/再看局部/);
  assert.doesNotMatch(backup,/工具协议/);
  const shared:AgentContext={phase:'running'};
  conversationRuntime(runtime,shared,store,{...identity,owner:2},'继续');
  assert.equal(shared.continuity!.load(),'sdk-id');
  for(const change of [{solo:false},{channel:'group'},{mode:'assist'},{model:'model2'},{saveId:'B'}]){
    const other:AgentContext={phase:'running'};
    conversationRuntime(runtime,other,store,{...identity,...change},'新');
    assert.equal(other.continuity!.load(),undefined);
    assert.doesNotMatch(other.continuity!.fallback!(),/先考虑整体/);
  }
  store.reset();
  assert.equal(store.conversation(third.continuity!.scope),undefined);
  assert.deepEqual(store.conversationTurns(third.continuity!.scope),[]);
});

test('不支持恢复线程的运行时收到完整问答，独立单步工具不会混入',async t=>{
  const db=new DB(':memory:');
  t.after(()=>db.close());
  const store=new OniChannelStore(db);
  store.initialize();
  const runtime:AgentRuntime={async createSession(){return {async generate(prompt){return {text:prompt.endsWith('最后')?prompt:'回复'};}};}};
  for(let i=0;i<20;i++){
    const wrapped=conversationRuntime(runtime,undefined,store,identity,'第'+i+'轮');
    await (await wrapped.createSession(main)).generate('提示');
  }
  const wrapped=conversationRuntime(runtime,undefined,store,identity,'最后');
  assert.equal((await (await wrapped.createSession({...main,resumeConversation:false})).generate('最后')).text,'最后');
  const result=await (await wrapped.createSession(main)).generate('最后');
  assert.match(result.text,/第0轮.*第19轮/);
  assert.doesNotMatch(result.text,/提示/);
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DocumentLibrary } from '../ai_game_helper/lila_oni_mcp/documents.js';
import type { ReflectionDecision } from '../ai_game_helper/lila_oni_mcp/reflection.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import {ChannelPlatform} from '../ai_game_helper/lila_oni_mcp/platform.js';
import type {ChannelMessage} from '../ai_game_helper/lila_oni_mcp/channels.js';
import type {AgentRuntime} from '../../lilanode/server/scripts/agent_tools/index.js';

/** 模拟 MOD 身份和候选变化，使用真实 SQLite 消息分区和平台心跳。 */
test('新建游戏助手允许单次重抽，新档延续私聊，旧档保留原设置且不混入新建消息',async t=>{
  initializeSqliteManager(':memory:');
  const db=getSqliteManager(),store=getOniStore(db).channels;
  const binding={op:'connect' as const,model:'main',librarian:'review',screener:'screen',searchLimit:0};
  let phase='menu',bootId='boot',saveId='first',session='a',newColony=true;
  let requests=0;
  const replay:ChannelMessage[]=[];
  const platform=new ChannelPlatform(store,{
    async call(name){
      if(name==='oni_get_status')return {ok:phase==='playing',data:{phase,bootId,saveId,session,newColony}};
      assert.equal(name,'oni_messages');
      return {ok:true,data:{platformVersion:1,saveId,session,chatRevision:1,messages:[]}};
    },
    async setup(name,args){
      if(name==='oni_new_game'){
        assert.deepEqual(args,{difficulty:'survival',draft:true,world:'terra'});
        phase='draft';
      } else if(args.op==='reroll')requests++;
      else if(args.op==='accept')phase='loading';
      return {ok:true,data:{ready:true,revision:requests?'v2':'v1',screen:{candidates:[]}}};
    },
    async platform(args){
      if(args.messages)replay.push(...args.messages as ChannelMessage[]);
      return {session,saveId,chatRevision:1,mode:args.mode};
    },
  },async()=>true,()=>false,()=>{throw Error('历史不应唤醒');});
  t.after(async()=>{await platform.stop();db.close();});
  /** 模拟宿主独占一轮，检查临时会话的身份、候选版本和迁移。 */
  async function discuss(owner:number,session:string,prompt:string,allow:boolean,name:string,create:()=>Promise<AgentRuntime>){
    const lobby=platform.opening(owner,session);
    assert.ok(lobby);
    await lobby.check();
    lobby.append('player',prompt);
    lobby.running=lobby.answer(name,create,{prompt,calls:Number(allow),timeoutSeconds:60,signal:AbortSignal.timeout(5000),
      usage:new OniUsage(),emit:()=>{},output:()=>{}}).then(text=>{lobby.append('assistant',text);})
      .finally(()=>{lobby.running=undefined;});
  }
  const runtime:AgentRuntime={async createSession(definition,bindings){
    if(phase==='draft')assert.ok(definition.instructions.length>0);
    assert.ok(!definition.tools?.oni_new_game&&!definition.tools?.accept);
    return {async generate(input){
      const messages=bindings!.handlers!.oni_messages;
      const page=await messages({argumentsJson:'{}'}) as {messages:unknown[]};
      assert.ok(Array.isArray(page.messages));
      await assert.rejects(async()=>messages({argumentsJson:'{"channel":"player-dev"}'}));
      const reroll=bindings!.handlers!.setup_reroll;
      if(definition.tools?.setup_reroll){
        assert.match(String(input),/怎么选/);
        await reroll({revision:'v0',slot:1});
        await reroll({revision:'v1',slot:1});
        await reroll({revision:'v1',slot:1});
      }else await reroll({revision:'v1',slot:1});
      return {text:'开局回复'};
    }};
  }};
  await assert.rejects(platform.setup(1,{...binding,mode:'takeover'}),/建设中/);
  await platform.setup(1,{...binding,mode:'training'});
  assert.equal(platform.state()?.mode,'training');
  const key=platform.state()!.saveId;
  // 开局训练也必须先读目标原文，生成待确认的版本，不能直接改写或继续重抽。
  const directory=mkdtempSync(join(tmpdir(),'oni-opening-study-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const docs=new DocumentLibrary(directory);
  const base={title:'开局',keywords:['选人'],summary:'选人目标',text:'原文'};
  const {id}=docs.change({action:'create',...base});
  const decisions:ReflectionDecision[]=[];
  await platform.opening(1,key)!.answer('玩家',async()=>({
    async createSession(definition,bindings){
      assert.ok(definition.tools?.oni_document_draft);
      assert.ok(!definition.tools?.setup_reroll && !definition.tools?.oni_report && !definition.tools?.oni_search);
      return {async generate(){
        const handlers=bindings!.handlers!;
        const update={...base,id,text:'修订全文'};
        assert.equal((await handlers.oni_document_draft(update) as {ok:boolean}).ok,false);
        await handlers.oni_documents({op:'read',id});
        assert.equal((await handlers.oni_document_draft(update) as {ok:boolean}).ok,true);
        return {text:'等玩家确认'};
      }};
    },
  }),{prompt:'整理选人经验',calls:0,signal:AbortSignal.timeout(5000),timeoutSeconds:60,usage:new OniUsage(),
    emit:()=>{},output:()=>{},studyLibrary:docs,reflect:decision=>decisions.push(decision)});
  assert.equal(decisions.length,1);
  assert.equal(decisions[0].op,'draft');
  assert.equal(docs.read(id).text,'原文');
  await assert.rejects(platform.change(2,{saveId:key,mode:'assist'}));
  assert.equal(platform.state()?.mode,'training');
  await assert.rejects(platform.change(1,{saveId:key,mode:'takeover'}),/建设中/);
  await platform.setup(1,{op:'start',session:key,difficulty:'survival'});
  await platform.poll();
  await assert.rejects(discuss(2,key,'无权',true,'B',async()=>runtime));
  const gate=Promise.withResolvers<void>();
  await discuss(1,key,'怎么选',false,'A',async()=>{await gate.promise;return runtime;});
  await assert.rejects(platform.change(1,{saveId:key,mode:'standby'}),/等待/);
  gate.resolve();
  await wait(0);
  assert.equal(requests,0);
  await discuss(1,key,'重抽第二人',true,'A',async()=>runtime);
  await platform.opening(1,key)?.running;
  assert.equal(requests,1);
  await platform.poll();
  await assert.rejects(platform.setup(1,{op:'accept',session:key,revision:'old'}));
  await platform.setup(1,{op:'accept',session:key,revision:'v2'});
  await platform.poll();
  assert.ok(platform.state()?.newGame);
  const lesson={id:crypto.randomUUID(),owner:1,saveId:key,prompt:'继续练习',created:Date.now(),developer:'',
    type:'practice' as const,revision:0,phase:'waiting' as const,rounds:0};
  getOniStore(db).lessons.write(lesson);
  phase='playing';
  await platform.poll();
  assert.equal(getOniStore(db).lessons.current()?.saveId,saveId);
  assert.equal(getOniStore(db).lessons.recent(1,saveId)[0].id,lesson.id);
  getOniStore(db).lessons.write({...getOniStore(db).lessons.current()!,phase:'aborted'});
  assert.deepEqual(replay.map(row=>row.text),['怎么选','开局回复','重抽第二人','开局回复']);
  assert.equal(store.recent(key).length,0);
  assert.equal(store.settings(saveId)?.listener?.model,'main');
  assert.equal(platform.state()?.session,session);
  assert.equal(platform.state()?.mode,'training');
  assert.equal(store.settings(saveId)?.developerParticipation,false);
  assert.equal(store.settings(saveId)?.searchLimit,0);
  await assert.rejects(discuss(1,key,'旧会话',true,'A',async()=>runtime));
  phase='menu';
  await platform.setup(1,binding);
  const other=platform.state()!.saveId;
  await discuss(1,other,'不应混入',false,'A',async()=>runtime);
  await wait(0);
  phase='playing';newColony=false;session='b';
  await platform.poll();
  assert.match(platform.notice!.text,/加载了旧存档/);
  assert.equal(store.recent(saveId).length,4);
  assert.equal(platform.state()?.session,'b');
  phase='menu';
  await platform.setup(1,binding);
  bootId='other';
  await platform.poll();
  assert.ok(!platform.state()?.newGame);
  assert.match(platform.notice!.text,/重新启动/);
});

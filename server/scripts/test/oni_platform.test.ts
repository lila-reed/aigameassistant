import {test} from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { getOniStore, initializeSqliteManager,getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { OniChannelStore } from '../ai_game_helper/lila_oni_mcp/sqlite/oni_channel_store.js';
import { ChannelPlatform, incoming, PLATFORM_CHANGE } from '../ai_game_helper/lila_oni_mcp/platform.js';
import type {ChannelMessage} from '../ai_game_helper/lila_oni_mcp/channels.js';

const REQUIRE=createRequire(import.meta.url);
const DB=REQUIRE('better-sqlite3') as new(path:string)=>SqliteDatabase;

/** 独立保存每个信道，热窗口回灌时不触发模型。 */
test('平台分档迁移、消息分页、模式冲突和掉线重连',async(t)=>{
  initializeSqliteManager(':memory:');
  const db=getSqliteManager(), store=getOniStore(db).channels;
  const rows:ChannelMessage[]=Array.from({length:125},(_,i)=>({
    id:randomUUID().replaceAll('-',''),sender:'player',source:'game',channel:'player-ai',text:String(i),
    utc:new Date(1000+i).toISOString(),
  }));
  rows.unshift({...rows[0],id:'other',channel:'player-dev'});
  assert.equal(store.ingest('a',rows).length,126);
  assert.equal(store.ingest('a',rows).length,0);
  assert.equal(store.recent('a').length,101);
  assert.equal(store.older('a',store.recent('a')[1].id).length,25);
  assert.equal(store.older('b',rows[88].id).length,0);
  assert.deepEqual(store.recent('b'),[]);
  const sent:unknown[]=[],woken:string[]=[],alerts:string[]=[];
  let busy=false;
  let session='1',saveId='a',chatRevision=0,offline=false,developer=false;
  let messages:ChannelMessage[]=[];
  let request:{mode:string;id:string}|undefined;
  const platform=new ChannelPlatform(store,{
    async call(method,args){
      if(offline)throw Error('offline');
      if(method==='oni_alert') alerts.push(String((args as {text:string}).text));
      return {ok:true,data:{session,saveId,platformVersion:1,messages,chatRevision}};
    },
    async platform(args){
      if(offline||args.session!==session||args.saveId!==saveId)throw Error('offline');
      sent.push(args.mode);
      if(args.messages){
        const batch=args.messages as ChannelMessage[];
        assert.ok(batch.length<=12);
        messages.push(...batch);
        chatRevision++;
      }
      if(request?.id===args.ack)request=undefined;
      return {session,saveId,mode:args.mode,chatRevision,request};
    }
  },async()=>true,()=>developer,(_,__,message)=>{woken.push(message.id);return true;},()=>busy);
  t.after(async()=>{await platform.stop();db.close();});
  await platform.poll();
  assert.equal(messages.length,101);
  assert.deepEqual(woken,[]);
  assert.equal(platform.state()?.mode,'standby');
  assert.equal(platform.state()?.developerParticipation,true);
  request={mode:'assist',id:'id'};
  await platform.poll();
  assert.equal(request,undefined);
  assert.equal(store.settings('a')?.mode,'assist');
  await platform.change(1,{session,saveId,model:'model',librarian:'review'});
  assert.equal(platform.state()?.screener,undefined);
  assert.equal(alerts.length,1);
  await assert.rejects(platform.change(1,{session,saveId,model:'other',librarian:'review',screener:'screen'}),/断开当前连接/);
  await platform.change(1,{saveId,disconnect:true});
  await platform.change(1,{session,saveId,model:'model',librarian:'review',screener:'screen'});
  assert.equal(platform.state()?.screener,'screen');
  await assert.rejects(platform.change(1,{session,saveId,model:'model',librarian:'review'}),/断开当前连接/);
  await assert.rejects(platform.change(1,{saveId,mode:'training'}),/开发者/);
  await platform.change(1,{saveId,developerParticipation:false});
  assert.equal(platform.state()?.developerParticipation,false);
  assert.equal(store.settings('a')?.developerParticipation,false);
  const openLesson={id:'open-lesson',owner:1,saveId:'a',prompt:'practice',developer:'',
    type:'practice' as const,phase:'waiting' as const,revision:0,created:Date.now(),rounds:0};
  getOniStore(db).lessons.write(openLesson);
  await assert.rejects(platform.change(1,{saveId,mode:'training'}),/课时尚未结束/);
  await assert.rejects(platform.change(1,{saveId,developerParticipation:true}),/课时尚未结束/);
  getOniStore(db).lessons.write({...openLesson,phase:'approved',revision:1});
  request={mode:'training',id:'training-request'};
  await platform.poll();
  assert.equal(request,undefined);
  assert.equal(platform.state()?.mode,'training');
  messages.push({...rows[1],id:'dev-only',channel:'ai-dev',sender:'developer'});
  chatRevision++;
  await platform.poll();
  assert.deepEqual(woken,[]);
  messages=[];
  chatRevision++;
  await platform.poll();
  busy=true;
  await assert.rejects(platform.change(1,{saveId,mode:'standby'}),/会话尚未结束/);
  request={mode:'takeover',id:'blocked'};
  await platform.poll();
  assert.equal(platform.state()?.mode,'training');
  assert.equal(request,undefined);
  busy=false;
  await assert.rejects(platform.change(1,{saveId,mode:'takeover'}),/建设中/);
  messages.push({...rows[1],id:'wake'},{...rows[1],id:'ignore',sender:'assistant'});
  chatRevision++;
  await platform.poll();
  await platform.poll();
  assert.deepEqual(woken,['wake']);
  offline=true;
  await platform.poll();
  assert.equal(platform.state()?.online,false);
  await platform.change(1,{saveId,mode:'standby'});
  request={mode:'takeover',id:'stale'};
  offline=false;
  await platform.poll();
  assert.equal(sent.at(-1),'standby');
  assert.equal(request,undefined);
  session='2';saveId='b';messages=[];chatRevision=0;
  await platform.poll();await platform.poll();
  assert.deepEqual(messages,[]);
  assert.equal(platform.state()?.connected,false);
  session='3';saveId='a';
  await platform.poll();await platform.poll();
  assert.equal(messages.length,101);
  assert.deepEqual(woken,['wake']);
  assert.equal(platform.state()?.connected,true);
  await platform.change(1,{saveId,searchLimit:0});
  assert.equal(platform.state()?.searchLimit,0);
  assert.equal(store.settings('a')?.searchLimit,0);
  assert.equal(PLATFORM_CHANGE.safeParse({saveId,searchLimit:17}).success,false);
  assert.equal(PLATFORM_CHANGE.safeParse({saveId,searchLimit:null}).success,true);
  await platform.change(1,{saveId,searchLimit:null});
  assert.equal(platform.state()?.searchLimit,undefined);
  assert.equal(store.settings('a')?.searchLimit,undefined);
  assert.equal(PLATFORM_CHANGE.safeParse({saveId,preferSearch:true}).success,true);
  assert.equal(PLATFORM_CHANGE.safeParse({saveId,preferSearch:'yes'}).success,false);
  await platform.change(1,{saveId,preferSearch:true});
  assert.equal(platform.state()?.preferSearch,true);
  assert.equal(store.settings('a')?.preferSearch,true);
  await platform.change(1,{saveId,preferSearch:false});
  assert.equal(platform.state()?.preferSearch,false);
  assert.equal(store.settings('a')?.preferSearch,false);
});

test('开局连接和 options 应用搜索偏好，省略时保留原值并随新档迁移',async t=>{
  const db=new DB(':memory:');
  db.exec('CREATE TABLE oni_lessons(saveId TEXT,body TEXT)');
  const store=new OniChannelStore(db);
  store.initialize();
  const platform=new ChannelPlatform(store,{
    async call(method){
      if(method==='oni_get_status')return {ok:true,data:{phase:'menu',bootId:'boot'}};
      return {ok:true,data:{}};
    },
    async platform(){return {session:'session',saveId:'saved',mode:'standby',chatRevision:0};},
    async setup(){return {ok:true,data:{}};},
  },async()=>true,()=>false,()=>false);
  t.after(async()=>{await platform.stop();db.close();});

  await platform.setup(5,{op:'connect',model:'model',librarian:'review',preferSearch:true});
  const opening=platform.state()!;
  assert.equal(opening.newGame,true);
  assert.equal(opening.preferSearch,true);
  await platform.setup(5,{op:'options',session:opening.session!,screener:'screen',searchLimit:2});
  assert.equal(platform.state()?.preferSearch,true,'旧调用省略 preferSearch 时保留现值');
  await platform.setup(5,{op:'options',session:opening.session!,screener:'screen',searchLimit:2,preferSearch:false});
  assert.equal(platform.state()?.preferSearch,false);
  await platform.setup(5,{op:'options',session:opening.session!,screener:'screen',searchLimit:2,preferSearch:true});
  assert.equal(platform.state()?.preferSearch,true);

  const lobby=platform.opening(5,opening.session)!;
  store.adoptNewGame(lobby.id,'saved-search',lobby.listener,lobby.mode,lobby.searchLimit,lobby.preferSearch);
  assert.equal(store.settings('saved-search')?.preferSearch,true);

  await platform.setup(5,{op:'disconnect',session:opening.session!});
  await platform.setup(5,{op:'connect',model:'model',librarian:'review'});
  assert.equal(platform.state()?.preferSearch,false,'新开局默认关闭');
});

test('只唤醒发给助手的新对话，不消费命令、已关联任务、其他私聊或助手自己的回信',()=>{
  const player={id:'1',text:'你好',sender:'player' as const};
  assert.ok(incoming(player));
  assert.ok(incoming({...player,channel:'ai-dev',sender:'developer'}));
  assert.ok(incoming({...player,channel:'group'}));
  assert.ok(!incoming({...player,channel:'player-dev'}));
  assert.ok(!incoming({...player,taskId:'accepted'}));
  assert.ok(!incoming({...player,text:'/停止值守'}));
  assert.ok(!incoming({...player,sender:'assistant'}));
  assert.ok(!incoming({...player,channel:'dispatch',kind:'assignment'}));
});

test('旧持久化模式回到待机并且不可再写回',()=>{
  const raw=new DB(':memory:');
  const store=new OniChannelStore(raw);
  try {
    raw.exec("CREATE TABLE oni_platform(saveId TEXT PRIMARY KEY,mode TEXT NOT NULL,listener TEXT,touched INTEGER NOT NULL,developerParticipation INTEGER NOT NULL)");
    raw.prepare("INSERT INTO oni_platform(saveId,mode,listener,touched,developerParticipation) VALUES('old-training','training',NULL,1,1)").run();
    store.initialize();
    assert.equal(store.settings('old-training')?.mode,'training');
    assert.equal(store.settings('old-training')?.searchLimit,undefined);
    assert.equal(store.settings('old-training')?.preferSearch,false);
    raw.prepare("INSERT INTO oni_platform(saveId,mode,listener,touched,developerParticipation,searchLimit) VALUES('legacy','takeover',NULL,1,1,NULL)").run();
    assert.equal(store.settings('legacy')?.mode,'standby');
    assert.equal((raw.prepare("SELECT mode FROM oni_platform WHERE saveId='legacy'").get() as {mode:string}).mode,'standby');
    store.put({saveId:'old-training',mode:'training',developerParticipation:false,searchLimit:16});
    assert.equal(store.settings('old-training')?.mode,'training');
    assert.equal(store.settings('old-training')?.searchLimit,16);
    assert.equal(store.settings('old-training')?.preferSearch,false);
  } finally { raw.close(); }
});

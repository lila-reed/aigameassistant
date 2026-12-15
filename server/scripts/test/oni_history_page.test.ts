import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import type {SqliteDatabase} from '../../lilanode/server/scripts/sqlite/connection_types.js';
import {OniChannelStore} from '../ai_game_helper/lila_oni_mcp/sqlite/oni_channel_store.js';
import type {ChannelMessage} from '../ai_game_helper/lila_oni_mcp/sqlite/oni_types.js';

const REQUIRE=createRequire(import.meta.url);
const DB=REQUIRE('better-sqlite3') as new(path:string)=>SqliteDatabase;

test('历史分页只返回当前存档的允许信道和对话种类，nextBefore 可无遗漏回翻',()=>{
  const db=new DB(':memory:');
  const store=new OniChannelStore(db);
  store.initialize();
  try {
    const messages:ChannelMessage[]=Array.from({length:11},(_,i)=>({
      id:`message-${i}`,utc:new Date(1000+i).toISOString(),channel:'player-ai',sender:i%2?'assistant':'player',
      kind:i===4?'report':i===7?'feedback':'chat',text:`正文 ${i}`,
    }));
    messages.push({id:'private',utc:new Date(1012).toISOString(),channel:'player-dev',sender:'developer',kind:'chat',text:'不应出现'});
    messages.push({id:'tool',utc:new Date(1013).toISOString(),channel:'player-ai',sender:'assistant',kind:'tool' as ChannelMessage['kind'],text:'不应出现'});
    store.ingest('save-a',messages);
    store.ingest('save-a',[{id:'legacy',utc:new Date(500).toISOString(),text:'早期记录',channel:'group'}]);
    assert.equal(store.historyPage('save-a',{channels:['group'],limit:1}).messages[0].id,'legacy');
    assert.deepEqual(store.historyPage('save-a',{channels:['group'],limit:1,solo:true}).messages,[]);
    assert.deepEqual(store.lessonDiscussion('save-a',1006,true),['正文 6','正文 8','正文 10']);
    store.ingest('save-b',[{...messages[0],id:'other-save',text:'另一个存档'}]);

    const seen:ChannelMessage[]=[];
    let page=store.historyPage('save-a',{channels:['player-ai','player-dev'],limit:3});
    while(true) {
      seen.unshift(...page.messages);
      if(!page.hasMore)break;
      assert.ok(page.nextBefore);
      page=store.historyPage('save-a',{channels:['player-ai','player-dev'],before:page.nextBefore,limit:3});
    }
    assert.deepEqual(seen.map(row=>row.id),messages.slice(0,11).map(row=>row.id));
    assert.equal(new Set(seen.map(row=>row.id)).size,seen.length);
    assert.throws(()=>store.historyPage('save-a',{channels:['player-ai'],before:'other-save',limit:3}),/游标/);
    assert.throws(()=>store.historyPage('save-a',{channels:['player-dev'],before:'private',limit:3}),/游标/);
    assert.deepEqual(store.historyPage('save-b',{channels:['player-ai'],limit:10}).messages.map(row=>row.id),['other-save']);
  } finally {
    db.close();
  }
});

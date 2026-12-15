import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {test} from 'node:test';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { OniStore } from '../ai_game_helper/lila_oni_mcp/sqlite/oni_store.js';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const REQUIRE=createRequire(import.meta.url);
const DATABASE_CONSTRUCTOR=REQUIRE('better-sqlite3') as new(path:string)=>SqliteDatabase;

test('ONI extension shares all data, removes only player-layer knowledge, and ignores account deletion',()=>{
  const db=new DATABASE_CONSTRUCTOR(':memory:');
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1),(2)');
  const ownerA={id:1}, ownerB={id:2};
  const store=new OniStore(db);
  store.initialize();
  const channels=store.channels;
  const memory=store.memory;
  const lesson={id:'lesson-test',owner:ownerA.id,saveId:'save-test',prompt:'test',developer:'test',
    type:'theory' as const,phase:'waiting' as const,revision:0,created:1,rounds:0,context:''};

  memory.put(ownerA.id,lesson.saveId,'memory-test','{"layer":"save","text":"test"}');
  memory.put(ownerA.id,'','empty-scope-retained','{"text":"other empty-scope data"}');
  memory.hit(ownerA.id,lesson.saveId,'memory-test','task-test',1,'{"hit":true}');
  memory.addPendingReview(ownerA.id,'review-test','fingerprint-test','{"proposal":true}');
  channels.setContextLimit(ownerA.id,'model-test',20);
  store.duty.bind({owner:ownerA.id,saveId:lesson.saveId,model:'model-test',librarian:'librarian-test',checkpoint:'{}'});
  store.duty.putGoal(ownerA.id,lesson.saveId,{id:'goal-test',text:'test',priority:1,state:'ready',note:'',updated:1});
  store.lessons.write(lesson);
  memory.appendHistory(ownerA.id,lesson.saveId,'memory-test','{"audit":true}');

  assert.deepEqual(memory.list(ownerB.id,lesson.saveId),[
    '{"text":"other empty-scope data"}',
    '{"layer":"save","text":"test"}',
  ]);
  assert.equal(memory.read(ownerB.id,lesson.saveId,'memory-test'),'{"layer":"save","text":"test"}');
  assert.equal(memory.hits(ownerB.id,lesson.saveId).length,1);
  assert.equal(memory.pendingReviews(ownerB.id).length,1);
  assert.equal(channels.contextLimit(ownerB.id,'model-test'),20);
  assert.equal(store.duty.binding()?.owner,1);
  assert.equal(store.duty.goals(ownerB.id,lesson.saveId).length,1);
  assert.equal(store.lessons.current()?.owner,1);
  assert.equal(store.lessons.journalEvents(lesson.id).length,1);

  db.prepare('DELETE FROM users WHERE id=?').run(ownerA.id);
  assert.equal(memory.read(ownerB.id,lesson.saveId,'memory-test'),'{"layer":"save","text":"test"}');
  assert.equal(memory.history(ownerB.id,lesson.saveId,'memory-test').length,1);
  assert.equal(memory.hits(ownerB.id,lesson.saveId).length,1);
  assert.equal(memory.pendingReviews(ownerB.id).length,1);
  assert.equal(channels.contextLimit(ownerB.id,'model-test'),20);
  assert.ok(store.duty.binding());
  assert.equal(store.lessons.current()?.id,lesson.id);

  // 重建旧分区，包含同一存档卡的两个版本和需清理的历史命中。
  db.prepare('INSERT INTO oni_memory_hits(owner_id,save_id,memory_id,task_id,version,payload) VALUES(?,?,?,?,?,?)')
    .run(2,lesson.saveId,'player-history','old-task',1,'{}');
  db.prepare('DELETE FROM oni_schema_migrations WHERE migration_id=?').run('shared_account_data_v1');
  db.prepare('INSERT INTO oni_memory(owner_id,save_id,memory_id,payload) VALUES(2,?,?,?)')
    .run(lesson.saveId,'memory-test','{"layer":"save","text":"newer shared copy"}');
  db.prepare('INSERT INTO oni_memory(owner_id,save_id,memory_id,payload) VALUES(2,?,?,?)')
    .run('','player-history','{"layer":"player","text":"personalized"}');
  db.prepare('INSERT INTO oni_memory_history(owner_id,save_id,memory_id,payload) VALUES(2,?,?,?)')
    .run('','player-history','{"layer":"player","after":{"layer":"player","text":"private"}}');
  db.prepare('INSERT INTO oni_memory_history(owner_id,save_id,memory_id,payload) VALUES(2,?,?,?)')
    .run('','foundation-history','{"layer":"foundation","after":{"layer":"foundation","text":"public"}}');
  db.prepare('INSERT INTO oni_memory_history(owner_id,save_id,memory_id,payload) VALUES(2,?,?,?)')
    .run('','practice-history','{"layer":"practice","after":{"layer":"practice","text":"public"}}');
  db.prepare('INSERT INTO oni_memory_reviews(id,owner_id,fingerprint,payload,status,created_at) VALUES(?,?,?,?,?,?)')
    .run('player-review',2,'player-fingerprint','{"content":{"layer":"player","text":"private"}}','approved','2026-01-01');
  db.prepare('INSERT INTO oni_platform(saveId,mode,listener,touched) VALUES(?,?,?,?)')
    .run('save-listener','assist','{"owner":42,"model":"m","librarian":"l"}',1);
  store.initialize();
  assert.equal(memory.read(ownerB.id,lesson.saveId,'memory-test'),'{"layer":"save","text":"newer shared copy","summaryModel":"gpt-6.1-terra"}');
  assert.deepEqual(memory.hits(ownerB.id,lesson.saveId).map(row=>row.id),['memory-test']);
  assert.equal(memory.list(ownerB.id,'').some(value=>value.includes('"layer":"player"')),false);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM oni_memory_history WHERE memory_id=?').get('player-history') as {n:number}).n,0);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM oni_memory_history WHERE memory_id=?').get('foundation-history') as {n:number}).n,1);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM oni_memory_history WHERE memory_id=?').get('practice-history') as {n:number}).n,1);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM oni_memory_reviews WHERE id=?').get('player-review') as {n:number}).n,0);
  assert.equal(memory.pendingReviews(ownerB.id).length,1);
  assert.equal(store.lessons.journalEvents(lesson.id).length,1);
  for(const {name} of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'oni_%'").all() as {name:string}[])
    assert.deepEqual(db.prepare(`PRAGMA foreign_key_list(${name})`).all(),[],`${name} has no foreign key`);
  const listener=db.prepare('SELECT listener FROM oni_platform WHERE saveId=?').get('save-listener') as {listener:string};
  assert.deepEqual(JSON.parse(listener.listener),
    {owner:1,model:'m',librarian:'l'});
  assert.equal(memory.list(ownerB.id,'').includes('{"text":"other empty-scope data"}'),true);

  store.reset();
  store.initialize();
  assert.deepEqual(store.memory.hits(ownerB.id,lesson.saveId),[]);
  assert.deepEqual(store.memory.list(ownerB.id,lesson.saveId),[]);
  db.close();
});

test('ONI extension registration leaves the shared manager unchanged',()=>{
  initializeSqliteManager(':memory:');
  const manager=getSqliteManager();
  assert.equal(Object.hasOwn(manager,'oniMemory'),false);
  getOniStore(manager).memory.put(7,'','pref','{"v":1}');
  assert.deepEqual(getOniStore(manager).memory.list(7,''),['{"v":1}']);
  manager.close();
});

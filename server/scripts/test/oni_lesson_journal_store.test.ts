import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test,after,beforeEach} from 'node:test';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import type {Lesson} from '../ai_game_helper/lila_oni_mcp/sqlite/oni_lesson_store.js';

/** Build an isolated lesson fixture with valid defaults. */
function makeLesson(overrides:Partial<Lesson>={}):Lesson {
  return {id:randomUUID(),owner:7,saveId:'save-a',phase:'waiting',created:Date.now(),revision:0,rounds:0,
    type:'practice',prompt:'prompt',developer:'developer instructions',...overrides};
}

initializeSqliteManager(':memory:');
const db=getSqliteManager(),store=getOniStore(db).lessons;
after(()=>db.close());
beforeEach(()=>store.reset());

test('lesson journal records compact lifecycle events and indexes each run once',()=>{
  const firstRun=randomUUID(),secondRun=randomUUID();
  store.write(makeLesson({runId:firstRun,phase:'running',rounds:1}));
  let lesson=store.current()!;
  assert.equal(store.journalRuns(lesson.id).length,1);
  assert.equal(store.journalRuns(lesson.id)[0].runId,firstRun);
  assert.equal(store.registerRun(lesson,firstRun).round,1);

  const feedback={id:randomUUID(),taskId:lesson.id,channel:'dispatch' as const,sender:'player' as const,
    source:'game' as const,kind:'feedback' as const,utc:new Date().toISOString(),text:'Please continue'};
  store.write({...lesson,phase:'review',result:'round result'},feedback);
  lesson=store.current(lesson.id)!;
  store.write({...lesson,phase:'running',runId:secondRun,rounds:2});
  lesson=store.current(lesson.id)!;
  store.write({...lesson,phase:'aborted'});

  const events=store.journalEvents(lesson.id);
  assert.deepEqual(events.map(event=>event.kind),['started','run-start','assessment','continued','run-start','aborted']);
  assert.equal(events[1].runId,firstRun);
  assert.equal(events[4].runId,secondRun);
  assert.equal((events[2].message as {text:string}).text,'Please continue');
  assert.equal(store.journalRuns(lesson.id).length,2);
  assert.equal(store.hasJournal(lesson.id),true);
});

test('lesson journal excludes private post-lesson reflection runs',()=>{
  const runId=randomUUID();
  const lesson=makeLesson({phase:'approved',rounds:0,reflection:{phase:'running',runId,turns:[],context:'context'}});
  store.write(lesson);
  assert.deepEqual(store.journalRuns(lesson.id),[]);
  assert.deepEqual(store.journalEvents(lesson.id),[]);
});

test('lesson archive is shared across accounts but save scoped, includes legacy rows, and pages newest first',()=>{
  const ids:string[]=[];
  for(let i=0;i<22;i++) {
    const lesson=makeLesson({id:randomUUID(),owner:i%2?7:8,phase:i%2?'approved':'aborted',created:Date.now()+i});
    ids.push(lesson.id);
    store.write(lesson);
  }
  const first=store.archive(7,'save-a',0),second=store.archive(7,'save-a',20);
  assert.equal(first.length,20);
  assert.equal(second.length,2);
  assert.deepEqual([...first,...second].map(item=>item.id),ids.slice().reverse());
  assert.equal(store.archive(8,'save-a',0).length,20);
  assert.equal(store.archive(7,'save-b',0).length,0);
  assert.equal(store.hasJournal(ids[0]),true);
  assert.throws(()=>store.archive(7,'save-a',-1));
});

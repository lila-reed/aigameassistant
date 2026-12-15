import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { MemoryShelf, SharedLibrary, CONTENT } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { manageLibrary } from '../ai_game_helper/lila_oni_mcp/library_admin.js';
import { review } from '../ai_game_helper/lila_oni_mcp/librarian.js';
import { TaskMemory, ReviewQueue } from '../ai_game_helper/lila_oni_mcp/memory.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';

const ORIGINAL='gpt-6.1-terra';
const MODEL='gpt-6-luna';
const ENTRY={layer:'practice',title:'复核产量',text:'记录工况及持续时间',tags:['复核'],environment:[],difficulty:'all'} as const;

test('模型来源必填，送审和人工批准不能冒用其他请求模型，旧数据迁移保留现有 ID',async t=>{
  initializeSqliteManager(':memory:');
  const db=getSqliteManager(), store=getOniStore(db).memory;
  const dir=mkdtempSync(join(tmpdir(),'oni-model-'));
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const scope={owner:1,saveId:'s',session:'a',levels:{},sandbox:true};
  const shelf=new MemoryShelf(scope,new SharedLibrary(dir),store,randomUUID());
  const content=CONTENT.parse({...ENTRY,summaryModel:MODEL});
  for(const summaryModel of [undefined,'','  ','GPT 6.1 Terra','a'.repeat(64)]) {
    const invalid={...content,summaryModel:summaryModel!};
    assert.throws(()=>shelf.commit(invalid));
    assert.throws(()=>shelf.addPendingReview(invalid,'人工复核','候选'));
    assert.throws(()=>manageLibrary(shelf,store,{action:'create',content:invalid,reason:'测试'}));
  }
  const queue=new ReviewQueue();
  let called=false;
  const memory=new TaskMemory(shelf,queue,async()=>{called=true;throw Error('不得调用审核');},{
    async memoryContext(){return {...scope,trainingFeedback:false};},
    async training(){return {enabled:false,delivered:false};},
  },'请记住产量',true,async()=>{},()=>{},MODEL);
  for(const method of ['oni_report','oni_script_submit']) {
    for(const summaryModel of [undefined,ORIGINAL]) {
      const result=await memory.invoke(method,{summary:'应拒绝',summaryModel});
      assert.equal(result.ok,false);
      assert.match(String(result.data),/summaryModel/);
    }
  }
  memory.close(true);
  await queue.drain();
  assert.equal(called,false);
  const report={prompt:'请记住产量',summary:'复核产量',evidence:[],summaryModel:MODEL};
  for(const summaryModel of [undefined,ORIGINAL]) {
    await assert.rejects(review(shelf,report,{async createSession(){
      return {async generate(){return {text:JSON.stringify({reason:'测试',uncovered:true,supplementsDocuments:true,entries:[{...ENTRY,summaryModel}]})};}};
    }},new OniUsage()));
  }
  const id=shelf.addPendingReview(content,'人工复核','候选');
  const approve={action:'review',id,decision:'approve',reason:'确认'};
  assert.throws(()=>manageLibrary(shelf,store,{...approve,content:{...content,summaryModel:ORIGINAL}}));
  manageLibrary(shelf,store,approve);
  const approved=shelf.search(ENTRY.title)[0];
  assert.equal(approved.summaryModel,MODEL);
  const path=join(dir,'practice',approved.id+'.json');
  const raw=JSON.parse(readFileSync(path,'utf8'));
  delete raw.summaryModel;
  writeFileSync(path,JSON.stringify(raw));
  assert.equal(new SharedLibrary(dir).cards.get(approved.id)?.summaryModel,ORIGINAL);
  assert.equal(JSON.parse(readFileSync(path,'utf8')).summaryModel,ORIGINAL);

  store.put(1,'','old',JSON.stringify(ENTRY));
  store.put(1,'','new',JSON.stringify(content));
  store.addPendingReview(1,'old-review','old',JSON.stringify({content:ENTRY}));
  store.appendHistory(1,'','old',JSON.stringify({before:ENTRY,after:content}));
  store.initialize();
  store.initialize();
  const snapshot=JSON.parse(store.history(1,'','old')[0]);
  assert.equal(snapshot.before.summaryModel,ORIGINAL);
  assert.equal(snapshot.after.summaryModel,MODEL);
  assert.equal(JSON.parse(store.read(1,'','old')!).summaryModel,ORIGINAL);
  assert.equal(JSON.parse(store.read(1,'','new')!).summaryModel,MODEL);
  assert.equal(JSON.parse(store.pendingReviews(1)[0].payload).content.summaryModel,ORIGINAL);
});


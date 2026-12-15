/** 显式启用订阅，连续送审两条独立样本。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { MemoryShelf, SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { TaskMemory, ReviewQueue } from '../ai_game_helper/lila_oni_mcp/memory.js';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const ACCOUNT=process.env.ONI_TEST_ACCOUNT;
const MODEL='gpt-6-luna';
const summaryModel='gpt-6.1-terra';
test('Luna 连续检查两条提案，先补证再独立终审',{skip:!ACCOUNT},async t=>{
  const dir=mkdtempSync(join(tmpdir(),'oni-intake-'));
  initializeSqliteManager(':memory:');
  const db=getSqliteManager();
  const queue=new ReviewQueue();
  t.after(async()=>{await queue.drain();db.close();rmSync(dir,{recursive:true,force:true});});
  const scope={owner:1,saveId:'a',session:'live',sandbox:true,trainingFeedback:false,
    levels:{CalorieBurn:'Default'},timeline:{world:0,cycle:1,timeSeconds:30}};
  const shelf=new MemoryShelf(scope,new SharedLibrary(dir,true),getOniStore(db).memory,randomUUID());
  let count=0;
  const start=Date.now();
  const audits:string[]=[];
  const memory=new TaskMemory(shelf,queue,async()=>{
    const index=++count;
    const runtime=createCodexRuntime({accountId:ACCOUNT!,model:MODEL});
    return {async createSession(definition,bindings){
      assert.deepEqual(definition.tools,{});
      const session=await runtime.createSession(definition,bindings);
      return {async generate(input,options){
        if(index===2 && definition.id==='oni_librarian_intake')assert.doesNotMatch(String(input),/甲号|灌溉/);
        return session.generate(input,options);
      }};
    }};
  },{async memoryContext(){return scope;},async training(){return {enabled:false,delivered:false};}},
  '核对工程记录并提炼可复用的验收方法。',false,async entry=>{
    if('kind' in entry && entry.kind==='librarian' && 'text' in entry){
      console.log('终审',Date.now()-start,entry.text);
      audits.push(String(entry.text));
    }
  },()=>{},summaryModel);
  /** 无间隔执行，按管理员的编号补充。 */
  async function send(fields:object){
    const result=await memory.invoke('oni_report',{summaryModel,...fields});
    console.log(MODEL,Date.now()-start,result.data);
    return result;
  }
  const first=await send({summary:'甲号灌溉支路改线后是否恢复连通？拟总结这次成功修复经验。当前只记录到左侧 LiquidConduit.connections=2，右侧连接值和运行记录可从现有日志中调取，但尚未附上。'});
  const submissionId=String(first.data).match(/submissionId:"([^"]+)"/)?.[1];
  assert.ok(!first.ok && submissionId);
  const answer=await send({submissionId,answer:'同世界相邻已完工管段，修复前左右 connections=2/0，修复后2/1，恢复运行后下游储罐在10秒内由0增至5kg，无其他入口，仅一次观测。'});
  assert.ok(answer.ok);
  const second=await send({summary:'蓝图设计解析：oni.blueprint.v1 中 4×3 蓝图的 building 锚点(1,1)，已旋转的端口偏移(1,0)，放置原点(100,200)，投影端口在(102,201)。按数据字典直接计算：(100+1+1,200+1+0)，仅为几何推导。只归纳坐标换算，不涉及实际运行。'});
  if(!second.ok) {
    const id=String(second.data).match(/submissionId:"([^"]+)"/)?.[1];
    assert.ok(id);
    assert.ok((await send({submissionId:id,unavailable:'除几何推导外无额外实测数据。'})).ok);
  }
  await queue.drain();
  assert.equal(count,2);
  assert.equal(audits.length,2);
  assert.ok(audits.every(text=>!/审核失败|禁止共享私有内容|修订需要明确请求/.test(text)));
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getOniStore, initializeSqliteManager,getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { SharedLibrary,MemoryShelf } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { TaskMemory,ReviewQueue } from '../ai_game_helper/lila_oni_mcp/memory.js';

test('本档未完事项优先进入真实宿主提示，游戏只读、现场重核、知识审核各自独立',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'oni-host-plans-'));
  initializeSqliteManager(':memory:');
  const db=getSqliteManager();
  t.after(()=>{db.close();rmSync(folder,{recursive:true,force:true});});
  const shared=new SharedLibrary(folder,true);
  const scope={owner:7,saveId:'b'.repeat(32),session:'first',sandbox:false,trainingFeedback:false,
    levels:{Stress:'Default'},timeline:{cycle:3,timeSeconds:1300,world:0}};
  const range='ONI1['+scope.saveId+'/0/20,31:20,31]';
  const item={kind:'issue',title:'待核实的西侧设施',goal:'恢复使用',next:'核对占地',status:'open',acceptance:'现场能找到装置',range};
  const create={op:'put',id:'west',version:0,item};
  const done={...create,version:1,item:{...item,status:'done',evidence:'20,31 发现梯子'}};
  let reviewed=false;
  for(const step of ['create','locked','verify','finished']) {
    scope.session=randomUUID();
    const prompt=step==='locked'?'读取任务规划，不要修改草稿':'核对本档规划草稿与实际区域';
    const shelf=new MemoryShelf({...scope},shared,getOniStore(db).memory,randomUUID());
    const queue=new ReviewQueue();
    const memory=new TaskMemory(shelf,queue,async()=>{reviewed=true;throw Error('不得审核');},{
      memoryContext:async()=>scope,training:async()=>({enabled:false,delivered:false}),
    },prompt,false,async()=>{},()=>{},'gpt-6.1-terra');
    const task=await runOniTask({
      prompt,control:false,draftDirectory:folder,signal:AbortSignal.timeout(5000),emit:()=>{},
      openMemory:async()=>memory,
      transport:{
        status:async()=>({state:'playing',message:'已连接'}),
        async call(method,args) {
          assert.equal(method,'oni_query');
          const point={world:0,x:20,y:31,visible:true};
          const facts:Record<string,unknown>={
            status:{activeWorld:0,width:100,height:200},difficulty:scope,
            layers:{items:[{...point,layers:{Building:{prefab:'Ladder',id:42}}}]},
            cells:{items:[{...point,element:'Oxygen',massKg:1}]},
          };
          return {ok:true,data:{results:(args.queries as {group:string}[]).map(({group})=>({group,data:facts[group]}))}};
        },
      },
      runtime:async()=>({async createSession(definition,bindings){
        assert.match(definition.instructions,/高优先级/);
        const tool=bindings?.handlers?.lila_oni_mcp;
        assert.ok(tool);
        return {async generate(text){
          const call=async(args:object,method='oni_draft')=>await tool({method,argumentsJson:JSON.stringify(args)}) as {ok:boolean;result:string};
          assert.equal(text.includes(item.title),step==='verify' || step==='locked');
          if(step==='create') assert.ok((await call(create)).ok);
          if(step==='verify') assert.equal((await call(done)).ok,false);
          if(step==='locked') assert.equal((await call({op:'delete',id:'west',version:1})).ok,false);
          if(step==='verify') assert.equal((await call({text:range},'oni_send_message')).ok,false);
          if(step==='locked' || step==='verify') {
            const read=await call({op:'read',id:'west',inspect:true});
            assert.ok(read.ok);
            assert.match(read.result,/Ladder/);
          }
          if(step==='locked') assert.equal((await call(done)).ok,false);
          if(step==='verify') assert.ok((await call(done)).ok);
          return {text:'核对结束'};
        }};
      }}),
    });
    assert.equal(task.blocked,false);
    await queue.drain();
    assert.equal(reviewed,false);
    assert.equal(memory.pending,0);
  }
});

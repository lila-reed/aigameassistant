import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runOniExperiment, validateSetupPlan } from '../ai_game_helper/lila_oni_mcp/sandbox.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

const CELL = {world:0,x:70,y:118};
const AREA = {...CELL,width:1,height:1};
const BUILD = {action:'sandbox_build',args:{...CELL,prefab:'Ladder'}};
const STATE = {enabled:true,writable:true,paused:true,world:0,session:'test'};
const SIGNAL_MS = 5000;

/** 能力必须按整份计划检查，不能只检查起始格。 */
test('实验区防越界、防超大喷涂、防建筑重叠、禁用模式切换和非授权的指令', () => {
  assert.deepEqual(validateSetupPlan({actions:[BUILD]},AREA),[BUILD]);
  for (const args of [{...CELL,prefab:'StorageLocker'}, {...BUILD.args,world:1}, {...BUILD.args,x:69},
    {...BUILD.args,session:'forged'}, {...BUILD.args,prefab:'Headquarters'}])
    assert.throws(()=>validateSetupPlan({actions:[{action:BUILD.action,args}]},AREA));
  for (const action of ['sandbox_enable','sandbox_disable','sandbox_destroy','sandbox_story','resume','build','save'])
    assert.throws(()=>validateSetupPlan({actions:[BUILD,{action,args:CELL}]},AREA));
  const paint = {action:'sandbox_paint',args:{...AREA,width:2,element:'Oxygen',massKg:1.8,temperatureK:296}};
  assert.throws(()=>validateSetupPlan({actions:[paint]},AREA),/超出/);
  assert.throws(()=>validateSetupPlan({actions:[BUILD,BUILD]},AREA),/重叠/);
  assert.throws(()=>validateSetupPlan({actions:Array(17).fill(BUILD)},AREA));
});

/** 启动前、规划后以及实际写入前按顺序模拟游戏状态变化。 */
function experiment(...states: object[]) {
  const transport = new OniTransport();
  transport.taskStatus = async () => {};
  const writes: Record<string,unknown>[] = [];
  let models = 0;
  let checks = 0;
  transport.status = async () => ({state:'playing',paused:true,message:''});
  transport.assist = async () => ({session:'test',saveId:'save',world:0,playerEpoch:0,revision:0,cycle:1,timeSeconds:1,speed:0,paused:true,emergency:false,emergencyPaused:false,online:true,mode:'standby',active:[]});
  transport.call = async (method,args) => {
    if (method !== 'oni_query') {
      writes.push(args);
      return {ok:false,data:{}};
    }
    const results = (args.queries as {group:string}[]).map(({group})=>{
      if (group === 'sandbox') return {data:{...STATE,...states[checks++]}};
      if (group === 'cells') return {data:{items:[{...CELL,visible:true,foundation:false,element:'Oxygen',massKg:1,temperatureK:296}]}};
      return {data:{items:[{...CELL,visible:true,layers:{}}]}};
    });
    return {ok:true,data:{ok:true,results}};
  };
  const task: Parameters<typeof runOniExperiment>[0] = {
    area:AREA,control:true,setup:'建梯子',visualCheck:'有梯子',signal:AbortSignal.timeout(SIGNAL_MS),transport,
    record:()=>{},
    async runtime() {
      models++;
      return {supportsInputPng:true,async createSession(definition) {
        assert.deepEqual(definition.tools,{});
        assert.match(definition.instructions,/允许使用已开启的沙盒/);
        return {async generate() {return {text:JSON.stringify({actions:[BUILD]})};}};
      }};
    },
  };
  return {task,writes,models:()=>models};
}

test('未授权、游戏不在存档、非沙盒、运行中或活动世界不符时不启动模型',async()=>{
  for (const frame of [{enabled:false},{enabled:undefined},{paused:false},{writable:false},{world:1},{session:undefined}]) {
    const fixture = experiment(frame);
    await assert.rejects(runOniExperiment(fixture.task),/沙盒未启用/);
    assert.equal(fixture.models(),0);
    assert.deepEqual(fixture.writes,[]);
  }
  const fixture = experiment();
  await assert.rejects(runOniExperiment({...fixture.task,control:false}),/未授权/);
  for (const state of ['offline','menu'] as const) {
    fixture.task.transport.status=async()=>({state,message:''});
    await assert.rejects(runOniExperiment(fixture.task),/需要已暂停/);
  }
  assert.equal(fixture.models(),0);
  assert.deepEqual(fixture.writes,[]);
});

test('规划中途切档、撤销沙盒或恢复模拟，计划在发往 MOD 前失效',async()=>{
  for (const states of [[{},{session:'new'}],[{},{},{enabled:false}],[{},{},{paused:false}]]) {
    const fixture = experiment(...states);
    await assert.rejects(runOniExperiment(fixture.task),/存档已切换|沙盒未启用/);
    assert.equal(fixture.models(),1);
    assert.deepEqual(fixture.writes,[]);
  }
});

test('相机写入前玩家接管导致控制代次变化时，旧实验指令失效',async()=>{
  const fixture = experiment();
  let assistCalls = 0;
  fixture.task.transport.assist = async () => ({session:'test',saveId:'save',world:0,playerEpoch:++assistCalls >= 4 ? 1 : 0,revision:0,cycle:1,timeSeconds:1,speed:0,paused:true,emergency:false,emergencyPaused:false,online:true,mode:'standby',active:[]});
  fixture.task.transport.call = async(method,args) => {
    if (method === 'oni_execute') {
      fixture.writes.push(args);
      return {ok:true,data:{ok:true,results:[{result:{}}]}};
    }
    const results=(args.queries as {group:string}[]).map(({group})=>({data:group==='sandbox' ? STATE : group==='cells' ? {items:[{...CELL,visible:true,foundation:false,element:'Oxygen',massKg:1,temperatureK:296}]} : group==='facility' ? {complete:true,prefab:'Ladder'} : {items:[{...CELL,visible:true,layers:{}}]}}));
    return {ok:true,data:{ok:true,results}};
  };
  await assert.rejects(runOniExperiment(fixture.task),/玩家控制状态已改变/);
  assert.equal(assistCalls,4);
  assert.deepEqual(fixture.writes.map(batch=>(batch.actions as {action:string}[])[0].action),['sandbox_build']);
});

test('只提交携带原存档会话且经过验证的操作，拒绝后不重试、不进入策略阶段',async()=>{
  const fixture = experiment();
  await assert.rejects(runOniExperiment({...fixture.task,strategy:'开始施工'}),/布置受阻/);
  assert.equal(fixture.models(),1);
  assert.equal(fixture.writes.length,1);
  assert.deepEqual(fixture.writes[0].actions,[{action:BUILD.action,args:{...BUILD.args,materials:['SandStone'],session:'test'}}]);
});

/** 截图复核不接收任何工具。通过后只启动普通助手，即使模型要求也没有第二次沙盒写入。 */
test('截图阶段只看图，验收失败停止，成功后策略阶段只能使用普通动作', async t => {
  const local = await mkdtemp(join(tmpdir(),'oni-review-'));
  const file = join(local,'Lila.OniMcp','screenshot-20261213-010101-123-' + '0'.repeat(32) + '.png');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const original = process.env.LOCALAPPDATA;
  t.after(async()=>{
    if (original === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = original;
    await rm(local,{recursive:true,force:true});
  });
  process.env.LOCALAPPDATA = local;
  await mkdir(dirname(file));
  await writeFile(file,png);
  for (const outcome of ['reject','accept','reload']) {
    const verified = outcome!=='reject';
    const {task} = experiment();
    const sent: string[] = [];
    const query = task.transport.call;
    task.strategy='在普通阶段进行操作';
    task.transport.capture = async()=>file;
    task.transport.call = async(method,args,signal)=>{
      if (method==='oni_execute') {
        const item = (args.actions as {action:string}[])[0];
        sent.push(item.action);
        assert.deepEqual(args.guard,{session:'test',saveId:'save',world:0,playerEpoch:0});
        return {ok:true,data:{ok:true,results:[{result:{}}]}};
      }
      if (method==='oni_query' && (args.queries as {group:string}[])[0].group==='facility')
        return {ok:true,data:{ok:true,results:[{data:{complete:true,prefab:'Ladder'}}]}};
      return query(method,args,signal);
    };
    task.runtime = async()=>({
      supportsInputPng:true,
      async createSession(definition,bindings) {
        return {async generate(prompt,options) {
          if (definition.id==='lila_oni_sandbox') return {text:JSON.stringify({actions:[BUILD]})};
          if (definition.id==='lila_oni_sandbox_review') {
            assert.equal(prompt,task.visualCheck);
            assert.deepEqual(definition.tools,{});
            assert.deepEqual(options?.inputPng,png);
            if(outcome==='reload'){
              const initial=await task.transport.assist({});
              task.transport.assist=async()=>({...initial,session:'other'});
            }
            return {text:JSON.stringify({verified,summary:'检查画面'})};
          }
          assert.equal(definition.id,'lila_oni_mcp');
          assert.equal(options?.inputPng,undefined);
          const invoke = bindings!.handlers!.lila_oni_mcp;
          const denied = await invoke({method:'oni_execute',argumentsJson:JSON.stringify({actions:[BUILD]})});
          assert.match(JSON.stringify(denied),/整批未执行/);
          await invoke({method:'oni_execute',argumentsJson:'{"actions":[{"action":"pause"}]}'});
          return {text:'完成'};
        }};
      },
    });
    if (!verified) await assert.rejects(runOniExperiment(task),/截图未通过/);
    else if(outcome==='reload') await assert.rejects(runOniExperiment(task),/读档、世界或玩家控制状态已改变/);
    else await runOniExperiment(task);
    assert.deepEqual(sent,outcome==='accept'?['sandbox_build','camera','pause']:['sandbox_build','camera']);
  }
});

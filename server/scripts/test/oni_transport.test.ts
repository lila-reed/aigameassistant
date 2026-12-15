import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { modelResult, runOniTask, type OniEvent } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import type { ToolHandler } from '../../lilanode/server/scripts/agent_tools/common/runtime.js';

const PLAYING = { ok: true, data: { cycle: 1, duplicants: 3, paused: true, focused: false } };
const MENU = { ok: false, data: { phase: 'menu', focused: true } };

/** 只替换网络层，保留实际 MOD 的 isError 和 phase 组合。 */
function simulate(...frames: (typeof PLAYING | typeof MENU | Error)[]) {
  const transport = new OniTransport();
  transport.taskStatus = async () => {};
  const sent: string[] = [];
  transport.call = async (method, args) => {
    if (method === 'oni_get_status') {
      const next = frames.shift();
      if (next instanceof Error || !next) throw new Error('offline');
      return next;
    }
    if (method === 'oni_execute') assert.match(String(args.requestId), /^[a-f0-9-]{36}$/);
    sent.push(method);
    return { ok: true, data: { recorded: true } };
  };
  return { transport, sent };
}

/** 模拟模型提交任意工具参数，独立检查服务器门禁。 */
async function run(transport: OniTransport, control: boolean, tools: (invoke: ToolHandler) => Promise<void>) {
  const events: OniEvent[] = [];
  const records: object[] = [];
  let sessions = 0;
  const result = await runOniTask({
    prompt: '检查游戏状态', control, transport, signal: AbortSignal.timeout(5000),
    emit: event => events.push(event),
    record: entry => { records.push(entry); },
    runtime: async () => ({
      async createSession(definition, bindings) {
        sessions++;
        assert.deepEqual(Object.keys(definition.tools ?? {}), ['lila_oni_mcp']);
        return { async generate() {
          await tools(bindings!.handlers!.lila_oni_mcp);
          return { text: '完成' };
        } };
      },
    }),
  });
  return { ...result, events, sessions, records };
}

test('助手单轮可连续查询超过 16 次，继续校验游戏状态',async()=>{
  const {transport,sent}=simulate(...Array(19).fill(PLAYING),MENU);
  const result=await run(transport,false,async invoke=>{
    const request={method:'oni_query',argumentsJson:'{"queries":[{"group":"status"}]}'};
    for(let i=0;i<19;i++)await invoke(request);
  });
  assert.equal(sent.length,18);
  assert.equal(result.blocked,true);
});

test('连接失败、主菜单或加载中不启动模型，且不发送控制指令', async () => {
  for (const frame of [new Error(), MENU, { ...MENU, data: { ...MENU.data, phase: 'loading' } }]) {
    const { transport, sent } = simulate(frame);
    const result = await run(transport, true, async () => assert.fail());
    assert.equal(result.sessions, 0);
    assert.equal(result.blocked, true);
    assert.match(result.text, frame instanceof Error ? /无法连接/ : /未进入存档/);
    assert.deepEqual(sent, []);
  }
});

test('只读权限拒绝写入和持久规则，允许查询，拦截越权与格式错误', async () => {
  const { transport, sent } = simulate(PLAYING, PLAYING);
  const result = await run(transport, false, async invoke => {
    for (const method of ['oni_execute', 'oni_watch', 'oni_unwatch', 'oni_send_message', 'oni_alert']) {
      assert.match(JSON.stringify(await invoke({ method, argumentsJson: '{}' })), /未授权/);
    }
    await assert.rejects(async () => invoke({ method: 'oni_quit', argumentsJson: '{}' }));
    assert.match(JSON.stringify(await invoke({ method: 'oni_query', argumentsJson: '[]' })), /JSON/);
    await invoke({ method: 'oni_query', argumentsJson: '{"queries":[{"group":"status"}]}' });
  });
  assert.deepEqual(sent, ['oni_query']);
  assert.equal(result.text, '完成');
  assert.equal(result.events.at(-1)?.kind, 'result');
});

test('普通模式即使授权控制也在发送前拦截沙盒动作、混合批次、伪装和回调', async () => {
  const { transport, sent } = simulate(PLAYING);
  await run(transport, true, async invoke => {
    for (const action of ['sandbox_build','sandbox_enable','sandbox_connect',' sandbox_paint',null,{}]) {
      const args = {actions:[{action:'resume'},{action,args:{}}]};
      assert.match(JSON.stringify(await invoke({method:'oni_execute',argumentsJson:JSON.stringify(args)})), /整批未执行/);
    }
    assert.match(JSON.stringify(await invoke({method:'oni_watch',argumentsJson:'{"action":"sandbox_build"}'})), /整批未执行/);
  });
  assert.deepEqual(sent,[]);
});

test('串行执行并在两次调用之间退到菜单时阻止后续操作', async () => {
  const { transport, sent } = simulate(PLAYING, PLAYING, MENU);
  const action = { method: 'oni_execute', argumentsJson: '{"actions":[{"action":"pause"}]}' };
  const result = await run(transport, true, async invoke => {
    await Promise.all([invoke(action), invoke(action), invoke(action)]);
  });
  assert.deepEqual(sent, ['oni_execute']);
  assert.equal(result.blocked, true);
  assert.match(result.text, /未进入存档/);
});

test('传输层禁止启动、读档、退出和系统工具，取消后不访问网络', async () => {
  const transport = new OniTransport();
  for (const name of ['oni_load_latest', 'oni_new_game', 'oni_load_colony', 'oni_quit', 'shell', 'process', 'oni_ui', 'oni_screenshot', 'oni_test_reply', 'oni_test_confirm']) {
    await assert.rejects(transport.call(name, {}), /not allowed/);
  }
  await assert.rejects(transport.status(AbortSignal.abort()), { name: 'AbortError' });
});

test('授权模型可以向游戏发消息，但无法模拟玩家回复或截图', async () => {
  const { transport, sent } = simulate(PLAYING, PLAYING, PLAYING, PLAYING);
  await run(transport, true, async invoke => {
    for (const method of ['oni_test_reply', 'oni_test_confirm', 'oni_ui', 'oni_screenshot']) {
      await assert.rejects(async () => invoke({ method, argumentsJson: '{}' }));
    }
    await invoke({ method: 'oni_messages', argumentsJson: '{}' });
    await invoke({ method: 'oni_send_message', argumentsJson: '{"text":"你好"}' });
    await invoke({ method: 'oni_alert', argumentsJson: '{"text":"重要提醒"}' });
  });
  assert.deepEqual(sent, ['oni_messages', 'oni_send_message', 'oni_alert']);
});

test('长对话给模型保留最新消息，交给任务日志的回执仍然完整', async () => {
  const { transport } = simulate(PLAYING, PLAYING);
  const messages = Array.from({ length: 100 }, (_, id) => ({ id, text: '字'.repeat(1000) }));
  const call = transport.call;
  transport.call = async (method, args) => method === 'oni_messages'
    ? { ok: true, data: { messages } } : call(method, args);
  const { events, records } = await run(transport, false, async invoke => {
    await invoke({ method: 'oni_messages', argumentsJson: '{}' });
  });
  const detail = events.at(-1)?.detail;
  assert.ok(detail && detail.length <= 12000);
  const summary = JSON.parse(detail);
  assert.ok(summary.omitted > 0 && summary.omitted < messages.length);
  assert.deepEqual(summary.messages, messages.slice(summary.omitted));
  assert.deepEqual(records.at(-1), { kind: 'tool-result', method: 'oni_messages', ok: true, result: { messages } });
});

test('oni_messages 从服务器历史库按 before 翻页并严格限制 incoming 信道',async()=>{
  const {transport,sent}=simulate(PLAYING,PLAYING,PLAYING);
  const pages:{saveId:string;options:unknown}[]=[];
  const historyStore={saveId:'save-a',store:{historyPage(saveId:string,options:unknown){
    pages.push({saveId,options});
    return {messages:[{id:'older-id',channel:'player-ai' as const,sender:'player' as const,kind:'chat' as const,text:'旧对话'}],hasMore:true,nextBefore:'older-id'};
  }}};
  const result=await runOniTask({
    prompt:'查看之前的玩家对话',control:false,transport,signal:AbortSignal.timeout(5000),emit(){},
    communication:{incoming:true,channel:'player-ai',session:'s',taskId:'t',training:false},
    historyStore,
    runtime:async()=>({async createSession(_definition,bindings){return {async generate(){
      const invoke=async(args:unknown)=>{
        const response=await bindings!.handlers!.lila_oni_mcp({method:'oni_messages',argumentsJson:JSON.stringify(args)}) as {ok:boolean;result:string};
        return {response,payload:response.ok?JSON.parse(response.result):undefined};
      };
      const {response,payload}=await invoke({before:'first-page-cursor',limit:2});
      assert.equal(response.ok,true);
      assert.equal(payload.nextBefore,'older-id');
      assert.equal(payload.hasMore,true);
      assert.equal((await invoke({channel:'dispatch'})).response.ok,false);
      assert.equal(pages.length,1);
      assert.equal(pages[0].saveId,'save-a');
      assert.deepEqual(pages[0].options,{channels:['player-ai'],before:'first-page-cursor',limit:2,solo:false});
      return {text:'完成'};
    }};}}),
  });
  assert.equal(result.blocked,false);
  assert.deepEqual(sent,[]);
});

test('通用任务达到旧输入阈值后继续生成并保留用量', async () => {
  const { transport } = simulate(PLAYING);
  const usage = new OniUsage();
  usage.observe('step-finish', { step: 1, totalUsage: { input_tokens: 40000 } });
  const result = await runOniTask({
    prompt: '检查地图', control: false, usage, signal: AbortSignal.timeout(5000), transport, emit() {},
    runtime: async () => ({ async createSession() {
      return { async generate(_, options) {
        options!.prepareStep!();
        return { text: '已继续生成' };
      } };
    } }),
  });
  assert.equal(result.blocked,false);
  assert.equal(result.text,'已继续生成');
  assert.equal(usage.snapshot().input,40000);
});

test('模型能只读检索服务器本地知识，检索参数不转发给 MOD', async () => {
  const { transport, sent } = simulate(PLAYING,PLAYING);
  await run(transport,false,async invoke => {
    const response = await invoke({method:'oni_knowledge',argumentsJson:'{"query":"plumbing"}'});
    const row = response as {ok:boolean;result:string};
    assert.equal(row.ok,true);
    assert.ok(Array.isArray(JSON.parse(row.result).cards));
  });
  assert.deepEqual(sent,[]);
});

test('任务只在读档后报告进度，等待期间和分析阶段使用同一任务编号', async () => {
  const { transport } = simulate(PLAYING, PLAYING);
  const phases: string[] = [];
  const ids = new Set<string>();
  transport.taskStatus = async (id, phase, text) => {
    ids.add(id);
    phases.push(phase === 'end' ? phase : text);
  };
  await run(transport, true, async invoke => {
    assert.deepEqual(phases, ['正在规划任务']);
    await invoke({method:'oni_work', argumentsJson:JSON.stringify({ prefab:'ResearchCenter', seconds:1 })});
    assert.deepEqual(phases, ['正在规划任务', '等待建造研究站完成', '正在检查操作失败原因']);
  });
  assert.equal(ids.size, 1);
  assert.equal(phases.at(-1), 'end');
  await assert.rejects(new OniTransport().call('oni_task_status', {}), /not allowed/);
});

test('主菜单不报告，通知异常不阻断执行，模型异常也发送结束', async () => {
  const { transport } = simulate(MENU, PLAYING);
  const phases: string[] = [];
  transport.taskStatus = async (_, phase) => {
    phases.push(phase);
    throw new Error('不支持状态通知');
  };
  await run(transport, false, async () => assert.fail());
  assert.deepEqual(phases, []);
  await assert.rejects(run(transport, false, async () => { throw new Error('模型停止'); }), /模型停止/);
  assert.deepEqual(phases, ['start', 'end']);
});

test('任务取消后仍独立发送结束通知', async () => {
  const { transport } = simulate(PLAYING);
  const controller = new AbortController();
  const phases: string[] = [];
  transport.taskStatus = async (_, phase) => { phases.push(phase); };
  await assert.rejects(runOniTask({
    prompt: '检查游戏状态', control: false, transport, signal: controller.signal, emit() {},
    runtime: async () => {
      controller.abort();
      controller.signal.throwIfAborted();
      throw new Error('未取消');
    },
  }), { name: 'AbortError' });
  assert.deepEqual(phases, ['start', 'end']);
});

test('管线查询只压缩模型视图，保留坐标和断口，支持完整原文',()=>{
  const items=Array.from({length:24},(_,x)=>{
    const part={prefab:'Wire',id:x+10,connections:x===10?1:3};
    return {x,y:13,visible:true,world:0,layers:{Wire:part,WireTile:part}};
  });
  const raw={results:[{group:'layers',data:{items}}]};
  const compact=modelResult('oni_query',raw);
  assert.deepEqual(compact.results[0].data.compact[11],[10,13,['Wire','Wire',20,1]]);
  assert.ok(JSON.stringify(compact).length < JSON.stringify(raw).length/2);
  assert.equal(modelResult('oni_query',raw,true),raw);
  assert.equal(items[10].layers.WireTile.connections,1);
  items[5].visible=false;
  assert.equal(modelResult('oni_query',raw).results[0],raw.results[0]);
});

test('手动布线先检查整批库存和开挖许可，成功后自动读取双端连接位', async () => {
  const {transport,sent}=simulate(...Array(10).fill(PLAYING));
  const base=transport.call;
  const orders:unknown[]=[];
  let stock=5;
  transport.call=async(method,args,signal)=>{
    if(method==='oni_execute'){
      await base(method,args,signal);
      orders.push(args.actions);
      return {ok:true,data:{ok:true}};
    }
    if(method!=='oni_query') return base(method,args,signal);
    const queries=args.queries as {group:string;x:number;y:number}[];
    return {ok:true,data:{results:queries.map(({group,x,y},i)=>({group,data:group==='layers'?
      {items:[{world:0,x,y,visible:true,layers:orders.length?
        {Wire:{prefab:'WireUnderConstruction',id:100+i,connections:i?1:2}}:{}}]}:
      {allowed:true,ready:true,inventoryReady:true,missingSupport:[],undermines:[],wouldDig:i===1,massKg:[5],choices:[['Cuprite']],available:[[{tag:'Cuprite',amount:stock}]]}
    }))}};
  };
  const route={world:0,prefab:'Wire',materials:['Cuprite'],points:[[10,20],[11,20]]};
  const results:unknown[]=[];
  await run(transport,true,async invoke=>{
    for(const args of [{actions:[{action:'build',args:{world:0,prefab:'Wire',x:10,y:20}}]},
      {route},{route:{...route,allowDig:true}},{route:{...route,allowDig:true}}]){
      if(results.length===3) stock=10;
      results.push(await invoke({method:'oni_execute',argumentsJson:JSON.stringify(args)}));
    }
  });
  assert.deepEqual(sent,['oni_execute']);
  assert.match(JSON.stringify(results[0]),/connections/);
  assert.match(JSON.stringify(results[1]),/11,20/);
  assert.match(JSON.stringify(results[2]),/未下单/);
  assert.deepEqual((orders[0] as {args:{connections:number}}[]).map(a=>a.args.connections),[0,1]);
  assert.equal(JSON.parse((results[3] as {result:string}).result).links.verified,true);
});

test('训练复盘：按权限取最近对话、筛选目录、诊断失败分组并预检后执行管理动作',async()=>{
  const {transport}=simulate();
  const sent:unknown[]=[];
  const crew={items:[{id:7,name:'工程',schedule:{name:'默认',blocks:Array(24).fill('Worktime')},workPriorities:{Build:3,Dig:3}}]};
  transport.call=async(method,args)=>{
    if(method==='oni_get_status')return PLAYING;
    if(method==='oni_messages'){
      assert.deepEqual(args,{});
      return {ok:true,data:{messages:[
        {text:'旧消息',channel:'player-ai'},{text:'玩家讲解',channel:'player-ai'},
        {text:'验收',channel:'dispatch'},{text:'私聊',channel:'player-dev'},
      ]}};
    }
    if(method==='oni_catalog'){
      assert.deepEqual(args,{});
      return {ok:true,data:{actions:{schedule:'offset',work_priority:'categories',disinfection:'enabled',sandbox_clear:'禁止'}}};
    }
    if(method==='oni_query'){
      const queries=args.queries as {group:string}[];
      return queries.length===1?{ok:true,data:{results:[{group:'crew',data:crew}]}}:
        {ok:false,data:{results:[{group:'crew',data:crew},{error:'Unexpected field: limit'}]}};
    }
    assert.equal(method,'oni_execute');
    sent.push(args.actions);
    return {ok:true,data:{ok:true}};
  };
  const result=await runOniTask({
    prompt:'关闭消毒、安排排班和工作优先级',control:true,transport,signal:AbortSignal.timeout(5000),emit(){},
    communication:{session:'s',taskId:'t',channel:'dispatch',training:true,solo:true},
    runtime:async()=>({async createSession(definition,bindings){
      assert.equal(definition.maxSteps,0);
      assert.match(definition.tools!.lila_oni_mcp.description,/disinfection/);
      return {async generate(){
        const invoke=async(method:string,args:unknown,ok=true)=>{
          const r=await bindings!.handlers!.lila_oni_mcp({method,argumentsJson:JSON.stringify(args)}) as {ok:boolean;result:string};
          assert.equal(r.ok,ok,r.result);
          return ok?JSON.parse(r.result):r.result;
        };
        const inbox=await invoke('oni_messages',{channel:'player-ai',limit:1});
        assert.deepEqual(inbox.messages.map((m:{text:string})=>m.text),['玩家讲解']);
        assert.equal((await invoke('oni_messages',{channel:'dispatch',limit:8})).messages.length,1);
        assert.match(await invoke('oni_messages',{limit:0},false),/limit/);
        assert.match(await invoke('oni_messages',{channel:'player-dev'},false),/channel/);
        const catalog=await invoke('oni_catalog',{full:true,actions:['schedule','work_priority','sandbox_clear']});
        assert.deepEqual(catalog.actions,{schedule:'offset',work_priority:'categories'});
        assert.deepEqual(catalog.unavailable,['sandbox_clear']);
        const partial=JSON.parse(await invoke('oni_query',{queries:[{group:'crew'},{group:'device_settings',limit:3}]},false));
        assert.equal(partial.results[0].data.items.length,1);
        assert.match(partial.results[1].hint,/disinfection/);
        const plan=await invoke('oni_plan',{actions:[
          {type:'schedule',id:7,offset:8},{type:'work_priority',id:7,categories:['Build','Dig'],priority:5},
          {action:'disinfection',args:{enabled:false}},
          {action:'duplicant_default_priority',args:{choreGroup:'Dig',priority:4}},
          {action:'duplicant_default_diet',args:{tag:'MushBar',permitted:false}},
          {action:'door_default_permission',args:{world:0,x:10,y:20,tag:'Minion',permission:'Both'}},
        ]});
        assert.equal(plan.executed,false);
        assert.match(await invoke('oni_plan',{actions:[plan.actions[0],{type:'schedule',id:999,offset:0}]},false),/第 2 项：复制人 ID/);
        assert.deepEqual(plan.actions[0],{action:'schedule',args:{id:7,offset:8}});
        assert.match(await invoke('oni_plan',{actions:[{type:'schedule',id:7,offset:24}]},false),/offset/);
        assert.match(await invoke('oni_plan',{actions:[{type:'work_priority',id:7,categories:['Unknown'],priority:5}]},false),/类别/);
        assert.match(await invoke('oni_plan',{actions:[{type:'disinfection',enabled:'false'}]},false),/enabled/);
        for(const invalid of [
          {action:'duplicant_default_priority',args:{choreGroup:'Dig',priority:6}},
          {action:'duplicant_default_diet',args:{tag:'MushBar',permitted:'false'}},
          {action:'door_default_permission',args:{tag:'Minion',permission:'Both'}},
        ]){
          assert.match(await invoke('oni_plan',{actions:[invalid]},false),/参数/);
          assert.match(await invoke('oni_execute',{actions:[plan.actions[0],invalid]},false),/整批未执行/);
        }
        assert.equal(sent.length,0);
        await invoke('oni_execute',{actions:plan.actions});
        assert.deepEqual(sent,[plan.actions]);
        return {text:'已核对回执'};
      }};
    }}),
  });
  assert.equal(result.blocked,false);
});

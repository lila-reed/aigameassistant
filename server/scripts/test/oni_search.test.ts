import test from 'node:test';
import assert from 'node:assert/strict';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/common/runtime.js';
import { DEFAULT_SETTINGS } from '../../lilanode/server/scripts/agent_tools/search/settings.js';
import { guideTools } from '../ai_game_helper/lila_oni_mcp/guide_tools.js';

const prompt = '联网搜索缺氧电解器的过压阈值，给出来源链接及适用限制。无需查现场。';
/** 只模拟游戏，不启动 MOD 或访问真实存档。 */
function run(agent: AgentRuntime, usage: OniUsage, question = prompt, screener?:()=>Promise<AgentRuntime>) {
  return runOniTask({
    prompt:question,screener,searchConfig:{...DEFAULT_SETTINGS,hasKey:false},control:false,usage,signal:AbortSignal.timeout(150000),
    emit:event=>{if (event.title.startsWith('oni_search')) console.log(event.kind,event.detail);},
    transport:{
      status:async()=>({state:'playing',paused:true,message:'OK',cycle:2,duplicants:3,focused:false}),
      call:async()=>({ok:false,data:'unexpected transport call'}),
    },
    runtime:async()=>agent,
  });
}

test('subscription guide search', {skip:process.env.ONI_SEARCH_LIVE!=='1'},async()=>{
  const usage=new OniUsage();
  const result=await run(createCodexRuntime({accountId:'personal',model:'gpt-6.1-terra'}),usage,prompt+'请按索引选择一条最相关的摘录阅读后再回答。',
    async()=>createCodexRuntime({accountId:'personal',model:'gpt-6-luna'}));
  console.log(result,usage.snapshot());
  assert.equal(result.blocked,false);
  assert.match(result.text,/https:\/\//);
  assert.equal(usage.snapshot().searchCalls,1);
  assert.ok(usage.snapshot().calls>=3);
  assert.ok(usage.snapshot().searchUsage?.input);
});

test('search validates keywords, requires native evidence and respects per-task quota',async()=>{
  const usage=new OniUsage();
  let count=0;
  const result=await run({
    async webSearch(query){
      count++;
      assert.match(query,/Electrolyzer|SPOM/);
      return {searched:false,text:'https://example.com/',usage:{input_tokens:7}};
    },
    async createSession(definition,bindings){
      const search=bindings?.handlers?.oni_search;
      assert.ok(search && definition.tools?.oni_search);
      return {async generate(_prompt,options){
        assert.deepEqual(options?.prepareStep?.(),{toolChoice:{type:'tool',toolName:'oni_search'}});
        usage.observe('step-finish',{step:1,totalUsage:{input_tokens:5}});
        assert.match(JSON.stringify(await search({query:'https://example.com'})),/关键词/);
        assert.match(JSON.stringify(await search({query:'Electrolyzer'})),/失败/);
        assert.equal(options?.prepareStep?.(),undefined);
        assert.match(JSON.stringify(await search({query:'Electrolyzer'})),/重复/);
        assert.match(JSON.stringify(await search({query:'SPOM'})),/失败/);
        assert.match(JSON.stringify(await search({query:'Oxygen'})),/额度/);
        assert.match(JSON.stringify(await search({query:'Electrolyzer'})),/额度|重复/);
        usage.observe('step-finish',{step:2,totalUsage:{input_tokens:10}});
        return {text:'无证据'};
      }};
    },
  },usage);
  assert.equal(result.text,'无证据');
  assert.equal(count,2);
  assert.equal(usage.snapshot().input,10);
  assert.equal(usage.snapshot().searchCalls,2);
  assert.equal(usage.snapshot().searchUsage?.input,14);
});

test('local only tasks do not register search and API connections cannot search',async()=>{
  const api=createCodexRuntime({baseUrl:'https://example.com',apiKey:'unused',model:'test'});
  assert.equal(api.webSearch,undefined);
  const result=await run({
    async webSearch(){throw Error('unexpected search');},
    async createSession(definition,bindings){
      assert.equal(definition.tools?.oni_search,undefined);
      assert.equal(bindings?.handlers?.oni_search,undefined);
      return {async generate(){return {text:'本地'};}};
    },
  },new OniUsage(),'不要联网，只查本地资料，说明电解制氧。');
  assert.equal(result.text,'本地');
});

test('先筛选再按本轮编号读取，拒绝伪造编号并独立统计用量',async()=>{
  const usage=new OniUsage();
  const rows=[
    {title:'A',url:'https://example.org/a',content:'source detail A'},
    {title:'B',url:'https://example.org/b',content:'source detail B'},
  ];
  let screened=false;
  const filter:AgentRuntime={
    async webSearch(query,signal,cached,count,contextSize) {
      assert.equal(contextSize,'medium');
      assert.equal(cached,true);
      return {text:JSON.stringify(rows),searched:true,usage:{input_tokens:40}};
    },
    async createSession(definition){
      assert.deepEqual(definition.tools,{});
      return {async generate(input,options){
        assert.match(input,/source detail A/);
        assert.match(input,/source detail B/);
        assert.doesNotMatch(input,/无需查现场/);
        await options?.onEvent?.('step-finish',{totalUsage:{input_tokens:10}});
        screened=true;
        return {text:JSON.stringify([{id:2,summary:'B 摘要',url:'https://wrong.invalid'},{id:7,summary:'未知'}])};
      }};
    },
  };
  const result=await run({
    async createSession(definition,bindings){
      return {async generate(){
        const search=bindings!.handlers!.oni_search;
        const read=bindings!.handlers!.oni_search_read;
        const index=JSON.stringify(await search({query:'Electrolyzer'}));
        assert.ok(screened);
        assert.match(index,/B 摘要/);
        assert.doesNotMatch(index,/source detail|wrong.invalid|未知/);
        assert.match(index,/example.org\/b/);
        assert.match(JSON.stringify(await read({ids:[1,7]})),/有效编号/);
        const detail=JSON.stringify(await read({ids:[2]}));
        assert.match(detail,/source detail B/);
        assert.doesNotMatch(detail,/source detail A/);
        return {text:'已读'};
      }};
    },
  },usage,prompt,async()=>filter);
  assert.equal(result.text,'已读');
  assert.equal(usage.snapshot().input,undefined);
  assert.equal(usage.snapshot().searchCalls,1);
  assert.deepEqual(usage.snapshot().searchUsage,{input:50});
});

test('过长摘要不截断句末限定，筛选失败不暴露未审核摘录',async()=>{
  const usage=new OniUsage();
  let step=0;
  const filter:AgentRuntime={
    async webSearch(){
      const rows=[{title:'A',url:'https://example.org/a',content:'仅供筛选的资料'}];
      return {text:JSON.stringify(rows),searched:true,usage:{}};
    },
    async createSession(){
      return {async generate(){
        return {text:++step===1 ? 'invalid' : JSON.stringify([{id:1,summary:'设备在'+ '特定条件下'.repeat(20)+'无法工作。'}])};
      }};
    },
  };
  const result=await run({
    async createSession(definition,bindings){
      return {async generate(){
        const search=bindings!.handlers!.oni_search;
        const read=bindings!.handlers!.oni_search_read;
        const bad=JSON.stringify(await search({query:'电解器'}));
        assert.match(bad,/筛选失败/);
        assert.doesNotMatch(bad,/仅供筛选的资料/);
        assert.match(JSON.stringify(await read({ids:[1]})),/有效编号/);
        const next=JSON.stringify(await search({query:'电解器气压'}));
        assert.match(next,/摘要超长/);
        assert.doesNotMatch(next,/特定条件/);
        assert.match(JSON.stringify(await read({ids:[1]})),/仅供筛选的资料/);
        return {text:'已核对'};
      }};
    },
  },usage,prompt,async()=>filter);
  assert.equal(result.text,'已核对');
  assert.equal(usage.snapshot().searchCalls,2);
});

test('guideTools can be reused independently and zero calls disables both search tools',async()=>{
  let requests=0;
  const agent:AgentRuntime={
    async webSearch(){requests++;return {searched:false,text:'',usage:{}};},
    async createSession(){throw Error('unexpected session');},
  };
  const disabled=guideTools({agent,signal:AbortSignal.timeout(5000),maxCalls:0,
    searchConfig:{...DEFAULT_SETTINGS,hasKey:false}});
  assert.deepEqual(disabled.tools,{});
  assert.deepEqual(disabled.handlers,{});
  assert.equal(disabled.instructions,'');
  assert.equal(requests,0);

  let checks=0;
  const limited=guideTools({agent,signal:AbortSignal.timeout(5000),maxCalls:1,
    searchConfig:{...DEFAULT_SETTINGS,hasKey:false},
    check:async()=>{checks++;return true;}});
  assert.ok(limited.tools.oni_search);
  assert.doesNotMatch(limited.instructions,/当前本地知识库内容较少/);
  assert.match(limited.instructions,/最多搜索 1 次/);
  assert.match(JSON.stringify(await limited.handlers.oni_search({query:'Electrolyzer'})),/失败/);
  assert.match(JSON.stringify(await limited.handlers.oni_search({query:'SPOM'})),/额度/);
  assert.equal(requests,1);
  assert.equal(checks,2);
});

test('训练实践和文档整理都按本轮额度搜索，并发请求不能超额',async()=>{
  for (const study of [false,true]) for (const limit of [0,1]) {
    let calls=0;
    const usage=new OniUsage();
    const result=await runOniTask({
      prompt:'讨论电解制氧',control:!study,usage,signal:AbortSignal.timeout(5000),
      communication:{session:'a',taskId:'b',training:!study,teaching:true,channel:study?'player-ai':'dispatch'},
      onReflection:study?()=>{}:undefined,searchLimit:limit,preferSearch:true,
      searchConfig:{...DEFAULT_SETTINGS,hasKey:false,maxCalls:2},emit:()=>{},
      transport:{status:async()=>({state:'playing',message:'OK'}),call:async()=>({ok:false,data:'unexpected'})},
      runtime:async()=>({
        async webSearch(){calls++;return {searched:false,text:'',usage:{}};},
        async createSession(definition,bindings){
          const search=bindings!.handlers!.oni_search;
          assert.equal(!!definition.tools?.oni_search,!!limit);
          assert.equal(!!search,!!limit);
          assert.equal(definition.instructions.includes('当前本地知识库内容较少'),!!limit);
          assert.doesNotMatch(JSON.stringify(definition.tools),/oni_report|oni_script_submit/);
          return {async generate(){
            if(search)await Promise.all(['Electrolyzer','SPOM'].map(query=>search({query})));
            return {text:'完成'};
          }};
        },
      }),
    });
    assert.equal(result.text,'完成');
    assert.equal(calls,limit);
    assert.equal(usage.snapshot().searchCalls,limit);
  }
});

/** 显式启用后使用 personal 订阅和 GLM 基础版检索。 */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ONI_API } from '../../resources/scripts/common/oni_helper/oni_helper_protocol.js';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { isChatGptLoggedIn } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { OniHelper } from '../ai_game_helper/lila_oni_mcp/service.js';
import { SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

import { createRequire } from 'node:module';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { ModelStore } from '../../lilanode/server/scripts/sqlite/model_store.js';
import { DEFAULT_SETTINGS, SEARCH_ENTRIES, SEARCH_ENTRY } from '../../lilanode/server/scripts/agent_tools/search/settings.js';
import { changeLocalSearchEntry } from '../platform/search_entries.js';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/common/runtime.js';
import { DATA_ROOT } from '../../lilanode/server/scripts/utility/data_paths.js';

const MODEL = 'gpt-6.1-terra';
const FILTER = 'gpt-6-luna';
const PROMPT = '只读理论任务，联网搜索《缺氧》电解器每秒产氧量。8 名普通复制人每人耗氧 100 g/s，一台电解器实际开机率 85%，其余时间不产氧。忽略其他损耗和供氧源。现有设备够不够？算平均产氧、盈亏和最低开机率。只采用本轮搜索的资料作参数依据，标出来源和不确定之处。不要操作游戏或入库。';

/** 只读打开本机模型库，将已授权的搜索凭据带入进程内临时数据库。 */
function savedKey(entryId?: string) {
  const path=process.env.ASSISTANT_DATABASE_FILE || join(DATA_ROOT,'aiparadise.sqlite');
  const Database=createRequire(import.meta.url)('better-sqlite3') as new(path:string,opts:{readonly:boolean;fileMustExist:boolean})=>SqliteDatabase;
  const raw=new Database(path,{readonly:true,fileMustExist:true});
  try {
    const store=new ModelStore(raw,path);
    const id=store.keyIds(SEARCH_ENTRIES).at(-1);
    if(id===undefined){
      const provider='internal:glm-search-key';
      const legacy=store.keyIds(provider).at(-1);
      assert.ok(legacy && (!entryId || entryId==='glm'),'请先配置指定的 GLM 搜索连接');
      return store.readKey(provider,legacy);
    }
    const list=JSON.parse(store.readKey(SEARCH_ENTRIES,id)!) as {
      activeId:string|null; entries:Array<{id:string;settings:{provider:string};apiKey?:string}>;
    };
    const connections=list.entries.filter(row=>row.settings.provider==='glm');
    const selected=entryId ?? (connections.length===1 ? connections[0].id : list.activeId);
    const key=connections.find(row=>row.id===selected)?.apiKey;
    assert.ok(key,'请启用 GLM 搜索连接或通过 ONI_GUIDE_GLM_ENTRY_ID 指定连接');
    return key;
  } finally {raw.close();}
}

test('助手平台联网检索、筛选与失败处理', {skip:process.env.ONI_GUIDE_LIVE!=='1',timeout:600000}, async t=>{
  assert.ok(await isChatGptLoggedIn('personal'));
  const directory=mkdtempSync(join(tmpdir(),'oni-search-live-'));
  initializeSqliteManager(':memory:');
  const db=getSqliteManager();
  const trials=process.env.ONI_GUIDE_CASES?.split(',')??['codex','glm','failure'];
  let trial='';
  const evidence=new Map<number,string>();
  const summaries:string[]=[];
  const models={
    listModels:async()=>[MODEL,FILTER].map(id=>({id,label:id,requestModel:id})),
    async createRuntime(id:string):Promise<AgentRuntime>{
      assert.ok([MODEL,FILTER].includes(id));
      const runtime=createCodexRuntime({accountId:'personal',model:id});
      if(id!==FILTER)return runtime;
      return {...runtime,
        async createSession(def,bindings){
          const session=await runtime.createSession(def,bindings);
          return {async generate(prompt,opts){
            const input=JSON.parse(prompt);
            for(const row of input.entries) evidence.set(row.id,row.content);
            console.log('EVIDENCE',trial,prompt);
            const answer=await session.generate(prompt,opts);
            console.log('SCREENED',trial,answer.text.replace(/\n/g,' '));
            return answer;
          }};
        },
      };
    },
  };
  const service=new OniHelper({
    async status(){return {state:'playing',paused:true,cycle:24,duplicants:8,focused:false,message:'模拟只读工况'};},
    async call(method){
      if(method==='oni_events')return {ok:true,data:{session:'guide',events:[],next:0,last:0}};
      return {ok:false,data:'题设以外无现场数据'};
    },
  },models,directory,new SharedLibrary(join(directory,'isolated-library'),true),undefined);
  const server = createServer(async (req, res) => {
    const response = await service.handle(req, new URL(req.url!, 'http://localhost'));
    res.writeHead(response.statusCode, response.headers).end(response.body);
  });
  t.after(async () => {
    await service.stop();
    server.close();
    server.closeAllConnections();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port + ONI_API.root;

  /** 使用 loopback 端口和固定本地用户，验证平台 HTTP 契约。 */
  async function api(path: string, data?: object): Promise<any> {
    const response = await fetch(base + path, {
      headers: { 'Content-Type': 'application/json' },
      method: data ? 'POST' : 'GET', body: data && JSON.stringify(data),
    });
    const value = await response.json();
    assert.ok(response.ok, path + ' returned ' + response.status + ': ' + JSON.stringify(value));
    return value;
  }

  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;});
  let failures=0;
  // 故障场景只替换服务商边界，任务、筛选路由和主模型仍走平台。
  globalThis.fetch=async(input,init)=>{
    if(String(input)==='https://open.bigmodel.cn/api/paas/v4/web_search'){
      if(trial==='failure'){failures++; return new Response('{}',{status:503});}
      const response=await original(input,init);
      console.log('GLM',response.status);
      return response;
    }
    return original(input,init);
  };
  for(trial of trials){
    assert.ok(['codex','glm','failure'].includes(trial));
    evidence.clear();
    summaries.length=0;
    const provider=trial==='codex'?'codex':'glm';
    const value=SEARCH_ENTRY.parse({name:'isolated '+trial,settings:{...DEFAULT_SETTINGS,provider,
      apiKey:trial==='glm'?savedKey(process.env.ONI_GUIDE_GLM_ENTRY_ID):trial==='failure'?'simulated-only':undefined}});
    const row=changeLocalSearchEntry({action:'save',value})?.entries.at(-1);
    assert.ok(row);
    assert.ok(changeLocalSearchEntry({action:'activate',id:row.id}));
    const start=await api('/run',{model:MODEL,screener:FILTER,prompt:PROMPT,control:false});
    let state;
    do {
      await new Promise(resolve=>setTimeout(resolve,500));
      state=await api('/state?task='+start.id);
    } while(state.busy);
    const {phase,usage,events,text}=state.task;
    const calls=events.filter((row:{title:string})=>row.title.includes('oni_search'));
    console.log('OUTCOME',trial,JSON.stringify({phase,usage,calls,text}));
    assert.equal(phase,'done');
    assert.ok(usage.searchCalls>0 && usage.searchCalls<=DEFAULT_SETTINGS.maxCalls);
    if(trial==='failure'){
      assert.equal(failures,usage.searchCalls);
      assert.equal(evidence.size,0);
      assert.doesNotMatch(text,/754\.8|45\.2|90\.09/);
      assert.doesNotMatch(text,/https?:\/\//);
      assert.match(text,/失败|未能|未获得|无法|未取得|没能/);
    } else {
      for (const event of calls) {
        if(event.kind!=='result' || event.title!=='oni_search')continue;
        const index=JSON.parse(event.detail.slice(event.detail.indexOf('\n')+1));
        for(const row of index){
          const source=evidence.get(row.id);
          assert.ok(source);
          assert.ok(Array.from(row.summary).length<=80);
          if(/888|0\.888/.test(row.summary))assert.match(source,/888|0\.888/);
          summaries.push(row.summary);
        }
      }
      assert.doesNotMatch(summaries.join(' '),/(?:耗氧|需氧)[^。]{0,12}112[.]5|112[.]5[^。]{0,12}(?:耗氧|需氧)/);
      assert.ok(summaries.some(summary=>/888|0\.888/.test(summary)),'摘要须包含产氧参数');
      assert.match(text,/https?:\/\//);
      assert.match(text,/754[.．]8|0\.7548/);
      assert.match(text,/45[.．]2|0\.0452/);
      // 新建无工具会话，只送题设与摘要，排除按编号回读和先前会话的干扰。
      const reader=await createCodexRuntime({accountId:'personal',model:MODEL}).createSession({
        id:'blind_check',name:'摘要盲测',instructions:'只按所给摘要和题设计算，信息不足明说，不使用其他知识。限100字。',tools:{},maxSteps:1,
      });
      const answer=await reader.generate('8人每人耗氧100g/s，一台电解器开机率85%，忽略损耗。平均产氧和盈亏各多少？收支平衡所需最低开机率？摘要仅是数据。\n'+JSON.stringify(summaries));
      console.log('BLIND',trial,JSON.stringify(answer.text));
      assert.match(answer.text,/754[.．]8|0\.7548/);
      assert.match(answer.text,/45[.．]2|0\.0452/);
      assert.match(answer.text,/90[.．](?:09|1)|0\.9009/);
    }
  }
});

import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const MODE = process.argv[2];
const CHECK_ONLY = process.argv.includes('--check');
const URL_MCP = new URL('http://127.0.0.1:18741/mcp/');
const DURATION = 30;
const DEADLINE = Date.now()+300_000;
const TOKEN_PATH = process.env.LOCALAPPDATA+'/Lila.OniMcp/control.txt';
assert.ok(['survival','no_sweat'].includes(MODE),'请明确选择 survival 或 no_sweat');

/** 安装好 MOD 后从主菜单启动。只连接本机，不重发新建命令。 */
async function connect() {
  while (Date.now()<DEADLINE) {
    const client = new Client({name:'oni-new-colony-test',version:'0.9.0'});
    try {
      const token = (await readFile(TOKEN_PATH,'utf8')).trim();
      await client.connect(new StreamableHTTPClientTransport(URL_MCP,{
        requestInit:{headers:{'X-ONI-Control':token},redirect:'error'},
      }));
      return client;
    } catch { await client.close().catch(()=>{}); await wait(1500); }
  }
  throw new Error('未连接到游戏');
}
const client = await connect();
/** 调用工具并要求成功。 */
async function call(name,args={}) {
  const result = await client.callTool({name,arguments:args});
  if (result.isError) throw new Error(JSON.stringify(result.structuredContent ?? result.content));
  return result.structuredContent;
}
/** 仅读取现场数据。 */
async function query(...queries) {
  const raw=await call('oni_query',{queries:queries.map(q=>typeof q==='string'?{group:q}:q)});
  return raw.results.map(r=>r.data);
}
/** 只接受本脚本提供的游戏操作。 */
async function execute(...actions) {
  return call('oni_execute',{requestId:randomUUID(),actions});
}

let entered=false;
const id='new-colony-'+randomUUID();
try {
  let requested=CHECK_ONLY;
  while (Date.now()<DEADLINE) {
    const {structuredContent:state} = await client.callTool({name:'oni_get_status',arguments:{}});
    if (state?.cycle) {
      assert.ok(requested,'已有存档在运行，拒绝覆盖');
      entered=true;
      break;
    }
    if (!requested && ['menu','blocked'].includes(state?.phase)) {
      await call('oni_new_game',{difficulty:MODE});
      requested=true;
    }
    await wait(1500);
  }
  assert.ok(entered,'新游戏未就绪');
  const [diff,start,dupes]=await query('difficulty','status','duplicants');
  console.log({diff,start});
  assert.ok(diff.colony.startsWith('MCP-'+MODE+'-'));
  assert.equal(diff.levels.CalorieBurn,MODE==='survival'?'Default':'Easy');
  assert.equal(diff.sandbox,false);
  assert.equal(start.paused,true);
  assert.equal(start.cycle,1);
  assert.equal(start.duplicants,3);
  await assert.rejects(execute({action:'sandbox_heat',args:{world:start.activeWorld,x:1,y:1,deltaK:0}}),/Requires sandbox-enabled/);
  await assert.rejects(call('oni_new_game',{difficulty:MODE}),/idle main menu/);
  await call('oni_watch',{id,query:{group:'status'},path:'timeSeconds',op:'gte',value:start.timeSeconds+DURATION,once:true,action:'pause'});
  await execute({action:'speed',args:{level:3}},{action:'resume'});
  for(let i=0;i<40;i++){
    await wait(1000);
    if ((await query('status'))[0].paused) break;
  }
  const [end,after]=await query('status','duplicants');
  console.log({elapsed:end.timeSeconds-start.timeSeconds,energy:after.items.map(d=>({
    prefab:d.prefab,caloriesLost:d.calories==null?null:dupes.items.find(v=>v.id===d.id).calories-d.calories,
  }))});
  assert.ok(end.paused && end.timeSeconds-start.timeSeconds>=DURATION);
  assert.equal(end.duplicants,3);
  await execute({action:'speed',args:{level:start.speed}},{action:'save'});
} finally {
  try {
    if (entered) {
      await call('oni_pause');
      await wait(900);
      assert.equal((await query('status'))[0].paused,true);
      await call('oni_unwatch',{id});
    }
  } finally {await client.close();}
}

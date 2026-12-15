import { exercise } from './bridge.mjs';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const URL_MCP = new URL('http://127.0.0.1:18742/mcp/');
const TOOL = { name: 'oni_get_status', arguments: {} };
const SAMPLE = { cycle: 12, duplicants: 3, width: 256, height: 384, paused: true, focused: false };

/** 用原始请求验证 SDK 不会主动发送的错误输入。 */
function post(body, headers = {}) {
  return fetch(URL_MCP, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body, signal: AbortSignal.timeout(3000),
  });
}

/** 独立时钟验证区域订阅、滚动保留与同档回退隔离。 */
test('ONI replay, subscriptions, retention and rollback', async () => {
  await promisify(execFile)('bin/Release/net48/fixture.exe', ['--replay'], {
    cwd: import.meta.dirname, windowsHide: true, timeout: 15000,
  });
});

/** 加载实际 MOD 的公开接口，并模拟多个客户端从事件窗口补读。 */
test('ONI providers and event cursors', async () => {
  await promisify(execFile)('bin/Release/net48/fixture.exe', ['--contracts'], {
    cwd: import.meta.dirname, windowsHide: true, timeout: 10000,
  });
});

/** 在独立端口使用生产通信代码，模拟未读档、暂停、恢复和退出存档。 */
test('ONI MCP offline', { timeout: 25000 }, async (t) => {
  const fixture = spawn('bin/Release/net48/fixture.exe', [], {
    cwd: import.meta.dirname, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: fixture.stdout })[Symbol.asyncIterator]();
  const client = new Client({ name: 'oni-offline-test', version: '1.0' });
  t.after(async () => {
    fixture.stdin.end();
    await client.close();
  });
  fixture.on('error', (error) => console.error(error.message));
  assert.equal((await lines.next()).value, 'ready', '请先编译 test/fixture.csproj 并检查 18742 端口');

  /** 等待测试进程确认已发布样本。 */
  async function sample(command) {
    fixture.stdin.write(command + '\n');
    assert.equal((await lines.next()).value, 'ok');
  }

  await client.connect(new StreamableHTTPClientTransport(URL_MCP));
  await client.ping();
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name), [TOOL.name, 'oni_load_latest', 'oni_new_game', 'oni_starting_crew', 'oni_load_colony', 'oni_pause', 'oni_quit', 'oni_catalog', 'oni_query', 'oni_history', 'oni_record', 'oni_execute', 'oni_watch', 'oni_watches', 'oni_unwatch', 'oni_events', 'oni_messages', 'oni_platform', 'oni_send_message', 'oni_training', 'oni_task_status', 'oni_rollback', 'oni_assist', 'oni_ui', 'oni_alert', 'oni_test_confirm', 'oni_test_reply', 'oni_screenshot', 'oni_blueprint', 'oni_test_blueprint']);
  assert.equal(tools[0].annotations.readOnlyHint, true);
  assert.equal((await client.callTool(TOOL)).isError, true);
  const load = { name: 'oni_load_latest', arguments: {} };
  assert.equal((await client.callTool(load)).isError, true);
  await assert.rejects(client.callTool({ name: 'oni_quit' }), { code: -32001 });
  assert.equal((await client.callTool({ name: 'oni_pause' })).isError, true);
  await assert.rejects(client.callTool({name:'oni_new_game',arguments:{difficulty:'survival'}}), {code:-32001});
  await assert.rejects(client.callTool({name:'oni_load_colony',arguments:{name:'trial'}}), {code:-32001});
  const operator = new Client({name:'oni-local-test',version:'0.9.0'});
  await operator.connect(new StreamableHTTPClientTransport(URL_MCP,{
    requestInit:{headers:{'X-ONI-Control':'fixture'}},
  }));
  t.after(()=>operator.close());
  const create = {name:'oni_new_game',arguments:{difficulty:'survival'}};
  const crew = {name:'oni_starting_crew',arguments:{}};
  await assert.rejects(client.callTool(crew), {code:-32001});
  assert.equal((await operator.callTool(crew)).structuredContent.ready, false);
  assert.equal((await operator.callTool({...crew,arguments:{op:'accept',revision:'stale'}})).isError,true);
  const named = {name:'oni_load_colony',arguments:{name:'trial'}};
  assert.equal((await operator.callTool(create)).isError,true);
  await sample('menu');
  for (const input of [
    {...create,arguments:{difficulty:'sandbox'}},
    {...create,arguments:{difficulty:'survival',sandbox:true}},
    {...create,arguments:{difficulty:'survival',world:'custom'}},
    {...create,arguments:{difficulty:'survival',draft:1}},
    {...crew,arguments:{op:'reroll',revision:'old',slots:[1,1]}},
    {...named,arguments:{name:'../trial'}},
    {...named,arguments:{name:'C:\\other.sav'}},
  ]) await assert.rejects(operator.callTool(input),{code:-32602});
  assert.equal((await operator.callTool(create)).isError,false);
  assert.equal((await operator.callTool(named)).isError,true);
  await sample('pause');
  assert.equal((await operator.callTool(create)).isError,true);
  assert.equal((await operator.callTool(named)).isError,true);
  await sample('menu');
  assert.equal((await operator.callTool(named)).isError,false);
  assert.equal((await operator.callTool(create)).isError,true);
  await sample('clear');
  await sample('menu');
  const menu=(await client.callTool(TOOL)).structuredContent;
  assert.equal(menu.phase,'menu');
  assert.match(menu.bootId,/^[a-f0-9]{32}$/);
  assert.equal(menu.modVersion,'0.34.0');
  const playing={...SAMPLE,phase:'playing',bootId:menu.bootId,modVersion:menu.modVersion,newColony:false};
  assert.equal((await client.callTool(load)).isError, false);
  assert.equal((await client.callTool(load)).isError, true);
  await sample('pause');
  assert.deepEqual((await client.callTool(TOOL)).structuredContent, playing);
  assert.match((await operator.callTool(TOOL)).structuredContent.session,/^[a-f0-9]{32}$/);
  const { stdout } = await promisify(execFile)(process.execPath, ['probe.mjs', URL_MCP.href], {
    cwd: import.meta.dirname, windowsHide: true,
  });
  assert.deepEqual(JSON.parse(stdout), playing);
  await assert.rejects(client.callTool({name:'oni_task_status',arguments:{id:'a',phase:'end'}}),{code:-32001});
  await assert.rejects(client.callTool({name:'oni_training',arguments:{enabled:true}}),{code:-32001});
  for (const name of ['oni_record','oni_history','oni_rollback','oni_blueprint','oni_test_blueprint']) await assert.rejects(client.callTool({name}),{code:-32001});
  await assert.rejects(client.callTool({name:'oni_assist'}),{code:-32001});
  const state=await operator.callTool({name:'oni_assist'});
  assert.equal(state.structuredContent.mode,'standby');
  assert.equal(state.structuredContent.emergency,false);
  assert.ok(state.structuredContent.rules.some(rule=>rule.type==='suffocating'&&rule.enabled));
  assert.ok((await operator.callTool({name:'oni_assist',arguments:{mode:'takeover'}})).isError);
  assert.equal((await operator.callTool({name:'oni_training',arguments:{session:'stale',text:'test'}})).structuredContent.delivered,false);
  const progress = async (id,phase,text) => operator.callTool({name:'oni_task_status',arguments:{id,phase,text}});
  assert.ok((await progress('a','start','分析')).structuredContent.active);
  assert.ok((await progress('b','start','施工')).structuredContent.active);
  assert.equal((await progress('a','end')).structuredContent.active,false);
  assert.ok((await progress('b','update','等待建造完成')).structuredContent.active);
  assert.ok((await progress('b','update','<bad>')).isError);
  assert.equal((await progress('b','end')).structuredContent.active,false);
  assert.equal((await progress('b','update','迟到')).structuredContent.active,false);
  await sample('run');
  assert.deepEqual((await client.callTool(TOOL)).structuredContent, { ...playing, paused: false });
  await sample('clear');
  assert.equal((await client.callTool(TOOL)).isError, true);

  assert.equal((await fetch(URL_MCP)).status, 405);
  assert.equal((await fetch(new URL('events/', URL_MCP))).status, 403);
  await assert.rejects(client.callTool({ name: 'oni_execute', arguments: {} }), { code: -32001 });
  await assert.rejects(client.callTool({ name: 'oni_watch', arguments: {} }), { code: -32001 });
  assert.equal((await post('{}', { Origin: 'https://example.org' })).status, 403);
  assert.equal((await post('{}', { 'MCP-Protocol-Version': 'unknown' })).status, 400);
  assert.equal((await post('x'.repeat(65537))).status, 413);
  assert.equal((await (await post('{')).json()).error.code, -32700);
  await assert.rejects(client.callTool({ ...TOOL, arguments: { unexpected: true } }), { code: -32602 });
  await assert.rejects(client.callTool({ name: 'unknown' }), { code: -32602 });
  await sample('pause');
  await assert.rejects(client.callTool({ name: 'oni_test_reply', arguments: { text: 'test' } }), { code: -32001 });
  for (const name of ['oni_alert', 'oni_test_confirm']) {
    await assert.rejects(client.callTool({ name }), { code: -32001 });
  }
  await assert.rejects(client.callTool({ name: 'oni_screenshot' }), { code: -32001 });
  await assert.rejects(client.callTool({ name: 'oni_messages' }), { code: -32001 });
  await exercise(URL_MCP, 'fixture');
  await delay(5100);
  assert.equal((await client.callTool(TOOL)).isError, true);
});

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { initializeAgentManager, getAgentManager } from '../../lilanode/server/scripts/agent_tools/mastra/agent_manager.js';
import { getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { agentSettings } from '../platform/agent_settings.js';
import { LLMConfig } from '../../lilanode/server/scripts/llm_apis/config.js';
import { createRuntime, listModels } from '../ai_game_helper/lila_oni_mcp/models.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';

/** 用本机模拟的 Chat Completions 流验证真实 Mastra 工具装配、模型路由及撤销。 */
test('已登记的模型可通过统一接口查询，撤销路由后原选择失效', async t => {
  let steps = 0;
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    const query = ++steps === 1;
    if (query) assert.match(body, /lila_oni_mcp/);
    else assert.match(body, /test_colony_marker/);
    const args = { method: 'oni_query', argumentsJson: '{"queries":[{"group":"status"}]}' };
    const delta = query ? { role: 'assistant', tool_calls: [{
      index: 0, id: 'call_oni', type: 'function', function: { name: 'lila_oni_mcp', arguments: JSON.stringify(args) },
    }] } : { role: 'assistant', content: '查询已完成' };
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const choice of [
      { index: 0, delta, finish_reason: null },
      { index: 0, delta: {}, finish_reason: query ? 'tool_calls' : 'stop' },
    ]) response.write('data: ' + JSON.stringify({ id: 'chatcmpl-oni', object: 'chat.completion.chunk', choices: [choice] }) + '\n\n');
    response.end('data: [DONE]\n\n');
  });
  t.after(() => { server.close(); server.closeAllConnections(); });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = 'http://127.0.0.1:' + address.port + '/v1';
  const catalog = new LLMConfig([{
    id: 'mock', name: 'mock', base_url: url, default_model: 'local',
    client_urls: { completions: url + '/chat/completions', responses: url + '/responses', anthropic: '' },
    client_config: { completions: {}, responses: {}, anthropic: {} },
  }]);
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  await initializeAgentManager({ storageDirectory: ':memory:', llmConfig: catalog, loadGames: false });
  t.after(async () => { await getAgentManager().stop(); db.close(); });
  db.models.addKey('mock', 'offline-key');
  agentSettings().put('离线测试', 'mock', 'local');
  assert.deepEqual(db.listUsers(), []);
  assert.equal(db.models.listKeys()[0].adminId, null);
  const options = await listModels();
  assert.equal(options.length, 2);
  assert.ok(options.every(option=>option.requestModel==='local' && option.id!==option.requestModel));
  assert.ok(!JSON.stringify(options).includes('offline-key'));
  assert.deepEqual(options, await listModels());
  const id = options.find(item => item.label.includes('mastra'))!.id;
  const codex = options.find(item => item.label.includes('codex'))!.id;
  assert.ok((await createRuntime(codex)).createSession);
  await assert.rejects(createRuntime('bad-model'));
  const calls: string[] = [];
  const result = await runOniTask({
    prompt: '读取当前状态', control: false, signal: AbortSignal.timeout(15000),
    runtime: () => createRuntime(id), emit: () => {},
    transport: {
      async status() { return { state: 'playing', message: '已进入存档' }; },
      async call(method) { calls.push(method); return { ok: true, data: { test_colony_marker: 1 } }; },
    },
  });
  assert.equal(result.text, '查询已完成');
  assert.deepEqual(calls, ['oni_query']);
  agentSettings().remove(agentSettings().list()[0].id);
  await assert.rejects(createRuntime(id));
  await assert.rejects(createRuntime(codex));
});

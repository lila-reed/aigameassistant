import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { request } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PluginHost, type GamePlugin } from '../platform/plugin_host.js';
import { GAMES } from '../platform/catalog.js';

test('插件只发布自己的页面、资源和独立 API，禁用项不装配', async () => {
  let stopped = false;
  const plugin: GamePlugin = {
    id: 'fixture', root: '/api/fixture', title: 'Fixture', description: '', page: '/html/fixture.html',
    artwork: '/image/fixture.png', resources: ['/css/fixture.css'],
    create: () => ({
      async handle() { return { statusCode: 200, headers: {}, body: '' }; },
      async stop() { stopped = true; },
    }),
  };
  const host = new PluginHost([...GAMES, plugin], ['oni_helper']);
  host.mount();
  assert.deepEqual(host.entries.map(entry => entry.id), ['fixture']);
  assert.ok(host.service('/api/fixture/hello'));
  assert.ok(!host.service('/api/fixture-extra'));
  assert.ok(!host.service('/api/oni-helper/state'));
  assert.ok(!host.publishes('/html/oni_helper.html'));
  assert.ok(!host.publishes('/image/oni/Headquarters.png'));
  assert.ok(host.publishes('/css/fixture.css'));
  assert.throws(() => new PluginHost([plugin, plugin], []));
  await host.stop();
  assert.ok(stopped);
});

test('独立入口在全新数据目录运行，无需登录，阻止跨站请求和私有文件访问', { timeout: 45000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'assistant-home-'));
  const child = fork(new URL('../main.js', import.meta.url), {
    cwd: root, execArgv: [], windowsHide: true,
    env: { ...process.env, AI_DATA_ROOT: root, ASSISTANT_DATABASE_FILE: '', PORT: '0' },
  });
  const exit = once(child, 'exit');
  try {
    const [{ port }] = await Promise.race([
      once(child, 'message', { signal: AbortSignal.timeout(25000) }),
      exit.then(() => { throw new Error('独立服务启动失败'); }),
    ]);
    const base = 'http://127.0.0.1:' + port;
    const get = (path: string) => fetch(base + path);
    const home = await get('/');
    assert.match(await home.text(), /AI 游戏助手/);
    assert.equal(home.headers.has('set-cookie'), false);
    const [game] = await (await get('/api/assistants')).json();
    assert.equal(game.id, 'oni_helper');
    for (const path of [game.page, game.artwork, '/scripts/browser/home.js', '/config/oni_atlas.json',
      '/scripts/browser/oni_helper/oni_helper.js', '/api/oni-helper/documents', '/api/oni-helper/state']) {
      const response = await get(path);
      assert.equal(response.status, 200, path);
      await response.body?.cancel();
    }
    assert.deepEqual(await (await get('/api/oni-helper/models')).json(), { selection: {}, models: [] });
    const otherHost = request(base + '/', { headers: { Host: 'example.org:' + port } });
    const denied = once(otherHost, 'response');
    otherHost.end();
    const [reply] = await denied;
    assert.equal(reply.statusCode, 403);
    reply.resume();
    const post = (body: object, path = '/api/settings') => fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify(body),
    });
    assert.equal((await get('/html/settings.html')).status, 200);
    const key = 'offline-test-secret';
    const provider = 'openai-chatgpt';
    assert.equal((await post({ action: 'key', provider: 'internal:search-settings', apiKey: key })).status, 400);
    const config = { action: 'agent', name: '离线模型', provider, model: 'offline' };
    assert.equal((await post(config)).status, 200);
    assert.deepEqual((await (await get('/api/oni-helper/models')).json()).models, []);
    await post({ action: 'key', provider, apiKey: key });
    const data = await (await post({ action: 'key', provider, apiKey: key })).json();
    assert.equal(data.keys.length, 1);
    assert.equal(data.agents.length, 1);
    assert.equal(JSON.stringify(data).includes(key), false);
    const options = await (await get('/api/oni-helper/models')).json();
    assert.equal(options.models.length, 2);
    assert.equal(JSON.stringify(options).includes(key), false);
    const selection = { model: options.models[0].id, screener: '', librarian: '' };
    assert.equal((await post(selection, '/api/oni-helper/models')).status, 200);
    assert.deepEqual((await (await get('/api/oni-helper/models')).json()).selection, selection);
    const { hasKey, ...search } = data.search;
    assert.equal((await post({ action: 'search', settings: { ...search, provider: 'off' } })).status, 200);
    assert.equal((await post({ action: 'deleteKey', provider, id: data.keys[0].id })).status, 200);
    assert.deepEqual((await (await get('/api/oni-helper/models')).json()).models, []);
    for (const path of ['/api/manager/login', '/html/manager.html', '/config/main.json',
      '/scripts/browser/oni_helper/%2e%2e%2f%2e%2e%2f%2e%2e%2fconfig/main.json', '/config/agents/tools.json']) {
      assert.equal((await get(path)).status, 404, path);
    }
    assert.equal((await fetch(base + '/api/oni-helper/documents', {
      method: 'POST', headers: { origin: 'https://example.org', 'Content-Type': 'application/json' }, body: '{}',
    })).status, 403);
  } finally {
    if (child.connected) child.send('shutdown');
    const [code] = await exit;
    await rm(root, { force: true, recursive: true, maxRetries: 3 });
    assert.equal(code, 0);
  }
});

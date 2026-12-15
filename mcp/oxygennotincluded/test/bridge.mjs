import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

/** 同一套断线测试可用于离线进程或已加载的测试存档。 */
export async function exercise(url, token, live = false) {
  const headers = { 'X-ONI-Control': token };
  const watchId = randomUUID();
  const requestId = randomUUID();
  const statusQuery = { group: 'status' };
  let client;

  /** 每次建立新 MCP 会话，不依赖旧客户端的本地状态。 */
  async function connect() {
    client = new Client({ name: 'oni-bridge-test', version: '1.0' });
    await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
  }

  /** 校验工具执行状态。 */
  async function call(name, args = {}, error = false) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(!!result.isError, error, name + ' ' + result.content[0].text.slice(0, 450));
    return result.structuredContent;
  }

  /** 主线程数据查询。 */
  async function query(...queries) {
    return (await call('oni_query', { queries })).results.map(row => row.data);
  }

  /** 读取 SSE 数据帧，允许心跳和分块。 */
  async function readEvent(response, kind) {
    let buffer = '';
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      while (buffer.includes('\n\n')) {
        const pos = buffer.indexOf('\n\n');
        const line = buffer.slice(0, pos).split('\n').find(s => s.startsWith('data: '));
        buffer = buffer.slice(pos + 2);
        if (line && JSON.parse(line.slice(6)).kind === kind) return JSON.parse(line.slice(6));
      }
    }
    throw new Error('SSE 连接结束');
  }

  await connect();
  try {
    const catalog = await call('oni_catalog');
    console.log('groups', catalog.groups.join(','), 'actions', Object.keys(catalog.actions).join(','));
    const [initial] = await query(statusQuery);
    assert.equal(initial.paused, true, '测试需要暂停的存档');
    if (live) {
      const [dupes] = await query({ group: 'duplicants' });
      const { x, y, world } = dupes.items[0];
      const [matched, missing] = await query({ group: 'duplicants', id: dupes.items[0].id },
        { group: 'resources', tag: 'not-a-real-resource' });
      assert.equal(matched.total, 1);
      assert.equal(typeof matched.items[0].breath, 'number');
      assert.equal(missing.present, false);
      const result = await call('oni_execute', { requestId: randomUUID(), actions: [
        { action: 'speed', args: { level: initial.speed === 1 ? 2 : 1 } },
        { action: 'speed', args: { level: initial.speed } },
      ] });
      assert.equal(result.results[1].result.speed, initial.speed);
      await call('oni_execute', { requestId: randomUUID(), actions: [
        { action: 'dig', args: { x: -1, y, world } }, { action: 'resume' },
      ] }, true);
      assert.equal((await query(statusQuery))[0].paused, true);
      const check = await query({ group: 'build_check', x, y, world, prefab: 'Ladder' });
      assert.equal(typeof check[0].allowed, 'boolean');
      const groups = catalog.groups.filter(g => !['mod_data', 'build_check', 'device_settings', 'recipe_orders', 'stock_settings'].includes(g));
      for (let i = 0; i < groups.length; i += 8) {
        const page = groups.slice(i, i + 8);
        const batch = await client.callTool({ name: 'oni_query', arguments: { queries: page.map(group => {
          // 按目录中的参数契约构造查询，只有分页组接受 limit。
          if (group === 'blueprint') return { group, prefab: 'Ladder' };
          if (group === 'consumable_rules') return { group, prefab: 'BasicPlantFood', world };
          if (['farm', 'room', 'machine', 'facility', 'navigation', 'mop_status', 'sandbox_sample'].includes(group)) return { group, x, y, world };
          if (group === 'survey') return { group, x, y, width: 2, height: 2 };
          if (group === 'power') return { group, x, y };
          if (['cells', 'pipes', 'layers'].includes(group)) return { group, x, y, width: 2, height: 2 };
          return ['view', 'status', 'difficulty', 'sandbox', 'crew', 'crew_skills', 'production_meter', 'conduit_meter', 'oxygen_report'].includes(group)
            ? { group } : { group, limit: 3 };
        }) } });
        const rows = batch.structuredContent.results;
        const values = rows.map((row, n) => {
          assert.ok(row.data, page[n] + ': ' + row.error);
          return row.data;
        });
        console.log(page.map((g, n) => g + '=' + (values[n].total ?? 'ok')).join(' '));
      }
      const [cells] = await query({ group: 'cells', x, y });
      assert.equal(cells.items[0].visible, true);
      await call('oni_query', { queries: [{ group: 'mod_data', provider: 'missing' }] }, true);
    }
    const partial = await call('oni_query', { queries: [statusQuery, { group: 'invalid' }] }, true);
    assert.equal(partial.results[0].data.paused, true);
    assert.ok(partial.results[1].error);
    await call('oni_execute', { requestId: randomUUID(), actions: [{ action: 'unknown' }] }, true);
    const before = (await call('oni_events')).last;
    const push = await fetch(new URL('events/', url), {
      headers: { ...headers, 'Last-Event-ID': String(before) }, signal: AbortSignal.timeout(9000),
    });
    const once = { id: watchId, query: statusQuery, path: 'paused', op: 'eq', value: true, once: true };
    await call('oni_watch', once);
    const notification = await readEvent(push, 'condition');
    assert.equal(notification.data.watchId, watchId);
    assert.equal((await call('oni_watches')).watches.some(w => w.spec.id === watchId), false);
    const cursor = (await call('oni_events')).last;
    const response = await fetch(new URL('events/?after=' + cursor, url), { headers, signal: AbortSignal.timeout(12000) });
    assert.equal(response.status, 200);
    const watch = { id: watchId, query: statusQuery, path: 'timeSeconds', op: 'gt', value: initial.timeSeconds + 1, action: 'pause' };
    await call('oni_watch', watch);
    const command = { requestId, actions: [{ action: 'resume' }] };
    const receipt = await call('oni_execute', command);
    assert.equal(receipt.results[0].result.paused, false);
    const frame = await readEvent(response, 'execution');
    assert.equal(frame.data.requestId, requestId);
    await client.close();
    await delay(2800);
    await connect();
    const log = await call('oni_events', { after: cursor });
    const triggers = log.events.filter(e => e.kind === 'condition' && e.data.watchId === watchId);
    assert.equal(triggers.length, 1);
    assert.equal(triggers[0].data.result.paused, true);
    assert.deepEqual(await call('oni_execute', command), receipt);
    await call('oni_execute', { requestId, actions: [{ action: 'pause' }] }, true);
    assert.equal((await query(statusQuery))[0].paused, true);
    assert.ok((await call('oni_watches')).watches.some(w => w.spec.id === watchId));
    assert.equal((await call('oni_unwatch', { id: watchId })).removed, true);
    console.log('SSE、断线自动暂停、重连补读和重复请求校验通过');
  } finally {
    await client.close().catch(() => {});
    await connect();
    try {
      await call('oni_execute', { requestId: randomUUID(), actions: [{ action: 'pause' }] });
      await call('oni_unwatch', { id: watchId });
      assert.equal((await query(statusQuery))[0].paused, true);
    } finally { await client.close(); }
  }
}

if (process.argv.includes('--exercise-live')) {
  const token = await readFile(process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt', 'utf8');
  await exercise(new URL('http://127.0.0.1:18741/mcp/'), token.trim(), true);
}

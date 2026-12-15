import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const client = new Client({ name: 'oni-activity', version: '1.0' });
const token = await readFile(process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt', 'utf8');
await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18741/mcp/'), {
  requestInit: { headers: { 'X-ONI-Control': token.trim() } },
}));

/** 兼容基础控制指令的纯文本回执。 */
async function call(name, args = {}, error = false) {
  const result = await client.callTool({ name, arguments: args });
  assert.equal(!!result.isError, error, name + ': ' + result.content[0].text.slice(0, 150));
  return result.structuredContent;
}

/** 截图文件在完整写入后可见。 */
async function capture(label) {
  await delay(700);
  const { path } = await call('oni_screenshot');
  for (let i = 0; i < 30; i++) {
    if ((await stat(path).catch(() => null))?.size > 0) { console.log(label, path); return; }
    await delay(200);
  }
  assert.fail('截图超时');
}

const watch = { id: '暂停验证-' + randomUUID().slice(0, 6), query: { group: 'status' },
  path: 'paused', op: 'eq', value: true, action: 'pause', once: true };
let dialog = false;
let restore;
try {
  const start = await call('oni_ui');
  assert.ok(!start.alert && !start.open && start.button);
  const query = { queries: [{ group: 'view' }, { group: 'status' }] };
  const [view, status] = (await call('oni_query', query)).results;
  assert.ok(status.data.paused);
  await call('oni_watches');
  await call('oni_messages');
  await delay(4600);
  const idle = await call('oni_ui');
  assert.equal(idle.operations, start.operations);
  assert.equal(idle.notification, 'AI助理正在待命');
  await call('oni_watch', watch);
  await delay(800);
  assert.equal((await call('oni_ui')).operations, start.operations + 2);
  const overlay = { action: 'overlay', args: { mode: 'oxygen' } };
  const command = { requestId: randomUUID(), actions: [overlay] };
  restore = { requestId: randomUUID(), actions: [{ action: 'overlay', args: { mode: view.data.overlay } }] };
  await call('oni_execute', command);
  await call('oni_execute', command);
  await capture('HUD');
  assert.equal((await call('oni_query', query)).results[0].data.overlay, 'oxygen');
  const current = await call('oni_ui');
  assert.equal(current.operations, start.operations + 3);
  assert.match(current.notification, /切换视图/);
  await call('oni_execute', restore);
  restore = null;
  const panel = await call('oni_ui', { tab: 'operations' });
  assert.equal(panel.tab, 'operations');
  assert.equal(panel.operations, start.operations + 4);
  await capture('HISTORY');
  await call('oni_ui', { open: false });
  await call('oni_alert', { text: '<b>test</b>' }, true);
  assert.ok((await call('oni_alert', { text: '氧气视图检查完成，游戏保持暂停。' })).shown);
  dialog = true;
  await call('oni_alert', { text: '不应叠加' }, true);
  assert.equal((await call('oni_ui')).operations, start.operations + 5);
  assert.ok((await call('oni_test_confirm')).confirmed);
  dialog = false;
  await call('oni_test_confirm', {}, true);
  console.log('查询隔离、待命、自动操作、去重、实时状态、操作历史及弹窗互斥通过');
} finally {
  try {
    if (dialog) await call('oni_test_confirm');
    if (restore) await call('oni_execute', restore);
    await call('oni_unwatch', { id: watch.id });
    await call('oni_ui', { open: false });
  } finally {
    try {
      await call('oni_pause');
      await delay(950);
      assert.equal((await call('oni_get_status')).paused, true);
    } finally { await client.close(); }
  }
}

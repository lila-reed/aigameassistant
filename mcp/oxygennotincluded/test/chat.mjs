import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

/** 仅在专用副本运行。会挤掉现有消息，不写入其他存档。 */
async function exercise() {
  const testName = 'Lila-Chat-Compat-20261213.sav';
  const log = await readFile(process.env.USERPROFILE + '/AppData/LocalLow/Klei/Oxygen Not Included/Player.log', 'utf8');
  const last = log.split('Loading save file: ').at(-1).split(/\r?\n/)[0];
  assert.ok(last.endsWith(testName) && log.includes('Loaded [' + last + ']'), '需要启动专用测试副本 ' + testName);
  const client = new Client({ name: 'chat-integration', version: '1.0' });
  const token = await readFile(process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt', 'utf8');
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18741/mcp/'), {
    requestInit: { headers: { 'X-ONI-Control': token.trim() } },
  }));
  /** 每次调用均检查 MCP 回执。 */
  async function call(name, args = {}) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, name);
    return result.structuredContent;
  }
  try {
    assert.equal((await call('oni_get_status')).paused, true);
    assert.equal((await call('oni_ui', { open: false })).button, true);
    if (process.argv.includes('--fill')) {
      for (let i = 0; i < 102; i++) await call('oni_send_message', { text: '容量验证 ' + i });
      await call('oni_test_reply', { text: '测试已完成！' });
      await call('oni_ui', { open: false });
    }
    const { messages } = await call('oni_messages');
    assert.equal(messages.length, 100);
    assert.ok(messages.slice(0, -1).every((m, i) => m.source === 'external' && m.text === '容量验证 ' + (i + 3)));
    assert.equal(messages.at(-1).source, 'game');
    assert.equal(messages.at(-1).text, '测试已完成！');
    assert.equal(new Set(messages.map(m => m.id)).size, 100);
    console.log('100 条消息及顺序、发送方向、唯一编号验证通过');
  } finally {
    try {
      await call('oni_pause');
      await delay(950);
      assert.equal((await call('oni_get_status')).paused, true);
    } finally { await client.close(); }
  }
}
await exercise();

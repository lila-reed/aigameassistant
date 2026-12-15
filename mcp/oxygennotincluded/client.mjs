#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const ENDPOINT = new URL('http://127.0.0.1:18741/mcp/');
const TOKEN_FILE = process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt';

/** 每次连接重新读取令牌，兼容游戏重启。 */
async function headers() {
  return { 'X-ONI-Control': (await readFile(TOKEN_FILE, 'utf8')).trim() };
}

/** 仅连接本机固定地址。MCP 请求失败不会自动重试写操作。 */
async function call(name, input) {
  const client = new Client({ name: 'lila-oni-cli', version: '0.5.0' });
  try {
    const requestInit = { headers: await headers(), redirect: 'error' };
    await client.connect(new StreamableHTTPClientTransport(ENDPOINT, { requestInit }));
    const result = await client.callTool({ name, arguments: input });
    console.log(JSON.stringify(result.structuredContent ?? result.content, null, 2));
    if (result.isError) process.exitCode = 1;
  } finally {
    await client.close();
  }
}

/** 持续订阅本地事件，断开后按已输出的最后序号重连。 */
async function listen(after) {
  if (!Number.isSafeInteger(after) || after < 0) throw new Error('Expected a non-negative cursor');
  let session;
  for (;;) {
    try {
      const response = await fetch(new URL('events/', ENDPOINT), {
        headers: { ...await headers(), 'Last-Event-ID': String(after) }, redirect: 'error',
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      let buffer = '';
      for await (const text of response.body.pipeThrough(new TextDecoderStream())) {
        buffer += text;
        while (buffer.includes('\n\n')) {
          const end = buffer.indexOf('\n\n');
          const line = buffer.slice(0, end).split('\n').find(row => row.startsWith('data: '));
          buffer = buffer.slice(end + 2);
          if (!line) continue;
          const entry = JSON.parse(line.slice(6));
          if (entry.gap || (session && session !== entry.session)) {
            console.error('事件窗口已变化，请重新查询游戏状态和现有订阅');
            if (entry.gap) { after = entry.first - 1; continue; }
          }
          session = entry.session;
          console.log(JSON.stringify(entry));
          after = entry.id;
        }
      }
    } catch (error) {
      console.error('事件流暂不可用，2 秒后重连', error.message);
    }
    await delay(2000);
  }
}

const [name = 'oni_catalog', input] = process.argv.slice(2);
try {
  if (name === 'listen') await listen(Number(input ?? 0));
  else await call(name, JSON.parse(input ?? '{}'));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

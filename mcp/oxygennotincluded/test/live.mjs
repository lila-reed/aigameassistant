#!/usr/bin/env node

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { readFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const execFileAsync = promisify(execFile);
const MCP_URL = new URL('http://127.0.0.1:18741/mcp/');
const TOTAL_TIMEOUT_MS = 180000;
const REQUEST_TIMEOUT_MS = 10000;
const POLL_INTERVAL_MS = 2000;
const QUIT_MODE = process.argv.includes('--quit');
const BACKGROUND_MODE = process.argv.includes('--background');

/** 限制单次 MCP 操作耗时。 */
function withTimeout(promise, label) {
  return Promise.race([
    promise,
    delay(REQUEST_TIMEOUT_MS, undefined, { ref: false }).then(() => { throw new Error(`${label} 超时`); }),
  ]);
}

/** 查询游戏进程是否仍然存在。 */
async function isGameRunning() {
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-Command',
    "if (Get-Process -Name OxygenNotIncluded -ErrorAction SilentlyContinue | Where-Object { $_.HasExited -ne $true -and $_.Threads.Count -gt 0 }) { 'running' } else { 'stopped' }"] , { windowsHide: true });
  return stdout.trim() === 'running';
}

/** 等待 MCP 服务就绪并完成 SDK 初始化。 */
async function connectClient(deadline, controlToken) {
  let lastError;
  while (Date.now() < deadline) {
    const client = new Client({ name: 'oni-live-test', version: '1.0.0' });
    try {
      const requestInit = controlToken ? { headers: { 'X-ONI-Control': controlToken } } : undefined;
      await withTimeout(client.connect(new StreamableHTTPClientTransport(MCP_URL, { requestInit })), 'MCP 初始化');
      return client;
    } catch (error) {
      lastError = error;
      await client.close().catch(() => {});
      await delay(Math.min(POLL_INTERVAL_MS, Math.max(1, deadline - Date.now())));
    }
  }
  throw new Error(`等待 MCP 服务超时：${lastError?.message ?? '无响应'}`);
}

/** 读取并打印焦点状态；--background 模式只允许在窗口失焦时执行控制。 */
async function getStatus(client) {
  const result = await withTimeout(client.callTool({ name: 'oni_get_status', arguments: {} }), '读取游戏状态');
  const status = result?.structuredContent ?? {};
  console.log(`状态 phase=${status.phase ?? (result?.isError ? 'blocked' : 'playing')} focused=${String(status.focused)}`);
  return { result, status };
}

function mayControl(status) {
  return !BACKGROUND_MODE || status.focused === false;
}

async function callControl(client, name, status) {
  if (!mayControl(status)) throw new Error(`${name} 被跳过：--background 要求 focused=false`);
  const result = await withTimeout(client.callTool({ name, arguments: {} }), name);
  if (result?.isError) throw new Error(`${name} 调用失败`);
  return result;
}

/** 等待主菜单/阻塞态或有效存档状态，以便安全退出。 */
async function waitForQuitReady(client, deadline) {
  while (Date.now() < deadline) {
    const { result, status } = await getStatus(client);
    if (!result?.isError && Number.isInteger(status.cycle) && status.cycle > 0) return { kind: 'save', status };
    if (result?.isError && (status.phase === 'menu' || status.phase === 'blocked')) return { kind: status.phase, status };
    await delay(Math.min(POLL_INTERVAL_MS, Math.max(1, deadline - Date.now())));
  }
  throw new Error('等待可退出状态超时');
}

/** --quit 仅排队一次正常退出，并等待游戏自行结束。 */
async function quitGame() {
  if (!(await isGameRunning())) {
    console.log('游戏未运行，无需退出');
    return;
  }
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const controlPath = `${process.env.LOCALAPPDATA}/Lila.OniMcp/control.txt`;
  const token = (await readFile(controlPath, 'utf8')).trim();
  if (!token) throw new Error('control.txt 中缺少控制令牌');
  const client = await connectClient(deadline, token);
  try {
    while (Date.now() < deadline) {
      const ready = await waitForQuitReady(client, deadline);
      if (!mayControl(ready.status)) {
        await delay(POLL_INTERVAL_MS);
        continue;
      }
      await callControl(client, 'oni_quit', ready.status);
      break;
    }
    if (Date.now() >= deadline) throw new Error('--background 等待窗口失焦超时');
    while (Date.now() < deadline) {
      if (!(await isGameRunning())) {
        console.log('游戏已正常退出');
        return;
      }
      await delay(POLL_INTERVAL_MS);
    }
    throw new Error('等待游戏退出超时');
  } finally {
    await client.close();
  }
}

/** 已读档的实机测试收尾时暂停并验证；菜单态不触发读档。 */
async function pauseAndVerify(client) {
  const { result, status } = await getStatus(client);
  if (result?.isError && ['menu', 'blocked', 'starting'].includes(status.phase)) return;
  if (result?.isError || !Number.isInteger(status.cycle)) throw new Error('无法获取存档状态并确认暂停');
  // 测试收尾优先保证暂停，即使此时又切回了前台。
  const reply = await withTimeout(client.callTool({ name: 'oni_pause', arguments: {} }), 'oni_pause');
  if (reply.isError) throw new Error('暂停请求失败');
  for (let attempt = 0; attempt < 10; attempt++) {
    await delay(750);
    const confirmed = await getStatus(client);
    if (!confirmed.result?.isError && confirmed.status.paused === true) return;
  }
  throw new Error('无法确认存档已暂停');
}

/** 正常实机探测；成功和失败都会尽力暂停当前存档。 */
async function runLiveTest() {
  if (!(await isGameRunning())) {
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command',
      "Start-Process 'steam://rungameid/457140' -WindowStyle Hidden"], { windowsHide: true });
  }
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const client = await connectClient(deadline);
  let failure;
  try {
    let loaded = false;
    let requested = false;
    while (Date.now() < deadline) {
      const { result, status } = await getStatus(client);
      if (!result?.isError && Number.isInteger(status.cycle) && status.cycle > 0 && mayControl(status)) { loaded = true; break; }
      if (result?.isError && status.phase === 'menu' && !requested && mayControl(status)) {
        requested = true;
        const load = await callControl(client, 'oni_load_latest', status);
        if (load?.isError) throw new Error('加载最近存档失败');
      } else if (result?.isError && !['starting', 'menu', 'blocked', 'loading', 'playing'].includes(status.phase)) {
        throw new Error(`游戏状态异常：${String(status.phase)}`);
      }
      await delay(POLL_INTERVAL_MS);
    }
    if (!loaded) throw new Error('等待游戏进入已加载状态超时');
    await delay(5500);
    const { stdout } = await withTimeout(execFileAsync(process.execPath, ['probe.mjs', MCP_URL.href], {
      cwd: import.meta.dirname, windowsHide: true,
    }), 'probe.mjs');
    console.log(stdout.trim());
  } catch (error) {
    failure = error;
  } finally {
    try { await pauseAndVerify(client); }
    catch (error) { console.error(error.message); failure ??= error; }
    await client.close();
  }
  if (failure) throw failure;
}

(QUIT_MODE ? quitGame() : runLiveTest()).catch((error) => {
  console.error(`实机测试失败：${error.message}`);
  process.exitCode = 1;
});

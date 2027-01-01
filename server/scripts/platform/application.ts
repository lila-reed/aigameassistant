import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { getLogManager, initializeLogManager, runWithLogRequestId } from '../../lilanode/server/scripts/utility/log_manager.js';
import { initializeAgentManager, getAgentManager } from '../../lilanode/server/scripts/agent_tools/mastra/agent_manager.js';
import { DATA_ROOT } from '../../lilanode/server/scripts/utility/data_paths.js';
import { openDatabase } from './database.js';
import { PluginHost } from './plugin_host.js';
import { loadPlugins } from './catalog.js';
import { route } from './http.js';
import { subscriptionLogins } from './settings_api.js';
import { grokLogins } from './grok_login.js';
import { stopAgentProbe } from './agent_probe.js';
import { DinoService } from './dinov3/service.js';
import config from '../../config/main.json' with { type: 'json' };

const HOST = '127.0.0.1';
const APP_DIRECTORY = join(DATA_ROOT, 'aigameassistant');

/** 只监听回环地址。关闭时先停止接收请求，等待各游戏结束，再释放共享服务。 */
export async function start() {
  const port = Number(process.env.PORT ?? config.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口无效');
  const host = new PluginHost(loadPlugins(config.plugins), config.disabledPlugins);
  const dino = new DinoService();
  const log = getLogManager();
  const server = createServer((request, response) => runWithLogRequestId(randomUUID(), () => {
    void route(host, dino, request, response).catch(error => {
      log.error('application', '请求处理失败', { error });
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  }));
  let database: ReturnType<typeof openDatabase> | undefined;
  let agents: ReturnType<typeof getAgentManager> | undefined;
  let closing = false;
  async function stop() {
    if (closing) return;
    closing = true;
    subscriptionLogins.stop();
    grokLogins.stop();
    stopAgentProbe();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    try {
      try { await host.stop(); }
      finally { await dino.close(); }
    } finally {
      try { await agents?.stop(); }
      finally {
        database?.close();
        log.close();
        if (process.connected) process.disconnect?.();
      }
    }
  }

  try {
    await mkdir(APP_DIRECTORY, { recursive: true });
    await initializeLogManager({ directory: join(APP_DIRECTORY, 'logs'), fileName: 'server.log', maxFileSizeBytes: 10485760 });
    database = openDatabase();
    // 无插件时系统设置也可测试模型，临时运行时无需创建持久化会话库。
    await initializeAgentManager({ storageDirectory: host.entries.length ? APP_DIRECTORY : ':memory:', loadGames: false });
    agents = getAgentManager();
    if (host.entries.length) host.mount();
    server.listen(port, HOST);
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('缺少监听地址');
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    if (process.send) {
      process.once('disconnect', stop);
      process.on('message', message => { if (message === 'shutdown') void stop(); });
      process.send({ port: address.port });
    }
    console.log('SERVER_READY: http://' + HOST + ':' + address.port);
    return { server, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

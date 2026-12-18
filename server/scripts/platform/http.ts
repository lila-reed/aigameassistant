import type { IncomingMessage, ServerResponse } from 'node:http';
import { realpath, readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { settingsApi } from './settings_api.js';
import { dinoApi } from './dinov3/api.js';
import type { DinoService } from './dinov3/service.js';
import type { PluginHost } from './plugin_host.js';

const PUBLIC_ROOT = fileURLToPath(new URL('../../resources/', import.meta.url));
const HOME = new Set([
  '/index.html', '/css/home.css', '/scripts/browser/home.js',
  '/html/settings.html', '/css/settings.css', '/scripts/browser/settings.js',
  '/html/dinov3_train.html', '/html/dinov3_test.html', '/css/dinov3.css',
  '/scripts/browser/dinov3.js', '/scripts/browser/dinov3_train.js', '/scripts/browser/dinov3_test.js',
  '/scripts/browser/dinov3_crop.js', '/scripts/browser/dinov3_gallery.js',
  '/scripts/browser/dinov3_labels.js', '/scripts/browser/dinov3_library.js',
]);
const TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'], ['.svg', 'image/svg+xml'],
]);

/** 免登录服务只接受本机同源请求，避免其他网页以玩家身份控制游戏。 */
function allowed(request: IncomingMessage) {
  const { host, origin, 'sec-fetch-site': site } = request.headers;
  const port = request.socket.localPort;
  const suffix = port === 80 ? '' : ':' + port;
  return (host === '127.0.0.1' + suffix || host === 'localhost' + suffix)
    && (!origin || origin === 'http://' + host)
    && (!site || site === 'same-origin' || site === 'none' || request.headers['sec-fetch-mode'] === 'navigate' && request.method === 'GET');
}

/** 只提供首页及已注册的静态文件，拒绝目录跳转、反斜杠与越界链接。 */
async function resource(host: PluginHost, pathname: string, response: ServerResponse, head: boolean) {
  const path = pathname === '/' ? '/index.html' : pathname;
  const root = HOME.has(path) ? PUBLIC_ROOT : host.resourceRoot(path);
  const type = TYPES.get(extname(path));
  if (!type || !/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.split('/').includes('..') || !root) return response.writeHead(404).end();
  const directory = await realpath(root).catch(() => undefined);
  const file = directory && await realpath(join(directory, path)).catch(() => undefined);
  if (!file || !file.startsWith(directory + sep)) return response.writeHead(404).end();
  const body = head ? undefined : await readFile(file);
  response.writeHead(200, { 'Content-Type': type }).end(body);
}

export async function route(host: PluginHost, dino: DinoService, request: IncomingMessage, response: ServerResponse) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Cache-Control', 'no-store');
  if (!allowed(request)) return response.writeHead(403).end();
  const url = URL.parse(request.url ?? '/', 'http://' + request.headers.host);
  if (!url || url.origin !== 'http://' + request.headers.host) return response.writeHead(400).end();
  if (url.pathname === '/api/dinov3' || url.pathname.startsWith('/api/dinov3/')) {
    return dinoApi(dino, request, url, response);
  }
  if (url.pathname === '/api/settings') {
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      const data = await settingsApi(request);
      if (data) return response.end(JSON.stringify(data));
      return response.writeHead(400).end(JSON.stringify({ error: '请检查服务商、模型和密钥设置。' }));
    } catch {
      return response.writeHead(400).end(JSON.stringify({ error: '无法处理设置，请检查输入和数据库。' }));
    }
  }
  const service = host.service(url.pathname);
  if (service) {
    const result = await service.handle(request, url);
    return response.writeHead(result.statusCode, result.headers).end(result.body);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405).end();
  if (url.pathname === '/api/assistants') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return response.end(JSON.stringify(host.entries));
  }
  let path;
  try { path = decodeURIComponent(url.pathname); }
  catch { return response.writeHead(400).end(); }
  return resource(host, path, response, request.method === 'HEAD');
}

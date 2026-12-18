import { isAbsolute } from 'node:path';
import type { IncomingMessage } from 'node:http';
import type { HTTPResponse } from '../../lilanode/server/scripts/contracts/http_response.js';

/** 游戏插件在当前进程内持有的工作实例。 */
interface GameService {
  handle(request: IncomingMessage, url: URL): Promise<HTTPResponse>;
  stop(): Promise<void>;
}

/** 游戏自带入口描述、独立 API 和可公开的静态资源。目录前缀须以斜杠结尾。 */
export interface GamePlugin {
  id: string;
  title: string;
  description: string;
  page: string;
  artwork: string;
  root: string;
  resourceRoot: string;
  resources: readonly string[];
  create(): GameService;
}

function matches(name: string, path: string) {
  return name === path || (name.endsWith('/') && path.startsWith(name));
}

/** 先校验路由归属，再启动实例。禁用游戏时也不发布其页面和资源。 */
export class PluginHost {
  private readonly services = new Map<string, GameService>();
  private readonly resources = new Map<string, GamePlugin>();
  private games: GamePlugin[];

  constructor(plugins: readonly GamePlugin[], disabled: readonly string[]) {
    const ids = new Set<string>();
    const roots = new Set<string>();
    for (const plugin of plugins) {
      if (!/^[a-z0-9_-]+$/.test(plugin.id) || ids.has(plugin.id) || roots.has(plugin.root) ||
          !/^\/api\/[a-z0-9_-]+$/.test(plugin.root) || ['/api/assistants', '/api/settings', '/api/dinov3'].includes(plugin.root)) {
        throw new Error('游戏标识或路由冲突 ' + plugin.id);
      }
      ids.add(plugin.id);
      roots.add(plugin.root);
    }
    // 已卸载插件的停用设置可以保留，重装后仍生效。
    this.games = plugins.filter(game => !disabled.includes(game.id));
    for (const game of this.games) {
      if (!isAbsolute(game.resourceRoot)) throw new Error('插件资源目录必须是绝对路径 ' + game.id);
      for (const path of [game.page, game.artwork, ...game.resources]) {
        if (!/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.includes('//') || path.split('/').some(part => part === '.' || part === '..')) {
          throw new Error('无效的插件资源路径 ' + path);
        }
        for (const [other, owner] of this.resources) {
          if (owner !== game && (matches(other, path) || matches(path, other))) throw new Error('插件资源冲突 ' + path);
        }
        this.resources.set(path, game);
      }
    }
  }

  /** 首页只接收展示信息。 */
  get entries() {
    return this.games.map(({ id, title, description, page, artwork }) => ({ id, title, description, page, artwork }));
  }

  mount() {
    this.games = this.games.filter(game => {
      try {
        this.services.set(game.root, game.create());
        return true;
      } catch (error) {
        // 有些插件在 create 中才加载依赖。缺包时一并撤下页面，避免留下不可用的入口。
        const code = (error as NodeJS.ErrnoException)?.code;
        if (code !== 'MODULE_NOT_FOUND' && code !== 'ERR_MODULE_NOT_FOUND') throw error;
        console.warn('[插件] 依赖缺失，已跳过', game.id, (error as Error).message);
        for (const [path, owner] of this.resources) if (owner === game) this.resources.delete(path);
        return false;
      }
    });
  }

  service(path: string) {
    return this.services.get(path.split('/', 3).join('/'));
  }

  resourceRoot(path: string) {
    for (const [name, game] of this.resources) if (matches(name, path)) return game.resourceRoot;
  }

  /** 一个插件关闭失败时，仍等待其他插件结束。 */
  async stop() {
    const results = await Promise.allSettled([...this.services.values()].map(async service => service.stop()));
    this.services.clear();
    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(result => result.reason), '游戏停止失败');
  }
}

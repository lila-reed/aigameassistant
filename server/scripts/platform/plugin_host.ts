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
  resources: readonly string[];
  create(): GameService;
}

/** 先校验路由归属，再启动实例。禁用游戏时也不发布其页面和资源。 */
export class PluginHost {
  private readonly services = new Map<string, GameService>();
  private readonly resources = new Set<string>();
  private readonly games: GamePlugin[];

  constructor(plugins: readonly GamePlugin[], disabled: readonly string[]) {
    const ids = new Set<string>();
    const roots = new Set<string>();
    for (const plugin of plugins) {
      if (ids.has(plugin.id) || roots.has(plugin.root) ||
          !/^\/api\/[a-z0-9_-]+$/.test(plugin.root) || ['/api/assistants','/api/settings'].includes(plugin.root)) {
        throw new Error('游戏标识或路由冲突 ' + plugin.id);
      }
      ids.add(plugin.id);
      roots.add(plugin.root);
    }
    for (const id of disabled) if (!ids.has(id)) throw new Error('未知游戏 ' + id);
    this.games = plugins.filter(game => !disabled.includes(game.id));
    for (const game of this.games) {
      for (const path of [game.page, game.artwork, ...game.resources]) this.resources.add(path);
    }
  }

  /** 首页只接收展示信息。 */
  get entries() {
    return this.games.map(({ id, title, description, page, artwork }) => ({ id, title, description, page, artwork }));
  }

  mount() {
    for (const game of this.games) this.services.set(game.root, game.create());
  }

  service(path: string) {
    return this.services.get(path.split('/', 3).join('/'));
  }

  publishes(path: string) {
    for (const name of this.resources) if (name === path || (name.endsWith('/') && path.startsWith(name))) return true;
    return false;
  }

  /** 一个插件关闭失败时，仍等待其他插件结束。 */
  async stop() {
    const results = await Promise.allSettled([...this.services.values()].map(async service => service.stop()));
    this.services.clear();
    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(result => result.reason), '游戏停止失败');
  }
}

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, join, resolve } from 'node:path';
import type { GamePlugin } from './plugin_host.js';

const load = createRequire(import.meta.url);
const packageName = /^(?:@[a-z0-9_-][a-z0-9._-]*\/)?[a-z0-9_-][a-z0-9._-]*$/;

/** 仅加载显式指定的可信包。开发工作区传入源码目录时替代部署清单。 */
export function loadPlugins(packages: readonly string[], directories = process.env.AI_ASSISTANT_PLUGIN_DIRS) {
  const games: GamePlugin[] = [];
  const development = directories !== undefined;
  const references = development ? directories.split(delimiter).filter(Boolean) : packages;
  for (const reference of new Set(references)) {
    try {
      let entry: string;
      if (development) {
        const manifest = join(reference, 'package.json');
        if (!existsSync(manifest)) continue; // 允许尚未实现的插件仓库。
        const { aigameassistant } = JSON.parse(readFileSync(manifest, 'utf8'));
        if (!aigameassistant?.source) continue;
        entry = resolve(reference, aigameassistant.source);
      } else {
        if (!packageName.test(reference)) throw new Error('请配置 npm 包名');
        entry = load.resolve(reference);
      }
      const { plugin } = load(entry);
      if (!plugin || typeof plugin.create !== 'function' || !Array.isArray(plugin.resources) ||
          !['id', 'title', 'description', 'page', 'artwork', 'root', 'resourceRoot'].every(key => typeof plugin[key] === 'string')) {
        throw new Error('缺少有效的 plugin 导出');
      }
      games.push(plugin);
    } catch (error) {
      console.warn('[插件] 无法加载，已跳过', reference, error instanceof Error ? error.message : error);
    }
  }
  return games;
}

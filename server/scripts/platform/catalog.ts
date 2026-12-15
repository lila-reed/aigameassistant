import type { GamePlugin } from './plugin_host.js';
import { ONI_HELPER } from '../ai_game_helper/lila_oni_mcp/plugin.js';

/** 只有装配清单引用具体游戏，各插件互相独立。 */
export const GAMES: readonly GamePlugin[] = [ONI_HELPER];

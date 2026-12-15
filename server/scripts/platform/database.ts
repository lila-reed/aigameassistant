import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { initializeSqliteManager, getSqliteManager } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';
import { DATA_ROOT } from '../../lilanode/server/scripts/utility/data_paths.js';
import config from '../../config/main.json' with { type: 'json' };

/** 可复用既有 SQLite、密钥与存档记录。启动不需要玩家或 AI 用户。 */
export function openDatabase() {
  mkdirSync(DATA_ROOT, { recursive: true });
  initializeSqliteManager(process.env.ASSISTANT_DATABASE_FILE || join(DATA_ROOT, config.databaseFileName));
  return getSqliteManager();
}

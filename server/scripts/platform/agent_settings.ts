import { createHash } from 'node:crypto';
import { getSqliteManager, registerSqliteExtension } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import type { ModelRoute } from '../../lilanode/server/scripts/sqlite/model_store.js';

const EXTENSION = 'game_assistant_settings';

/** 每个 Agent 配置直接指定模型，运行时从服务商目录派生可用后端。 */
export interface AgentConfig extends ModelRoute {
  id: number;
  name: string;
}

/** 游戏助手共用的配置目录。只在首次迁移时读取旧路由，之后与用户表无关。 */
export class AgentSettings {
  constructor(private readonly db: SqliteDatabase) {}

  /** 只在迁移时计算旧版标识，已连接的存档和历史线程可继续使用。 */
  private migrateRoutes() {
    if (this.read('routes_imported') === true) return;
    const ids: Record<string, string> = {};
    const routes = this.db.prepare('SELECT user_id,provider,model FROM model_routes ORDER BY user_id,route_order')
      .all() as (ModelRoute & { user_id: number })[];
    const insert = this.db.prepare('INSERT OR IGNORE INTO assistant_agents(name,provider,model) VALUES(?,?,?)');
    for (const { user_id: aiUserId, provider, model } of routes) {
      insert.run(model, provider, model);
      const keys: { id?: number }[] = provider.startsWith('codex:') ? [{}] :
        this.db.prepare('SELECT id FROM model_api_keys WHERE provider=?').all(provider) as {id: number}[];
      for (const { id: keyId } of keys) {
        for (const runtime of ['codex', 'mastra']) {
          const profile = { runtime, provider, model, keyId };
          ids[JSON.stringify(profile)] ??= createHash('sha256').update(JSON.stringify({ aiUserId, ...profile })).digest('hex');
        }
      }
    }
    this.save('legacy_model_ids', ids);
    this.db.exec("INSERT INTO assistant_settings VALUES ('routes_imported','true')");
  }

  initialize() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS assistant_agents (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
        provider TEXT NOT NULL, model TEXT NOT NULL, UNIQUE(provider, model)
      );
      CREATE TABLE IF NOT EXISTS assistant_settings (
        name TEXT PRIMARY KEY, value TEXT NOT NULL
      );
    `);
    this.db.exec('SAVEPOINT migrate_agent_settings');
    try {
      this.migrateRoutes();
      this.db.exec('RELEASE migrate_agent_settings');
    } catch (error) {
      this.db.exec('ROLLBACK TO migrate_agent_settings; RELEASE migrate_agent_settings');
      throw error;
    }
  }

  list() {
    return this.db.prepare('SELECT id, name, provider, model FROM assistant_agents ORDER BY id').all() as AgentConfig[];
  }

  put(name: string, provider: string, model: string) {
    this.db.prepare('INSERT INTO assistant_agents(name, provider, model) VALUES (?, ?, ?) ' +
      'ON CONFLICT(provider,model) DO UPDATE SET name=excluded.name').run(name, provider, model);
  }

  remove(id: number) {
    this.db.prepare('DELETE FROM assistant_agents WHERE id = ?').run(id);
  }

  read(name: string) {
    const row = this.db.prepare('SELECT value FROM assistant_settings WHERE name=?').get(name) as {value: string} | undefined;
    return row ? JSON.parse(row.value) : {};
  }

  save(name: string, value: object) {
    this.db.prepare('INSERT OR REPLACE INTO assistant_settings(name,value) VALUES (?,?)').run(name, JSON.stringify(value));
  }
}

registerSqliteExtension(EXTENSION, db => new AgentSettings(db));

export function agentSettings() {
  return getSqliteManager().extension<AgentSettings>(EXTENSION);
}

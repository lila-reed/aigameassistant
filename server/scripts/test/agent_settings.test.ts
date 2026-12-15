import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { AgentSettings } from '../platform/agent_settings.js';

/** 旧库里的同一连接可能由多个角色使用。升级只导入一次，保留旧监听标识。 */
test('Agent 配置去重导入，删除旧路由后仍可使用，重启不复活已删除配置', t => {
  const Database = createRequire(import.meta.url)('better-sqlite3') as new (file: string) => SqliteDatabase;
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE model_routes(user_id INTEGER, route_order INTEGER, provider TEXT, model TEXT);
    INSERT INTO model_routes VALUES (7,1,'provider','chat'),(9,1,'provider','chat'),(9,2,'codex:local','dev');
    CREATE TABLE model_api_keys(id INTEGER,provider TEXT);
    INSERT INTO model_api_keys VALUES (42,'provider');
  `);
  const settings = new AgentSettings(db);
  settings.initialize();
  assert.equal(settings.list().length, 2);
  const profile = { runtime: 'mastra', provider: 'provider', model: 'chat', keyId: 42 };
  const oldId = createHash('sha256').update(JSON.stringify({ aiUserId: 7, ...profile })).digest('hex');
  assert.equal(settings.read('legacy_model_ids')[JSON.stringify(profile)], oldId);
  settings.remove(settings.list().find(agent => agent.model === 'dev')!.id);
  db.exec('DROP TABLE model_routes');
  const next = new AgentSettings(db);
  next.initialize();
  assert.deepEqual(next.list().map(agent => agent.model), ['chat']);
  next.put('重命名', 'provider', 'chat');
  assert.deepEqual(next.list().map(agent => agent.name), ['重命名']);
});

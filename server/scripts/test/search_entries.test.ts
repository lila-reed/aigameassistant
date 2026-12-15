import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSqliteManager, initializeSqliteManager } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';
import {
  DEFAULT_SETTINGS, SEARCH_ENTRIES, SEARCH_ENTRY, readGlmSearchKey, searchEntries, searchSettings,
} from '../../lilanode/server/scripts/agent_tools/search/settings.js';
import { changeLocalSearchEntry } from '../platform/search_entries.js';

test('旧 GLM 设置只在首次成功修改时迁移，切换和删除后按连接隔离密钥', t => {
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  t.after(() => db.close());
  const settings = { ...DEFAULT_SETTINGS, provider: 'glm', domain: 'example.org', maxCalls: 6 };
  db.models.addKey('internal:search-settings', JSON.stringify(settings));
  db.models.addKey('internal:glm-search-key', 'legacy-key');
  assert.equal(searchEntries().activeId, 'glm');
  assert.equal(changeLocalSearchEntry({ action: 'activate', id: 'missing' }), undefined);
  assert.equal(db.models.keyIds(SEARCH_ENTRIES).length, 0);
  const value = SEARCH_ENTRY.parse({ name: '旧连接', settings });
  assert.ok(changeLocalSearchEntry({ action: 'save', id: 'glm', value }));
  assert.deepEqual(db.models.listKeys().map(row => row.provider), [SEARCH_ENTRIES]);
  const snapshot = searchSettings();
  assert.deepEqual(snapshot, { ...settings, hasKey: true, entryId: 'glm' });
  const second = SEARCH_ENTRY.parse({ name: '新连接', settings: { ...settings, apiKey: 'second-key' } });
  const id = changeLocalSearchEntry({ action: 'save', value: second })?.entries.at(-1)?.id;
  assert.ok(id);
  assert.ok(changeLocalSearchEntry({ action: 'activate', id }));
  assert.equal(readGlmSearchKey(), 'second-key');
  assert.equal(readGlmSearchKey(snapshot.entryId), 'legacy-key');
  assert.ok(changeLocalSearchEntry({ action: 'delete', id: 'glm' }));
  assert.equal(readGlmSearchKey(snapshot.entryId), undefined);
  assert.equal(readGlmSearchKey(), 'second-key');
});

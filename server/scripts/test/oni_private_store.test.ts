import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { OniMemoryStore } from '../ai_game_helper/lila_oni_mcp/sqlite/oni_memory_store.js';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const REQUIRE = createRequire(import.meta.url);
const DATABASE_CONSTRUCTOR = REQUIRE('better-sqlite3') as new (path: string) => SqliteDatabase;

/** 打开并初始化独立的私有记忆测试库。 */
function openStore(path: string) {
  const database = new DATABASE_CONSTRUCTOR(path);
  const store = new OniMemoryStore(database);
  store.initialize();
  return { store, close: () => database.close() };
}

test('OniMemoryStore shares memory across compatibility owner parameters and persists across restart', () => {
  const directory = mkdtempSync(join(tmpdir(), 'aiparadise-oni-memory-'));
  const path = join(directory, 'oni-memory.sqlite');
  try {
    let fixture = openStore(path);
    const { store } = fixture;
    store.put(1, '', 'pref', '{"kind":"preference"}');
    store.put(1, 'save-a', 'one', '{"v":1}');
    store.put(1, 'save-a', 'two', '{"v":2}');
    store.put(1, 'save-b', 'one', '{"v":3}');
    store.put(2, 'save-a', 'one', '{"v":4}');
    store.put(1, 'save-a', 'one', '{"v":5}');
    assert.equal(store.read(1, 'save-a', 'one'), '{"v":5}');
    assert.equal(store.read(1, 'save-b', 'missing'), undefined);
    assert.deepEqual(store.list(1, ''), ['{"kind":"preference"}']);
    assert.deepEqual(store.list(1, 'save-a'), ['{"kind":"preference"}', '{"v":5}', '{"v":2}']);
    assert.deepEqual(store.list(1, 'save-b'), ['{"kind":"preference"}', '{"v":3}']);
    assert.deepEqual(store.list(2, 'save-a'), ['{"kind":"preference"}', '{"v":5}', '{"v":2}']);
    store.remove(1, 'save-a', 'two');
    assert.deepEqual(store.list(1, 'save-a'), ['{"kind":"preference"}', '{"v":5}']);
    fixture.close();

    fixture = openStore(path);
    assert.deepEqual(fixture.store.list(1, 'save-a'), ['{"kind":"preference"}', '{"v":5}']);
    assert.deepEqual(fixture.store.list(1, ''), ['{"kind":"preference"}']);
    fixture.store.appendHistory(0, '', 'shared', '{"action":"add","n":1}');
    fixture.store.appendHistory(0, '', 'shared', '{"action":"remove","n":2}');
    fixture.store.appendHistory(1, '', 'private', '{"scope":"preference"}');
    fixture.store.appendHistory(1, 'save-a', 'private', '{"scope":"save-a"}');
    fixture.store.appendHistory(2, 'save-a', 'private', '{"scope":"other-user"}');
    assert.deepEqual(fixture.store.history(0, '', 'shared'), ['{"action":"remove","n":2}', '{"action":"add","n":1}']);
    assert.deepEqual(fixture.store.history(1, 'save-a', 'private'), ['{"scope":"other-user"}', '{"scope":"save-a"}']);
    assert.deepEqual(fixture.store.historyHeads(1, 'save-a'), ['{"scope":"preference"}', '{"action":"remove","n":2}', '{"scope":"other-user"}']);
    assert.deepEqual(fixture.store.historyHeads(2, ''), ['{"scope":"preference"}', '{"action":"remove","n":2}']);
    assert.deepEqual(fixture.store.historyHeads(0, ''), ['{"scope":"preference"}', '{"action":"remove","n":2}']);
    assert.equal(fixture.store.read(1, "save-a' OR 1=1 --", 'private'), undefined);
    assert.throws(() => fixture.store.transaction(() => {
      fixture.store.appendHistory(1, '', 'rollback', '{"n":1}');
      throw new Error('rollback');
    }), /rollback/);
    assert.deepEqual(fixture.store.history(1, '', 'rollback'), []);
    fixture.close();

    fixture = openStore(path);
    assert.deepEqual(fixture.store.history(0, '', 'shared'), ['{"action":"remove","n":2}', '{"action":"add","n":1}']);
    assert.deepEqual(fixture.store.history(1, '', 'rollback'), []);
    fixture.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('ONI extension provides memory without changing the shared manager', () => {
  initializeSqliteManager(':memory:');
  const manager = getSqliteManager();
  assert.equal(Object.hasOwn(manager, 'oniMemory'), false);
  getOniStore(manager).memory.put(7, '', 'pref', '{"v":1}');
  assert.deepEqual(getOniStore(manager).memory.list(7, ''), ['{"v":1}']);
  manager.close();
});

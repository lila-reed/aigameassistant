import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { OniDutyStore, type DutyGoal } from '../ai_game_helper/lila_oni_mcp/sqlite/oni_duty_store.js';

const REQUIRE = createRequire(import.meta.url);
const DATABASE_CONSTRUCTOR = REQUIRE('better-sqlite3') as new (path: string) => SqliteDatabase;

/** 打开启用外键的隔离测试库。 */
function openStore(path: string) {
  const database = new DATABASE_CONSTRUCTOR(path);
  database.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY)');
  const store = new OniDutyStore(database);
  store.initialize();
  return { store, database, close: () => database.close() };
}

test('Oni duty is shared across accounts while goals remain scoped by save', () => {
  const directory = mkdtempSync(join(tmpdir(), 'aiparadise-oni-duty-'));
  const path = join(directory, 'duty.sqlite');
  let close: (() => void) | undefined;
  try {
    let fixture = openStore(path);
    close = fixture.close;
    fixture.database.prepare('INSERT INTO users(id) VALUES(?)').run(1);
    fixture.database.prepare('INSERT INTO users(id) VALUES(?)').run(2);
    const { store } = fixture;
    store.bind({ owner: 1, saveId: 'save-a', model: 'model', librarian: 'bot', checkpoint: '{"tick":1}' });
    store.bind({ owner: 2, saveId: 'save-b', model: 'm', librarian: 'b', checkpoint: '{}' });
    assert.equal(store.binding()?.saveId, 'save-b');
    store.bind({ owner: 1, saveId: 'save-a', model: 'model', librarian: 'bot', checkpoint: '{"tick":1}' });
    assert.equal(store.checkpoint(2, 'save-a', '{}'), true);
    assert.equal(store.checkpoint(1, 'save-b', '{}'), false);
    assert.equal(store.checkpoint(1, 'save-a', '{"tick":2}'), true);
    const goal = (id: string, priority: number, updated: number): DutyGoal => ({
      id,
      text: id,
      priority,
      state: 'ready',
      note: '',
      updated,
    });
    store.putGoal(1, 'save-a', goal('old', 1, 1));
    store.putGoal(1, 'save-a', goal('high', 4, 9));
    store.putGoal(1, 'save-a', goal('early', 1, 0));
    store.putGoal(1, 'save-b', goal('other-save', 99, 0));
    store.putGoal(2, 'save-a', goal('other-user', 99, 0));
    assert.deepEqual(
      store.goals(1, 'save-a').map(({ id }) => id),
      ['other-user', 'high', 'early', 'old'],
    );
    assert.equal(store.removeGoal(1, 'save-b', 'old'), false);
    close();
    close = undefined;

    fixture = openStore(path);
    close = fixture.close;
    assert.deepEqual(fixture.store.binding(), {
      owner: 1,
      saveId: 'save-a',
      model: 'model',
      librarian: 'bot',
      checkpoint: '{"tick":2}',
    });
    assert.equal(fixture.store.goals(2, 'save-a').length, 4);
    assert.equal(fixture.store.unbind(2), true);
    fixture.store.bind({ owner: 1, saveId: 'save-a', model: 'model', librarian: 'bot', checkpoint: '{}' });
    fixture.store.reset();
    fixture.store.initialize();
    assert.equal(fixture.store.binding(), undefined);
    assert.deepEqual(fixture.store.goals(1, 'save-a'), []);
  } finally {
    close?.();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('deleting an account does not delete shared duty data and schemas have no user FK', () => {
  const directory = mkdtempSync(join(tmpdir(), 'aiparadise-oni-duty-fk-'));
  const path = join(directory, 'duty.sqlite');
  const fixture = openStore(path);
  try {
    fixture.database.prepare('INSERT INTO users(id) VALUES(?)').run(3);
    fixture.store.bind({ owner: 3, saveId: 's', model: 'm', librarian: 'l', checkpoint: '{}' });
    fixture.store.putGoal(3, 's', { id: 'g', text: 'x', priority: 1, state: 'waiting', note: '', updated: 1 });
    assert.deepEqual(fixture.database.prepare('PRAGMA foreign_key_list(oni_duty_binding)').all(), []);
    assert.deepEqual(fixture.database.prepare('PRAGMA foreign_key_list(oni_duty_goals)').all(), []);
    fixture.database.prepare('DELETE FROM users WHERE id=?').run(3);
    assert.equal(fixture.store.binding()?.saveId, 's');
    assert.equal(fixture.store.goals(3, 's').length, 1);
  } finally {
    fixture.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

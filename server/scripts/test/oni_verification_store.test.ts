import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { OniMemoryStore, type VerificationRow } from '../ai_game_helper/lila_oni_mcp/sqlite/oni_memory_store.js';

const REQUIRE = createRequire(import.meta.url);
const DATABASE_CONSTRUCTOR = REQUIRE('better-sqlite3') as new (path: string) => SqliteDatabase;

/** 打开单独的验收记录测试库。 */
function openStore(path: string) {
  const database = new DATABASE_CONSTRUCTOR(path);
  const store = new OniMemoryStore(database);
  store.initialize();
  return { store, close: () => database.close() };
}

test('Oni verification records use one shared partition and remain scoped by save/card', () => {
  const directory = mkdtempSync(join(tmpdir(), 'aiparadise-oni-verification-'));
  const path = join(directory, 'verification.sqlite');
  let closeDatabase: (() => void) | undefined;
  try {
    const fixture = openStore(path);
    closeDatabase = fixture.close;
    const { store } = fixture;
    const row = (id: string, owner: number, saveId: string, memoryId: string, pending: boolean): VerificationRow => ({
      id,
      owner,
      saveId,
      memoryId,
      pending,
      payload: JSON.stringify({ id }),
    });
    store.putVerification(row('one-a', 1, 'save-a', 'card-a', true));
    store.putVerification(row('one-b', 1, 'save-a', 'card-b', false));
    store.putVerification(row('two-a', 2, 'save-a', 'card-b', true));
    store.putVerification(row('one-other-save', 1, 'save-b', 'card-a', true));
    store.putVerification(row('one-a', 1, 'save-a', 'card-a', false));
    store.putVerification({ ...row('one-a-updated', 1, 'save-a', 'card-a', false), payload: '{"done":true}' });

    assert.deepEqual(
      store.verifications(1, 'save-a').sort((a, b) => a.id.localeCompare(b.id)),
      [
        row('one-a', 1, 'save-a', 'card-a', false),
        {
          id: 'one-a-updated',
          owner: 1,
          saveId: 'save-a',
          memoryId: 'card-a',
          pending: false,
          payload: '{"done":true}',
        },
        row('one-b', 1, 'save-a', 'card-b', false),
        row('two-a', 1, 'save-a', 'card-b', true),
      ],
    );
    assert.deepEqual(store.verifications(2, 'save-a', 'card-b'), [
      row('two-a', 1, 'save-a', 'card-b', true),
      row('one-b', 1, 'save-a', 'card-b', false),
    ]);
    assert.deepEqual(store.verifications(1, "save-a' OR 1=1 --"), []);
    assert.deepEqual(
      store.pendingVerifications().map(({ id }) => id),
      ['two-a', 'one-other-save'],
    );

    fixture.close();
    closeDatabase = undefined;
    const reopened = openStore(path);
    closeDatabase = reopened.close;
    assert.equal(reopened.store.verifications(1, 'save-a')[0].pending, false);
    reopened.store.reset();
    reopened.store.initialize();
    assert.deepEqual(reopened.store.pendingVerifications(), []);
    reopened.close();
    closeDatabase = undefined;
  } finally {
    closeDatabase?.();
    rmSync(directory, { recursive: true, force: true });
  }
});

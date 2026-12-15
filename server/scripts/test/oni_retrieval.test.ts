import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CARD, MemoryShelf, SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const SCOPE = { owner: 1, saveId: 'a', session: 's', sandbox: false, levels: { CalorieBurn: 'Default' } };

/** 构造离线检索样本，不依赖或复用 Git 版游戏知识卡。 */
function sample(title: string, tags: string[], text: string) {
  return CARD.parse({
    id: randomUUID(), layer: 'foundation', summaryModel: 'fixture', title, tags, text,
    environment: [], difficulty: 'all', version: 1, updated: '2026-12-15T00:00:00.000Z', source: 'fixture',
  });
}

test('检索和目录使用隔离的小型离线样本', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'oni-retrieval-'));
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  const lib = new SharedLibrary(dir, false);
  const pump = sample('液泵支路查漏', ['LiquidPump', '水管', '漏水'], '先核对液泵运行状态，再查相邻管道和存储目标。');
  const compost = sample('堆肥堆输出核对', ['堆肥堆', '污染土'], '比较投入物、工作状态与复制人取用的污染土。');
  lib.change(pump);
  lib.change(compost);
  const shelf = new MemoryShelf(SCOPE, lib, getOniStore(db).memory, randomUUID());
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  assert.equal(lib.cards.size, 2);
  assert.equal(shelf.catalog().length, 2);
  assert.equal(shelf.context('LiquidPump')[0]?.id, pump.id);
  assert.equal(shelf.context('液泵支路查漏')[0]?.id, pump.id);
  assert.equal(shelf.context('复制人污染土')[0]?.id, compost.id);
  for (const query of ['调整画面亮度', '当前时间是多少', '《缺氧》MOD 连上了吗', 'LiquidPumpFake'])
    assert.deepEqual(shelf.context(query), [], query);

  for (let i = 0; i < 100; i++)
    lib.change({ ...pump, id: randomUUID(), title: '无关样本' + i, tags: ['其他设施'], text: 'LiquidPump 只在正文中提及。' });
  assert.deepEqual(shelf.context('LiquidPump').map(card => card.id), [pump.id]);

  for (let i = 0; i < 100; i++)
    lib.change({ ...pump, id: randomUUID(), title: '候选' + i, tags: ['精确候选'], text: '候选内容'.repeat(40) });
  const chosen = shelf.context('精确候选');
  assert.equal(chosen.length, 2);
  assert.ok(chosen.map(card => card.text).join('\n').length <= 520);
});

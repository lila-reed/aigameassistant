import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { MemoryShelf, SharedLibrary, type Card } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { manageLibrary } from '../ai_game_helper/lila_oni_mcp/library_admin.js';

test.before(() => initializeSqliteManager(':memory:'));
test.after(() => getSqliteManager().close());
const scope = {
  owner: 8123,
  saveId: 'restore-save-a',
  session: 'restore-session',
  sandbox: true,
  timeline: { world: 0, cycle: 18, timeSeconds: 540 },
  levels: { CalorieBurn: 'Default' },
};
const entry = (layer: Card['layer'], id: string, title: string) => ({
  layer,
  id,
  title,
  text: title + ' body',
  tags: [title],
  difficulty: 'all' as const,
  environment: [],
  summaryModel: 'gpt-6.1-terra',
  version: 1,
  updated: new Date().toISOString(),
  source: 'trusted-source',
});

test('管理员可按历史唯一键恢复快照为新版本，删除恢复、锁冲突和私有隔离有效', (t) => {
  const db = getOniStore().memory;
  const dir = mkdtempSync(join(tmpdir(), 'oni-restore-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const shared = new SharedLibrary(dir);
  const shelf = new MemoryShelf(scope, shared, db, randomUUID());
  const admin = (body: unknown) => manageLibrary(shelf, db, body);
  const original = shelf.commit(
    entry('practice', randomUUID(), 'Original'),
    undefined,
    false,
    {
      source: 'function solve(input){return input;}',
      examples: [
        { input: 1, expected: 1 },
        { input: 2, expected: 2 },
      ],
    },
    { actor: 'admin', reason: 'initial', verdict: 'success' },
    true,
  );
  const id = original.id;
  const initialHistoryId = (shelf.history(id, 'practice')[0] as any).historyId;
  shelf.commit(entry('practice', id, 'Changed'), original, false, undefined, {
    actor: 'admin',
    reason: 'edit',
    verdict: 'failure',
  });
  const changed = shelf.catalog().find((card) => card.id === id)!;
  const historyId = (shelf.history(id, 'practice')[0] as any).historyId;
  const restoredResult = admin({
    action: 'restore',
    id,
    version: changed.version,
    historyId: initialHistoryId,
    reason: '恢复经核实版本',
  }) as any;
  assert.equal(restoredResult.version, changed.version + 1);
  const restored = shelf.catalog().find((card) => card.id === id)!;
  assert.equal(restored.title, 'Original');
  assert.equal(restored.archived, true, '恢复停用状态，不会强行启用');
  assert.deepEqual(restored.stats, changed.stats, '恢复时保留当前累计成功和反例');
  assert.deepEqual(restored.script, original.script, '恢复完整脚本授权与用例');
  assert.equal((shelf.history(id, 'practice')[0] as any).adminId, scope.owner);
  assert.equal((shelf.history(id, 'practice')[0] as any).actor, 'admin');
  assert.equal((shelf.history(id, 'practice')[0] as any).restoredFrom, initialHistoryId);
  assert.throws(() => admin({ action: 'restore', id, version: changed.version, historyId, reason: 'stale' }), /变更/);

  const privateCard = shelf.commit(entry('save', randomUUID(), 'Private'), undefined, false, undefined, {
    actor: 'admin',
    reason: 'create',
  });
  const privateId = privateCard.id;
  shelf.commit(entry('save', privateId, 'Private revised'), privateCard, false, undefined, {
    actor: 'admin',
    reason: 'revise',
  });
  const privateHistoryId = (shelf.history(privateId, 'save')[1] as any).historyId;
  shelf.commit(
    entry('save', privateId, 'Private revised'),
    shelf.catalog().find((card) => card.id === privateId),
    true,
    undefined,
    { actor: 'admin', reason: 'remove' },
  );
  const deletedHead = JSON.parse(db.historyHeads(1, scope.saveId).find((row) => JSON.parse(row).id === privateId)!);
  assert.equal(deletedHead.after, undefined);
  const revived = admin({
    action: 'restore',
    id: privateId,
    version: 2,
    historyId: privateHistoryId,
    reason: '撤销误删',
    saveId: scope.saveId,
    session: scope.session,
  }) as any;
  assert.equal(revived.version, 3);
  assert.equal(shelf.catalog().find((card) => card.id === privateId)?.title, 'Private', '恢复所选的历史快照');
  const other = new MemoryShelf({ ...scope, owner: scope.owner + 1 }, shared, db, randomUUID());
  assert.equal(other.catalog().some((card) => card.id === privateId), true);
  const otherSave = new MemoryShelf({ ...scope, owner: scope.owner + 1, saveId: 'another-save' }, shared, db, randomUUID());
  assert.equal(otherSave.catalog().some((card) => card.id === privateId), false);
});

test('任务命中、改版、停用即时生效，手动拆分和合并保留反例与历史，不复制统计', (t) => {
  const manager = getSqliteManager(),
    db = getOniStore(manager).memory;
  const dir = mkdtempSync(join(tmpdir(), 'oni-knowledge-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const shared = new SharedLibrary(dir);
  const live = { ...scope, owner: scope.owner + 2, saveId: scope.saveId + '-edit', build: 'U60-A', dlc: 'base', modVersion: '0.13.0' };
  const shelf = new MemoryShelf(live, shared, db, randomUUID());
  const invoke = (body: unknown) =>
    manageLibrary(shelf, db, body) as { id: string; created: string[]; version: number };
  const content = (title: string) => ({
    title,
    layer: 'practice' as const,
    tags: ['水泵'],
    text: title + ' 水泵检查',
    environment: [],
    difficulty: 'all' as const,
    summaryModel: 'gpt-6.1-terra',
  });
  const base = shelf.commit(content('断电'), undefined, false, undefined, { reason: '核实', verdict: 'success' });
  assert.equal(base.metrics?.lastVersion?.dlc, 'base');
  const first = shelf.trace(base, '检查水泵运行情况', 'context');
  assert.ok(first?.reasons.includes('标签匹配'));
  assert.equal(shelf.trace(base, '水泵', 'search'), undefined);
  assert.equal(db.hits(live.owner, live.saveId).length, 1);
  assert.equal(db.hits(live.owner, 'different').length, 0);
  assert.equal(db.hits(live.owner + 1, live.saveId).length, 1);
  const newer = new MemoryShelf({ ...live, modVersion: '0.14.0' }, shared, db, randomUUID());
  assert.equal(newer.search(base.id)[0].review, 'review');
  const head = shelf.commit(content('过载'), base, false, undefined, { reason: '反例', verdict: 'failure' });
  assert.equal(newer.stillCurrent([base]), false);
  assert.equal(newer.search(base.id)[0].review, 'disputed');
  const split = {
    action: 'split',
    id: base.id,
    version: head.version,
    reason: '两种故障分别核实',
    content: content('线路'),
    part: content('检修'),
  };
  assert.throws(() => invoke({ ...split, part: content('线路') }), /已有/);
  assert.equal(shelf.catalog().length, 1);
  assert.equal(new SharedLibrary(dir).cards.size, 1);
  assert.equal(shelf.history(base.id, 'practice').length, 2);
  const result = invoke(split);
  assert.equal(newer.get(base.id), undefined);
  assert.equal(shelf.catalog().find((c) => c.id === base.id)?.stats?.failure, 1);
  assert.equal(result.created.length, 2);
  const [a, b] = result.created;
  assert.equal(shelf.get(a)?.stats?.success, 0);
  assert.equal(shelf.history(a, 'practice')[0].relation.sources[0].id, base.id);
  const merge = {
    action: 'merge',
    id: a,
    version: 1,
    second: { id: b, version: 1 },
    content: content('联合检查'),
    reason: '重新核实',
  };
  assert.throws(() => invoke({ ...merge, content: { ...merge.content, layer: 'player' } }));
  assert.throws(() => invoke({ ...merge, second: { id: b, version: 4 } }));
  assert.throws(() => invoke({ ...merge, content: { ...merge.content, environment: ['仅沙盒'] } }));
  const merged = invoke(merge);
  assert.equal(shelf.history(merged.id, 'practice')[0].relation.sources.length, 2);
  assert.equal(newer.search('水泵').length, 1);
  assert.equal(newer.search('水泵')[0].title, '联合检查');
  const archived = invoke({ action: 'archive', id: merged.id, version: 1, reason: '暂缓' });
  assert.equal(
    newer.context('水泵').some((row) => row.id === merged.id),
    false,
  );
  const historyId = shelf.history(merged.id, 'practice').at(-1)!.historyId;
  invoke({ action: 'restore', id: merged.id, version: archived.version, historyId, reason: '只恢复内容' });
  assert.equal(shelf.get(merged.id), undefined);
});
test('已打开的私有书架不再提供停用快照，新任务只使用修订后的版本', (t) => {
  const db = getOniStore().memory;
  const dir = mkdtempSync(join(tmpdir(), 'oni-private-recheck-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const shared = new SharedLibrary(dir);
  const open = () => new MemoryShelf({ ...scope, owner: scope.owner + 3 }, shared, db, randomUUID());
  const admin = open();
  const initial = admin.commit(entry('save', randomUUID(), '农区偏好'));
  admin.commit(entry('save', randomUUID(), '农区偏好（备选）'));
  const active = open();
  assert.equal(active.search('农区偏好').length, 1);
  const reference = active.get(initial.id)!;
  assert.equal(active.stillCurrent([reference]), true);
  active.refresh();
  assert.equal(active.get(initial.id), reference);
  assert.equal(active.stillCurrent([reference]), true);
  const disabled = admin.commit(initial, initial, false, undefined, { actor: 'admin', reason: '禁用旧偏好' }, true);
  assert.equal(active.get(initial.id), undefined);
  active.refresh();
  assert.equal(active.stillCurrent([reference]), false);
  assert.equal(active.stillCurrent([initial]), false);
  const updated = admin.commit(
    { ...initial, text: '只种植指定的作物' },
    disabled,
    false,
    undefined,
    { actor: 'admin', reason: '纠正偏好' },
    false,
  );
  const hit = open().search('农区偏好')[0];
  active.refresh();
  assert.equal(active.stillCurrent([reference]), false);
  assert.equal(active.get(initial.id)?.version, updated.version);
  assert.equal(hit.version, updated.version);
  assert.equal(hit.text, '只种植指定的作物');
});

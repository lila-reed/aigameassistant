import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { SharedLibrary, MemoryShelf } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { VerificationWorker } from '../ai_game_helper/lila_oni_mcp/verification_worker.js';
import { readCheck } from '../ai_game_helper/lila_oni_mcp/verification.js';
import { manageLibrary } from '../ai_game_helper/lila_oni_mcp/library_admin.js';
import type { VerificationPlan } from '../ai_game_helper/lila_oni_mcp/verification_rules.js';

const SCOPE = {
  owner: 1,
  session: 'A',
  saveId: 'island',
  sandbox: true,
  levels: { Stress: 'Default' },
  timeline: { cycle: 1, timeSeconds: 25, world: 0 },
  trainingFeedback: false,
};
const PLAN: VerificationPlan = {
  goal: '水槽指定格为水',
  afterCycles: 2,
  probe: { kind: 'cell', x: 10, y: 10, field: 'element', op: 'eq', value: 'Water' },
};
test('跨任务验收，隔离、持久化及结算', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'oni-verify-'));
  initializeSqliteManager(':memory:');
  const db = getOniStore().memory;
  t.after(() => {
    getSqliteManager().close();
    rmSync(root, { force: true, recursive: true });
  });
  let library = new SharedLibrary(root);
  let live = structuredClone(SCOPE);
  let element = 'Oxygen',
    calls = 0,
    session = 'A';
  const game = {
    async memoryContext() {
      return live;
    },
    async call(method: string) {
      calls++;
      assert.equal(method, 'oni_query');
      return {
        ok: true,
        data: {
          results: [
            { data: { session, saveId: live.saveId } },
            { data: { ...live.timeline, activeWorld: live.timeline.world } },
            { group: 'cells', data: { items: [{ x: 10, y: 10, world: 0, visible: !!element, element }] } },
          ],
        },
      };
    },
  };
  const open = () => new MemoryShelf(structuredClone(live), library, db, randomUUID());
  const add = (title: string, plan: VerificationPlan = PLAN) =>
    open().commit(
      { layer: 'practice', title, text: title + '正文', environment: [], difficulty: 'all', tags: [title], summaryModel: 'gpt-6.1-terra' },
      undefined,
      false,
      undefined,
      { reason: '测试', plan },
    );
  const check = (id: string) => readCheck(db.verifications(1, 'island', id)[0]);
  let worker = new VerificationWorker(db, library, game);
  await t.test('关联问题和新知识触发提前采样，不提前评分，到期后重建调度器只结算一次', async () => {
    const card = add('水槽');
    await worker.tick();
    assert.equal(calls, 0);
    open().problem('别处停机');
    await worker.tick();
    assert.equal(calls, 0);
    open().problem('水槽堵塞');
    await worker.tick();
    assert.equal(calls, 1);
    assert.match(check(card.id).events.at(-1)!.reason, /关联问题/);
    open().commit({
      layer: 'foundation',
      title: '水槽原理',
      tags: ['水槽'],
      environment: [],
      difficulty: 'all',
      text: '基础',
      summaryModel: 'gpt-6.1-terra',
    });
    await worker.tick();
    assert.match(check(card.id).events.at(-1)!.reason, /关联知识/);
    assert.equal(check(card.id).state, 'waiting');
    library = new SharedLibrary(root);
    worker = new VerificationWorker(db, library, game);
    live.timeline = { cycle: 3, timeSeconds: 1201, world: 0 };
    element = 'Water';
    live.saveId = 'other';
    await worker.tick();
    live.saveId = 'island';
    session = 'wrong';
    await worker.tick();
    assert.equal(check(card.id).state, 'waiting');
    session = 'A';
    await Promise.all([worker.tick(), worker.tick()]);
    await worker.tick();
    assert.equal(check(card.id).state, 'success');
    const updated = open().get(card.id)!;
    assert.equal(updated.acceptance?.success, 1);
    assert.equal(updated.stats?.success, 0);
    assert.equal(updated.metrics?.saves.count, 1);
    assert.equal(open().history(card.id, card.layer).length, 2);
    assert.doesNotMatch(JSON.stringify(updated), /island|水槽指定格/);
  });
  await t.test('固定周期反例、持续条件等待、缺证据转复核、人工结算', async () => {
    const deadline = add('管道');
    const wait = add('储水池', { ...PLAN, afterCycles: 0 });
    const manual = add('农田', { goal: '对照实际收获', afterCycles: 1 });
    element = 'Oxygen';
    live.timeline = { cycle: 5, timeSeconds: 2430, world: 0 };
    await worker.tick();
    assert.equal(check(deadline.id).state, 'failure');
    assert.equal(check(wait.id).state, 'waiting');
    assert.equal(check(manual.id).state, 'review');
    const row = db.verifications(1, 'island', manual.id)[0];
    const cmd = {
      action: 'pass',
      id: manual.id,
      version: manual.version,
      session: 'A',
      saveId: 'island',
      reason: '实际收获',
      verificationId: row.id,
    };
    assert.throws(() => manageLibrary(open(), db, { ...cmd, session: 'old' }));
    manageLibrary(open(), db, cmd);
    assert.throws(() => manageLibrary(open(), db, cmd));
    assert.equal(check(manual.id).state, 'success');
    element = 'Water';
    await worker.tick();
    assert.equal(check(wait.id).state, 'success');
    const unknown = add('不可见点');
    element = '';
    live.timeline = { cycle: 7, timeSeconds: 3630, world: 0 };
    await worker.tick();
    assert.equal(check(unknown.id).state, 'review');
    assert.equal(open().get(unknown.id)?.acceptance, undefined);
  });
  await t.test('已结束计划和再次验收历史独立，旧编号不能重复提交', async () => {
    const card = add('供水复核', { goal: '第一次复核', afterCycles: 1 });
    const original = db.verifications(1, 'island', card.id)[0];
    const cmd = { id: card.id, version: card.version, session: 'A', saveId: 'island', reason: '重新安排' };
    manageLibrary(open(), db, { ...cmd, action: 'cancelVerification', verificationId: original.id });
    manageLibrary(open(), db, { ...cmd, action: 'schedule', plan: PLAN });
    const checks = db.verifications(1, 'island', card.id);
    assert.deepEqual(
      checks.map((row) => readCheck(row).state),
      ['waiting', 'cancelled'],
    );
    assert.throws(() => manageLibrary(open(), db, { ...cmd, version: 2, action: 'pass', verificationId: original.id }));
  });
  await t.test('回档搁置、修改内容作废，过期检查不能覆盖手改', async () => {
    const card = add('滤水器');
    const old = add('水泵');
    const book = open();
    book.commit({ ...old, text: '新条件' }, old);
    assert.equal(check(old.id).state, 'cancelled');
    live.timeline = { cycle: 6, timeSeconds: 3001, world: 0 };
    await worker.tick();
    assert.equal(check(card.id).state, 'held');
    assert.equal(open().get(card.id)?.version, 1);
  });
});

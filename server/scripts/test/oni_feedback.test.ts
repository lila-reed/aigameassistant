import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { MemoryShelf, SharedLibrary, confidence } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { TaskMemory, ReviewQueue } from '../ai_game_helper/lila_oni_mcp/memory.js';
import { manageLibrary } from '../ai_game_helper/lila_oni_mcp/library_admin.js';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/index.js';

const TIME = { cycle: 10, world: 0, timeSeconds: 6200 };
const SCOPE = {
  owner: 1,
  saveId: 'game',
  session: 'A',
  timeline: TIME,
  levels: {},
  sandbox: true,
  trainingFeedback: false,
};
const PRACTICE = {
  layer: 'practice' as const,
  title: '水泵验收',
  tags: ['水泵'],
  environment: ['已通电'],
  difficulty: 'all' as const,
  text: '运行后通过管道检查水量。',
  summaryModel: 'gpt-6.1-terra',
};

test('结果反馈、手动管理及分区审计', async (t) => {
  initializeSqliteManager(':memory:');
  const db = getOniStore().memory;
  const root = mkdtempSync(join(tmpdir(), 'oni-feedback-'));
  t.after(() => {
    getSqliteManager().close();
    rmSync(root, { recursive: true, force: true });
  });
  const library = new SharedLibrary(root, true);
  const open = (scope = SCOPE) => new MemoryShelf({ ...scope }, library, db, randomUUID(), '审核模型');
  const shelf = open();
  const game = {
    async memoryContext() {
      return SCOPE;
    },
    async training() {
      throw new Error('不应投递');
    },
  };
  const queue = new ReviewQueue();
  const logs: object[] = [];
  const corrected = '运行后通过出水管道检查水量。';
  let verdict = 'failure';
  const runtime: AgentRuntime = {
    async createSession(definition) {
      assert.deepEqual(definition.tools, {});
      assert.equal(definition.id, 'oni_outcome_reviewer');
      return {
        async generate() {
          return { text: JSON.stringify({ verdict, reason: '现场检查结果', text: corrected }) };
        },
      };
    },
  };
  const memory = (book = shelf) =>
    new TaskMemory(
      book,
      queue,
      async () => runtime,
      game,
      '验收',
      false,
      async (item) => {
        logs.push(item);
      },
      () => {},
      'gpt-6.1-terra',
    );
  const card = shelf.commit(PRACTICE, undefined, false, undefined, { reason: '实测入库', report: '来源摘要' });
  const use = { id: card.id, outcome: 'success', summary: '检查供水结果' };
  await t.test('未检索不能报，反例不重复计分，复核建议不能自动改写正文', async () => {
    const task = memory();
    assert.equal((await task.invoke('oni_feedback', use)).ok, false);
    task.context(card.title);
    assert.equal(confidence(card)?.score, 50);
    assert.equal(task.pending, 0);
    task.observe('oni_query', true, { saveId: '私有', mass: 0, messages: ['隐私消息'] });
    assert.equal((await task.invoke('oni_feedback', use)).ok, true);
    await queue.drain();
    assert.equal((await task.invoke('oni_feedback', use)).ok, true);
    await queue.drain();
    assert.equal(logs.filter((row) => 'kind' in row && row.kind === 'librarian').length, 1);
    assert.ok(logs.some((row) => 'kind' in row && row.kind === 'retrieval'));
    const fresh = new SharedLibrary(root, true).cards.get(card.id)!;
    assert.equal(confidence(fresh)?.score, 33);
    assert.equal(fresh.text, card.text);
    assert.ok(logs.some(row => 'decision' in row && (row.decision as {suggestedText?:string})?.suggestedText === corrected));
    const history = shelf.history(card.id, 'practice');
    assert.equal(history.length, 2);
    const [row, origin] = history;
    assert.equal(row.outcome, 'success');
    assert.equal(row.verdict, 'failure');
    assert.equal(row.reviewer, '审核模型');
    assert.equal(row.from.score, 50);
    assert.equal(row.to.score, 33);
    assert.equal(row.before.text, card.text);
    assert.equal(row.after.text, card.text);
    assert.match(row.evidence[0], /mass/);
    assert.doesNotMatch(JSON.stringify(history), /私有|隐私消息/);
    assert.equal(origin.report, '来源摘要');
    const otherHistory = open({ ...SCOPE, owner: 2 }).history(card.id, 'practice');
    assert.equal(otherHistory.length, 2);
    assert.equal(otherHistory[0].evidence[0], row.evidence[0]);
    assert.equal(otherHistory[0].reviewer, '审核模型');
    assert.equal(otherHistory[1].report, '来源摘要');
    assert.doesNotMatch(readFileSync(join(root, 'practice', card.id + '.json'), 'utf8'), /现场检查结果|来源摘要/);
  });
  await t.test('指令受理不计分，独立任务的实测成功可恢复分数', async () => {
    verdict = 'success';
    for (const method of ['oni_execute', 'oni_query']) {
      const task = memory();
      await task.invoke('oni_knowledge', { query: card.title });
      task.observe('oni_query', true, { mass: 0 });
      task.observe(method, true, method === 'oni_execute' ? { queued: true } : { mass: 10 });
      assert.ok((await task.invoke('oni_feedback', use)).ok);
      await queue.drain();
      assert.equal(confidence(shelf.get(card.id)!)!.score, method === 'oni_execute' ? 33 : 50);
    }
    assert.deepEqual(shelf.get(card.id)!.stats, { success: 1, failure: 1, uncertain: 1 });
  });
  await t.test('旧版本不可覆盖，停用跨重启生效，原始人工稿受保护', async () => {
    const task = memory();
    task.context(card.title);
    const current = shelf.get(card.id)!;
    const action = { action: 'archive', id: card.id, version: current.version, reason: '暂停使用' };
    manageLibrary(shelf, db, action);
    assert.throws(() => manageLibrary(shelf, db, action), /已变更/);
    assert.equal((await task.invoke('oni_feedback', use)).ok, false);
    assert.equal(shelf.get(card.id), undefined);
    assert.ok(new SharedLibrary(root, true).cards.get(card.id)?.archived);
    const original = {...card, id:randomUUID(), layer:'foundation' as const, source:'oni_knowledge.json#fixture', title:'隔离人工样本'};
    library.change(original);
    const cmd = { ...action, id: original.id, version: original.version };
    assert.throws(() => manageLibrary(shelf, db, { ...cmd, action: 'remove' }), /人工资料/);
    manageLibrary(shelf, db, cmd);
    assert.equal(shelf.history(original.id, original.layer).at(-1).actor, 'import');
    assert.ok(new SharedLibrary(root, true).cards.get(original.id)?.archived);
    manageLibrary(shelf, db, { ...cmd, action: 'enable', version: 2 });
    assert.ok(shelf.get(original.id));
  });
  await t.test('存档号、时钟、停用与删除历史均不串档，待复核须重新查询', () => {
    const content = { ...PRACTICE, layer: 'save', title: '左侧蓄水池' };
    const cmd = { action: 'create', content, saveId: SCOPE.saveId, session: SCOPE.session, reason: '玩家提供' };
    assert.throws(() => manageLibrary(shelf, db, { ...cmd, session: 'other' }), /时间线/);
    const unavailable = new MemoryShelf({ ...SCOPE, timeline: undefined }, library, db, randomUUID());
    assert.throws(() => unavailable.commit({ ...PRACTICE, layer: 'save' }), /时间线/);
    const { id } = manageLibrary(shelf, db, cmd) as { id: string };
    const saved = JSON.parse(db.read(1, 'game', id)!);
    assert.deepEqual(saved.timeline, TIME);
    assert.equal(saved.saveId, 'game');
    const later = open({ ...SCOPE, timeline: { ...TIME, cycle: 15, timeSeconds: 9200 } });
    assert.equal(later.search(content.title, 'save')[0].time?.state, 'distant');
    const task = memory(later);
    task.context(content.title);
    assert.equal(task.requiresRecheck, true);
    task.observe('oni_query', false, { error: true });
    assert.equal(task.requiresRecheck, true);
    task.observe('oni_query', true, { mass: 10 });
    assert.equal(task.requiresRecheck, false);
    const update = { saveId: SCOPE.saveId, session: SCOPE.session, id, reason: '暂停计划', version: 1 };
    manageLibrary(later, db, { ...update, action: 'archive' });
    assert.deepEqual(later.catalog().find((x) => x.id === id)?.timeline, TIME);
    manageLibrary(later, db, { ...update, action: 'remove', version: 2 });
    assert.ok(!db.read(1, 'game', id));
    assert.equal((manageLibrary(later, db, undefined, id) as { history: object[] }).history.length, 3);
    const otherSave = open({ ...SCOPE, saveId: 'other' });
    assert.throws(() => manageLibrary(otherSave, db, undefined, id), /不可用/);
    assert.doesNotMatch(JSON.stringify(manageLibrary(otherSave, db)), /左侧蓄水池/);
    const otherAccountSameSave = open({ ...SCOPE, owner: 2 });
    assert.equal((manageLibrary(otherAccountSameSave, db, undefined, id) as { history: object[] }).history.length, 3);
  });
});

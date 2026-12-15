import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { review } from '../ai_game_helper/lila_oni_mcp/librarian.js';
import { SharedLibrary, MemoryShelf } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { VerificationWorker } from '../ai_game_helper/lila_oni_mcp/verification_worker.js';
import { readCheck } from '../ai_game_helper/lila_oni_mcp/verification.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
/** 在专用开发档用已知打印舱和同格气体检验订阅审核和只读事件，不推进游戏。 */
test('开发档独立审核创建验收计划，重建调度器后从 MOD 取得实证', { skip: !ACCOUNT }, async (t) => {
  const game = new OniTransport();
  const scope = { ...(await game.memoryContext()), owner: 1 };
  assert.equal(scope.saveId, 'fb6eff81ff924063a647c2bec45b6f29');
  assert.ok((await game.status()).paused);
  const root = mkdtempSync(join(tmpdir(), 'oni-live-check-'));
  initializeSqliteManager(':memory:');
  const db = getOniStore().memory;
  t.after(() => {
    getSqliteManager().close();
    rmSync(root, { recursive: true, force: true });
  });
  const id = randomUUID();
  const shelf = new MemoryShelf(scope, new SharedLibrary(root), db, id);
  const queries = [
    { group: 'machine', x: 93, y: 117, world: 0 },
    { group: 'cells', x: 93, y: 117, width: 1, height: 1 },
  ];
  const response = await game.call('oni_query', { queries });
  assert.ok(response.ok);
  const result = await review(
    shelf,
    {
      prompt:
        '请记录一次实测的沙盒实验经验，用 machine.operational 检查打印舱是否具备运行条件，与实际 working 状态区分。仅提交一条 practice。请为此附加持续等待验收计划 verification，以打印舱位置 operational 等于 true 为目标，afterCycles 用 0，不设期限。共享文本不要写坐标。',
      summary: '打印舱位于 x=93 y=117。回读 operational=true 但 working=false，前者不能代替后者。请按原目标验收。',
      summaryModel: 'gpt-6-luna',
      evidence: [JSON.stringify(response.data)],
    },
    createCodexRuntime({ accountId: ACCOUNT!, model: 'gpt-6-luna' }),
    new OniUsage(),
  );
  console.log(result);
  assert.equal(result.entries[0]?.verification?.probe?.field, 'operational');
  const air = shelf.commit(
    {
      layer: 'practice',
      title: '现场气体验收',
      text: '核对气体元素',
      difficulty: 'all',
      tags: ['打印舱'],
      environment: [],
      summaryModel: 'gpt-6-luna',
    },
    undefined,
    false,
    undefined,
    {
      reason: '单独对照',
      plan: {
        goal: '读取氧气',
        afterCycles: 0,
        probe: { kind: 'cell', field: 'element', op: 'eq', value: 'Oxygen', x: 93, y: 117 },
      },
    },
  );
  // 用隔离库的虚拟上一周期登记时间检查到期分支，现场数据仍从当前游戏读取。
  const previous = new MemoryShelf(
    {
      ...scope,
      timeline: { world: 0, cycle: scope.timeline!.cycle - 1, timeSeconds: scope.timeline!.timeSeconds - 600 },
    },
    new SharedLibrary(root),
    db,
    id,
  );
  const add = (
    title: string,
    probe: NonNullable<import('../ai_game_helper/lila_oni_mcp/verification_rules.js').VerificationPlan['probe']>,
  ) =>
    previous.commit(
      { layer: 'practice', title, text: title, difficulty: 'all', tags: [title], environment: [], summaryModel: 'gpt-6-luna' },
      undefined,
      false,
      undefined,
      { reason: '到期对照', plan: { goal: title, afterCycles: 1, probe } },
    );
  const water = add('确认液体', { kind: 'cell', field: 'element', op: 'eq', value: 'Water', x: 86, y: 105 });
  const powered = add('检查供电', { kind: 'machine', field: 'details.powered', op: 'eq', value: true, x: 83, y: 105 });
  const running = add('检查运转', { kind: 'machine', field: 'working', op: 'eq', value: true, x: 83, y: 105 });
  const library = new SharedLibrary(root);
  const worker = new VerificationWorker(db, library, game);
  await worker.tick();
  await worker.tick();
  const failed = readCheck(db.verifications(1, scope.saveId, running.id)[0]);
  console.log(failed.state, failed.events);
  assert.equal(failed.state, 'failure');
  assert.equal(library.cards.get(running.id)?.acceptance?.failure, 1);
  for (const memoryId of [air.id, result.entries[0].id, water.id, powered.id]) {
    const check = readCheck(db.verifications(1, scope.saveId, memoryId)[0]);
    console.log(check.state, check.events, library.cards.get(memoryId)?.metrics?.builds);
    assert.equal(check.state, 'success');
    assert.equal(library.cards.get(memoryId)?.acceptance?.success, 1);
    assert.equal(check.taskId, id);
  }
  assert.ok((await game.status()).paused);
});

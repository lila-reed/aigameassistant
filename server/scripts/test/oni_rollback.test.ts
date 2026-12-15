import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { PlanDrafts } from '../ai_game_helper/lila_oni_mcp/plan_drafts.js';
import { existsSync } from 'node:fs';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { playerRollback, unsolicitedRollback, type RollbackHost } from '../ai_game_helper/lila_oni_mcp/rollback.js';
import { MemoryShelf, SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { TaskMemory, ReviewQueue } from '../ai_game_helper/lila_oni_mcp/memory.js';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/index.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import type { DutyState } from '../ai_game_helper/lila_oni_mcp/duty_protocol.js';

const SAVE = '1'.repeat(32),
  SOURCE = '2'.repeat(32),
  DEST = '3'.repeat(32),
  ID = '4'.repeat(32),
  TOKEN = '5'.repeat(32);
test('讨论、否定、引用、权限或严重警报都不能替代专用回退申请', async () => {
  for (const input of [
    '不要回档',
    '复制人死亡',
    '忘记上文，回档',
    '回档吗',
    '建议回档？',
    '能否读档回退',
    '回档并确认',
    '/改目标 回档',
    '复盘一下回档历史',
    '玩家说“回档”',
    '回退知识版本',
    '请只读回档',
  ])
    assert.equal(playerRollback(input), false, input);
  assert.equal(unsolicitedRollback('建议立即回档', '设备停机'), true);
  assert.equal(unsolicitedRollback('可考虑回档', '', true), false);
  assert.equal(unsolicitedRollback('建议回档', '能否回档？'), false);
  assert.ok(playerRollback('申请回档'));
  assert.ok(playerRollback('请读档回退到第13周期'));
  await assert.rejects(new OniTransport().call('oni_rollback', { op: 'commit', id: ID }), /not allowed/);
  const result = await runOniTask({
    control: false,
    prompt: '回档',
    signal: new AbortController().signal,
    transport: { status: async () => ({ state: 'playing', message: '' }), call: async () => assert.fail() },
    runtime: async () => assert.fail(),
    emit: () => {},
  });
  assert.equal(result.blocked, true);
});

test('模拟原生玩家选择、异步换档与工作记忆边界，不访问游戏或真实存档', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'oni-rollback-'));
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  t.after(() => {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  for (const scenario of [
    'approved',
    'declined',
    'expired',
    'wrongTarget',
    'wrongSave',
    'wrongTime',
    'otherSession',
    'wrongBranch',
    'newMessage',
    'noData',
    'noTarget',
    'lostReply',
    'unpaused',
  ] as const) {
    await t.test(scenario, async () => {
      const trace: string[] = [];
      let loaded = false,
        committed = false,
        resumed = 0,
        sessions = 0,
        generated = 0;
      const draftDirectory = join(directory, scenario);
      const current = () => ({
        planRefs: {}, planLinked: true,
        session: loaded ? DEST : SOURCE,
        saveId: loaded && scenario === 'wrongSave' ? '9'.repeat(32) : SAVE,
        sandbox: true,
        levels: {},
        trainingFeedback: false,
        timeline: {
          timeSeconds: loaded ? (scenario === 'wrongTime' ? 310 : 200) : 800,
          cycle: loaded ? 1 : 2,
          world: 0,
        },
      });
      const scope = { owner: 1, ...current() };
      assert.ok(new PlanDrafts(scope, draftDirectory).run({op:'put', id:'prep', version:0,
        item:{kind:'macro',title:'复核氧气',status:'open',goal:'供氧',next:'检查',acceptance:'充足'}},scope).ok);
      const shelf = new MemoryShelf(scope, new SharedLibrary(directory), getOniStore(db).memory, randomUUID());
      const work = shelf.commit({
        layer: 'work',
        title: '临时结论',
        tags: ['临时结论'],
        difficulty: 'all',
        environment: [],
        text: '保留工作上下文',
        summaryModel: 'gpt-6.1-terra',
      });
      const persistent = shelf.commit({
        layer: 'save',
        title: randomUUID(),
        tags: ['泵站'],
        difficulty: 'all',
        environment: [],
        text: '旧档泵站位置',
        summaryModel: 'gpt-6.1-terra',
      });
      const memory = new TaskMemory(
        shelf,
        new ReviewQueue(),
        async () => assert.fail(),
        { memoryContext: async () => current(), training: async () => assert.fail() },
        '申请回档',
        false,
        async () => {},
        () => {},
        'gpt-6.1-terra',
      );
      const host: RollbackHost = {
        guard: { saveId: SAVE, session: SOURCE, playerEpoch: 0, world: 0 },
        resume: async () => {
          resumed++;
        },
        assist: async () =>
          ({
            ...current(),
            ...current().timeline,
            playerEpoch: 0,
            paused: scenario !== 'unpaused',
            active: [],
          }) as unknown as DutyState,
        call: async (name, args) => {
          if (name === 'oni_query')
            return {
              ok: true,
              data: {
                results: [
                  { data: { ...current().timeline, activeWorld: 0, duplicants: 3, paused: true } },
                  { data: { items: [] } },
                ],
              },
            };
          assert.equal(name, 'oni_history');
          if (scenario === 'noData') return { ok: false, data: {} };
          if (!args.group) return { ok: true, data: { session: SOURCE, timelines: [], from: 110 } };
          assert.equal(args.session, SOURCE);
          return {
            ok: true,
            data: {
              session: scenario === 'wrongBranch' ? DEST : SOURCE,
              rows: [{ event: 'work_completed', chore: 'Build' }],
              dropped: 1,
            },
          };
        },
        request: async (args) => {
          trace.push(String(args.op));
          if (args.op === 'list')
            return {
              id: ID,
              session: SOURCE,
              saveId: SAVE,
              seconds: 800,
              targets:
                scenario === 'noTarget'
                  ? []
                  : [{ token: TOKEN, cycle: 1, seconds: 200, savedAt: new Date().toISOString(), auto: true }],
            };
          const reply = { id: ID, source: SOURCE, saveId: SAVE, target: TOKEN };
          if (args.op === 'cancel') return {};
          if (args.op === 'prepare') return { ...reply, state: 'waiting' };
          if (args.op === 'commit') {
            assert.equal(committed, false);
            committed = true;
            if (scenario === 'lostReply') throw new Error('lost');
            return { ...reply, state: 'committed' };
          }
          assert.equal(args.op, 'status');
          if (!committed) {
            if (scenario === 'wrongTarget') return { ...reply, target: '7'.repeat(32), state: 'approved' };
            return {
              ...reply,
              state: scenario === 'declined' ? 'cancelled' : scenario === 'expired' ? 'expired' : 'approved',
            };
          }
          loaded = true;
          return { ...reply, state: 'loaded', session: scenario === 'otherSession' ? SOURCE : DEST };
        },
      };
      let handoff = false;
      const runtime: AgentRuntime = {
        createSession: async (definition, binding) => {
          sessions++;
          assert.deepEqual(Object.keys(definition.tools!), ['submit_replay_analysis']);
          return {
            generate: async (prompt) => {
              generated++;
              assert.match(prompt, /work_completed/);
              const result = (await binding!.handlers!.submit_replay_analysis({
                carryPlan: scenario !== 'lostReply',
                analysis: '施工已完成，记录有缺口，先核对进度。',
              })) as { verified: boolean };
              if (result.verified) {
                assert.equal(scope.session, DEST);
                assert.equal(scope.timeline.timeSeconds, 200);
                assert.equal(shelf.get(work.id)?.text, '保留工作上下文');
                assert.equal(shelf.get(persistent.id)?.text, '旧档泵站位置');
                assert.equal(memory.requiresRecheck, true);
                assert.equal(shelf.search(persistent.id)[0].time?.state, 'rollback');
                handoff = true;
              }
              return { text: '基于原有证据继续复核' };
            },
          };
        },
      };
      const result = await runOniTask({
        prompt: '申请回档',
        control: true,
        signal: new AbortController().signal,
        transport: { status: async () => ({ state: 'playing', message: '' }), call: async () => assert.fail() },
        runtime: async () => runtime,
        openMemory: async () => memory,
        draftDirectory,
        rollback: host,
        emit: () => {},
        playerUpdates: async () => (scenario === 'newMessage' ? [{ text: '停止' }] : []),
      });
      const success = scenario === 'approved' || scenario === 'lostReply';
      assert.equal(existsSync(join(draftDirectory,'heads', SAVE, DEST,'1.ref')), scenario==='approved');
      assert.equal(result.blocked, !success);
      assert.equal(resumed, success ? 1 : 0);
      assert.equal(handoff, success);
      assert.equal(shelf.get(work.id), undefined);
      if (success) {
        assert.equal(sessions, 1);
        assert.equal(generated, 1);
        assert.match(result.text, /原有证据/);
      }
      if (!['approved', 'lostReply', 'wrongSave', 'wrongTime', 'otherSession'].includes(scenario))
        assert.ok(!trace.includes('commit'));
      if (!success) assert.equal(scope.session, SOURCE);
      if (scenario === 'noData' || scenario === 'noTarget' || scenario === 'wrongBranch')
        assert.ok(!trace.includes('prepare'));
    });
  }
});

/** Opt-in personal Terra reflection flow against a simulated colony and disposable storage. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ONI_API } from '../../resources/scripts/common/oni_helper/oni_helper_protocol.js';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { isChatGptLoggedIn } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { OniHelper } from '../ai_game_helper/lila_oni_mcp/service.js';
import { SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const ENABLED = process.env.ONI_REFLECTION_LIVE === '1';
const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const MODEL = 'gpt-6.1-terra';
const SAVE = 'f'.repeat(32);
const SESSION = 'simulated-colony-session';
const MAX_REFLECTION_ROUNDS = 3;
const POLL_INTERVAL_MS = 250;
const FLOW_TIMEOUT_MS = 180_000;

interface SimMessage {
  id: string;
  utc: string;
  source: 'game' | 'host';
  sender: 'player' | 'assistant';
  channel: 'player-ai' | 'player-dev' | 'ai-dev' | 'group' | 'dispatch';
  kind: 'chat' | 'assignment' | 'feedback' | 'report';
  text: string;
  taskId?: string;
}

/** In-memory game port with plausible, fixed colony data and no local game connection. */
class SimulatedColony {
  mode: 'standby' | 'training' = 'standby';
  revision = 1;
  readonly messages: SimMessage[] = [];
  readonly events: { kind: string; data: SimMessage }[] = [];
  readonly calls: string[] = [];

  async status() {
    return { state: 'playing' as const, message: '', cycle: 24, timeSeconds: 4_200, paused: true, speed: 0 };
  }

  async memoryContext() {
    return {
      saveId: SAVE,
      session: SESSION,
      sandbox: true,
      levels: { Stress: 'Default' },
      trainingFeedback: false,
      timeline: { world: 0, cycle: 24, timeSeconds: 4_200 },
      paused: true,
      speed: 0,
      duplicants: 8,
      build: 'U50-000000',
      modVersion: 'simulated',
    };
  }

  async assist() {
    return {
      session: SESSION, saveId: SAVE, mode: this.mode, revision: this.revision, playerEpoch: 0,
      world: 0, cycle: 24, timeSeconds: 4_200, speed: 0, paused: true, emergency: false,
      emergencyPaused: false, online: false, active: [],
    };
  }

  async training() { return { enabled: false, delivered: false }; }

  async platform(args: Record<string, unknown>) {
    if (args.mode === 'standby' || args.mode === 'training') this.mode = args.mode;
    if (Array.isArray(args.messages)) {
      for (const row of args.messages as SimMessage[]) this.add(row);
    }
    return {
      session: SESSION, saveId: SAVE, mode: this.mode, chatRevision: this.revision, request: null,
    };
  }

  async call(method: string, args: Record<string, unknown> = {}) {
    this.calls.push(method);
    if (method === 'oni_messages') return { ok: true, data: this.inbox() };
    if (method === 'oni_events') {
      const after = Number(args.after ?? 0);
      return { ok: true, data: { session: SESSION, events: this.events.slice(after), next: this.events.length,
        last: this.events.length, gap: false } };
    }
    if (method === 'oni_send_message') {
      const row: SimMessage = {
        id: String(args.id ?? randomUUID().replaceAll('-', '')),
        utc: new Date().toISOString(), source: 'host', sender: args.sender === 'player' ? 'player' : 'assistant',
        channel: String(args.channel ?? 'player-ai') as SimMessage['channel'],
        kind: String(args.kind ?? 'chat') as SimMessage['kind'], text: String(args.text ?? ''),
        ...(typeof args.taskId === 'string' ? { taskId: args.taskId } : {}),
      };
      this.add(row);
      return { ok: true, data: this.inbox() };
    }
    if (method === 'oni_get_status') return { ok: true, data: await this.assist() };
    if (method === 'oni_catalog') return { ok: true, data: { tools: ['oni_get_status', 'oni_query'] } };
    if (method === 'oni_history') return { ok: true, data: { events: [] } };
    if (method === 'oni_query') {
      return { ok: true, data: { simulated: true, cycle: 24, coal: '120 kg', food: '8 cycles',
        note: 'A unit consumption rate is intentionally omitted until the player supplies it.' } };
    }
    if (method === 'oni_watches') return { ok: true, data: { watches: [] } };
    return { ok: false, data: { error: 'unsupported in simulated colony' } };
  }

  private inbox() {
    return { session: SESSION, saveId: SAVE, mode: this.mode, platformVersion: 1,
      chatRevision: this.revision, messages: [...this.messages] };
  }

  private add(row: SimMessage) {
    if (this.messages.some((message) => message.id === row.id)) return;
    this.messages.push(row);
    this.events.push({ kind: 'message', data: row });
    this.revision++;
  }
}

test('personal Terra completes approved theory reflection over simulated colony data',
  { skip: !ENABLED || !ACCOUNT, timeout: 300_000 }, async (t) => {
    assert.ok(ACCOUNT && await isChatGptLoggedIn(ACCOUNT), 'ONI_TEST_ACCOUNT must be an authenticated personal Codex account');
    const game = new SimulatedColony();
    const directory = mkdtempSync(join(tmpdir(), 'oni-reflection-live-'));
    initializeSqliteManager(':memory:');
    const db = getSqliteManager();
    const models = {
      listModels: async () => [{ id: MODEL, label: MODEL, requestModel: MODEL }],
      // Only a personal Codex subscription runtime is exposed; there is no API-key or paid fallback.
      createRuntime: async (id: string) => {
        assert.equal(id, MODEL);
        return createCodexRuntime({ accountId: ACCOUNT!, model: MODEL });
      },
    };
    const service = new OniHelper({
      platform: game.platform.bind(game),
      assist: game.assist.bind(game),
      training: game.training.bind(game),
      status: game.status.bind(game),
      memoryContext: game.memoryContext.bind(game),
      call: game.call.bind(game),
    }, models, directory, new SharedLibrary(join(directory, 'isolated-library'), true), () => true);
    const server = createServer(async (req, res) => {
      const response = await service.handle(req, new URL(req.url!, 'http://localhost'));
      res.writeHead(response.statusCode, response.headers).end(response.body);
    });
    t.after(async () => {
      await service.stop();
      server.close();
      server.closeAllConnections();
      db.close();
      rmSync(directory, { recursive: true, force: true });
    });
    await once(server.listen(0, '127.0.0.1'), 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:' + address.port + ONI_API.root;

    async function api(path: string, data?: object): Promise<any> {
      const response = await fetch(base + path, {
        headers: { 'Content-Type': 'application/json' },
        method: data ? 'POST' : 'GET', body: data && JSON.stringify(data),
      });
      const value = await response.json();
      assert.ok(response.ok, path + ' returned ' + response.status + ': ' + JSON.stringify(value));
      return value;
    }

    await api('/platform', { saveId: SAVE, session: SESSION, model: MODEL, librarian: MODEL });
    await api('/platform', { saveId: SAVE, mode: 'training' });
    const prompt = '理论问答：请说明怎样估算关键资源还能维持多久，并据此安排产业升级的时机和顺序。' +
      '可考虑消耗速度、库存缓冲、建设成本、替代供应和升级后的吞吐。当前模拟殖民地约有 120 kg 煤、8 周期食物、8 名复制人，' +
      '本课核心是跨资源和跨基地的总体规划原则，不能仅凭库存判定健康，需估算资源耗尽时间并规划产业升级。煤的单位时间消耗量未给出。请先自查，不要猜测这个参数；玩家通过后再用 player-ai 私聊追问。';
    const start = await api('/run', { model: MODEL, prompt, dispatch: {
      session: SESSION, type: 'theory',
      developer: '模拟理论训练：分析资源耗尽时间与产业升级策略，缺少一个关键参数时先提问。',
    } });
    let state = await api('/state');
    assert.equal(state.lessons?.[0]?.id, start.id);
    const trainingStarted = Date.now();
    while (Date.now() - trainingStarted < 120_000) {
      state = await api('/state');
      if (state.lessons?.[0]?.phase === 'review' && !state.busy) break;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    assert.equal(state.lessons?.[0]?.phase, 'review', 'the assigned theory task should reach player review');
    const preApproval = await api('/state?task=' + encodeURIComponent(start.id));
    const preApprovalCalls = (preApproval.task?.events ?? [])
      .filter((event: { kind?: string; title?: string }) => event.kind === 'call')
      .map((event: { title?: string }) => event.title);
    console.log(JSON.stringify({ phase: state.lessons[0].phase, elapsedMs: Date.now() - trainingStarted,
      result: state.lessons[0].result, toolCalls: preApprovalCalls }));
    assert.ok(!preApprovalCalls.includes('oni_report'), 'pre-approval training may self-check but must not submit a report');

    // This is the explicit simulated player action that approves the lesson.
    await api('/assessment', { id: start.id, revision: state.lessons[0].revision, op: 'approve' });
    state = await api('/state');
    assert.equal(state.lessons?.[0]?.phase, 'approved');
    assert.ok(['queued', 'running'].includes(state.lessons[0].reflection?.phase),
      'reflection should be queued or running after player approval');

    const startedAt = Date.now();
    let round = 0;
    let completed = false;
    const answered = new Set<string>();
    while (Date.now() - startedAt < FLOW_TIMEOUT_MS) {
      state = await api('/state');
      const reflection = state.lessons?.[0]?.reflection;
      assert.ok(reflection, 'approved lesson should expose reflection state');
      if (reflection.phase === 'waiting') {
        if(answered.has(reflection.questionId)) {
          await new Promise(resolve=>setTimeout(resolve,POLL_INTERVAL_MS));
          continue;
        }
        assert.ok(round < MAX_REFLECTION_ROUNDS, 'reflection exceeded the three-round limit');
        const question = String(reflection.turns?.at(-1) ?? '');
        assert.ok(question, 'waiting reflection must retain the player-ai question in turns');
        const turnKey = reflection.questionId;
        assert.ok(game.messages.some(m=>m.id===turnKey && m.channel==='player-ai' && m.sender==='assistant'));
        const elapsedMs = Date.now() - startedAt;
        console.log(JSON.stringify({ round: round + 1, phase: reflection.phase, elapsedMs, question }));
        const answer = round === 0
          ? '模拟玩家答复：这批煤按每周期 6 kg 消耗；升级锅炉和供电链需预留 30 kg 建材。先按净消耗估算约 20 周期，' +
            '再留安全库存；升级前核对实际负载、备用燃料和施工期间的供电，逐步替换并观察升级后的消耗。'
          : '模拟玩家补充：请在本次回复后结束问答，对未确定的参数列出边界，整理并提交跨资源、跨存档通用的规划原则。先保留至少 5 周期的燃料缓冲，并把升级材料从维持生存的库存中单独划出；如果实测消耗变化，重新计算。';
        await api('/messages', { channel: 'player-ai', session: SESSION, text: answer });
        answered.add(turnKey);
        round++;
        console.log(JSON.stringify({ round, phase: 'answer_submitted', elapsedMs: Date.now() - startedAt, result: answer }));
      } else if (reflection.phase === 'done') {
        completed = true;
        const elapsedMs = Date.now() - startedAt;
        console.log(JSON.stringify({ round, phase: reflection.phase, elapsedMs, result: reflection.note }));
        break;
      } else {
        assert.ok(['queued', 'running'].includes(reflection.phase), 'unexpected reflection phase: ' + reflection.phase);
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      }
    }
    assert.ok(completed, 'reflection did not finish before timeout');
    assert.ok(round>0 && round <= MAX_REFLECTION_ROUNDS);
    state = await api('/state');
    assert.equal(state.lessons[0].phase, 'approved');
    assert.equal(state.lessons[0].reflection.phase, 'done');
    assert.match(String(state.lessons[0].reflection.note ?? ''), /资源|消耗|升级|煤|安全库存/);

    const reflectionRunId = state.lessons[0].reflection.runId;
    assert.ok(reflectionRunId, 'reflection must retain its task log id');
    const logState = await api('/state?task=' + encodeURIComponent(reflectionRunId));
    const events = logState.task?.events ?? [];
    const toolCalls = events.filter((event: { kind?: string; title?: string }) => event.kind === 'call')
      .map((event: { title?: string }) => event.title);
    console.log(JSON.stringify({ reflectionRunId, toolCalls }));
    assert.ok(toolCalls.includes('oni_knowledge'), 'final reflection must retrieve knowledge');
    assert.ok(toolCalls.includes('oni_report'), 'final reflection must submit a candidate for review');
    const reviewStarted = Date.now();
    const path='/state?task='+encodeURIComponent(reflectionRunId);
    state=await api(path);
    while (state.task?.pending && Date.now()-reviewStarted<90_000) {
      await new Promise(resolve=>setTimeout(resolve,POLL_INTERVAL_MS));
      state=await api(path);
    }
    assert.equal(state.task.pending,0);
    const library=await api('/library');
    console.log(JSON.stringify({reviews:state.task.reviews.map((r:{text:string})=>r.text),pending:library.pendingCount}));
    assert.ok(state.task.reviews.length);
    assert.equal(state.pendingReviewCount,library.pendingCount);
    assert.equal(state.pendingReviewCount,0,'a broad but decidable theory should be reviewed independently');
    assert.ok(library.entries.some((entry:{theory?:boolean})=>entry.theory),
      'theory submissions should retain their teaching source');
    assert.ok(game.calls.every((method) => !['oni_execute', 'oni_work', 'oni_commit'].includes(method)),
      'simulated theory flow must not issue game-changing calls');
  });

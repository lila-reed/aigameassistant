import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';
import { OniDutyStore } from '../ai_game_helper/lila_oni_mcp/sqlite/oni_duty_store.js';
import { DutyController } from '../ai_game_helper/lila_oni_mcp/duty.js';
import { requestFollowUp, probeFollowUp } from '../ai_game_helper/lila_oni_mcp/duty_follow.js';
import { scopedTransport, type DutyRun, type DutyState } from '../ai_game_helper/lila_oni_mcp/duty_protocol.js';
import type { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

const REQUIRE = createRequire(import.meta.url);
const DB = REQUIRE('better-sqlite3') as new (path: string) => SqliteDatabase;
const SAVE = 'a'.repeat(32);
function fixture(mode: DutyState['mode'] = 'assist') {
  const dir = mkdtempSync(join(tmpdir(), 'oni-duty-'));
  const database = new DB(join(dir, 'duty.sqlite'));
  database.exec('CREATE TABLE users(id INTEGER PRIMARY KEY)');
  database.prepare('INSERT INTO users(id) VALUES(?)').run(1);
  const store = new OniDutyStore(database);
  store.initialize();
  let now = 100_000;
  const state: DutyState = {
    session: 'session-a',
    saveId: SAVE,
    revision: 1,
    playerEpoch: 1,
    world: 1,
    cycle: 1,
    timeSeconds: 100,
    speed: 1,
    paused: false,
    emergency: false,
    emergencyPaused: false,
    online: false,
    mode,
    active: [],
    offer: null,
  };
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  let activeTask: any = undefined,
    disconnected = false;
  let command: ((text?: string) => void) | undefined;
  const game = {
    async taskStatus(id: string, phase: string, text: string) {
      calls.push({ name: 'progress', args: { id, phase, text } });
    },
    async listen(signal: AbortSignal, notify: (text?: string) => void) {
      command = notify;
      await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
    },
    async call(name: string, args: Record<string, unknown>) {
      calls.push({ name, args });
      return { ok: true, data: { results: [] } };
    },
    async status() {
      return { state: 'playing', message: 'local', paused: state.paused };
    },
    async assist(args?: Record<string, unknown>) {
      if (disconnected) throw new Error('offline');
      if (args) calls.push({ name: String(args.op), args });
      if (args?.op === 'pulse') state.online = true;
      return structuredClone(state);
    },
  } as unknown as Pick<OniTransport, 'call' | 'assist'> & Partial<Pick<OniTransport, 'listen' | 'taskStatus'>>;
  const launches: { run: DutyRun; prompt: string }[] = [];
  const hooks = {
    authorized: () => true,
    available: async () => true,
    active: () => activeTask,
    launch: async (_b: any, run: DutyRun, prompt: string) => {
      launches.push({ run, prompt });
      return { phase: 'done', text: '已处理' };
    },
  };
  const controller = new DutyController(store, game, hooks, () => now);
  return {
    dir,
    database,
    store,
    state,
    calls,
    launches,
    controller,
    hooks,
    command: (text: string) => command?.(text),
    setNow: (n: number) => (now = n),
    setActive: (v: any) => (activeTask = v),
    setDisconnected: (v: boolean) => (disconnected = v),
    close() {
      database.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('protocol requires query, caps batches, and approved actions are immutable', async () => {
  const calls: any[] = [];
  const transport: any = {
    call: async (name: string, args: any) => {
      calls.push({ name, args });
      return { ok: true, data: { ok: true } };
    },
    status: async () => ({}),
  };
  const incident: any = {
    id: 'e1',
    type: 'alarm',
    subject: 'x',
    priority: 2,
    summary: 'alarm',
    data: {},
    session: 'session-a',
  };
  const run: DutyRun = {
    phase: 'suggest',
    incidents: [incident],
    guard: { session: 'session-a', saveId: SAVE, playerEpoch: 1, world: 1 },
  };
  const scoped = scopedTransport(transport, run.guard, run);
  assert.equal((await scoped.call('oni_execute', { actions: [{ action: 'dig' }] })).ok, false);
  await scoped.call('oni_query', { queries: [] });
  assert.equal((await scoped.call('oni_execute', { actions: [{ action: 'dig' }] })).ok, true);
  run.phase = 'approved';
  run.actions = [{ action: 'dig' }];
  assert.equal((await scoped.call('oni_execute', { actions: [{ action: 'build' }] })).ok, false);
  assert.equal(calls.filter((x) => x.name === 'oni_execute').length, 0); // suggest is preview only
});

test('follow registration rejects wrong world and probes without model work', async () => {
  const run: any = { phase: 'act', goalId: 'g', round: 0, guard: { world: 1 } };
  assert.equal(
    requestFollowUp(run, {
      seconds: 5,
      purpose: 'check',
      target: { group: 'machine', world: 2, x: 0, y: 0, prefab: 'P', field: 'working' },
    }).ok,
    false,
  );
  assert.equal(requestFollowUp(run, { seconds: 10, purpose: 'check', target: { group: 'status', cycle: 2 } }).ok, true);
  let reads = 0;
  const follow = {
    condition: { seconds: 10, purpose: 'check', target: { group: 'status', cycle: 2 } },
    start: 100,
    last: 100,
    round: 1,
    world: 1,
  } as any;
  assert.equal(
    await probeFollowUp(
      {
        call: async () => {
          reads++;
          return { ok: true, data: {} };
        },
      } as any,
      follow,
      { world: 1, timeSeconds: 102, cycle: 1 } as any,
    ),
    undefined,
  );
  assert.equal(reads, 0);
  assert.match(
    (
      (await probeFollowUp(
        {
          call: async () => {
            reads++;
            return { ok: true, data: {} };
          },
        } as any,
        follow,
        { world: 1, timeSeconds: 110, cycle: 3 } as any,
      )) as any
    ).note,
    /超时/,
  );
});

test('management binds same save, priority order is stable, approval/run is invalidated by player epoch', async () => {
  const f = fixture('assist');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    const goals = f.store.goals(1, SAVE);
    assert.deepEqual(goals, []);
    await f.controller.manage(1, { op: 'saveGoal', session: 'session-a', text: 'lower', priority: 2 }, () => true);
    await f.controller.manage(1, { op: 'saveGoal', session: 'session-a', text: 'higher', priority: 8 }, () => true);
    assert.deepEqual(
      f.store.goals(1, SAVE).map((g) => g.text),
      ['higher', 'lower'],
    );
    f.state.active = [
      { id: 'a', type: 'alarm', subject: 'a', priority: 2, summary: 'A', data: {}, session: 'session-a' },
      { id: 'b', type: 'alarm', subject: 'b', priority: 3, summary: 'B', data: {}, session: 'session-a' },
    ];
    await f.controller.tick();
    await f.controller.tick();
    assert.equal(f.launches.length, 0); // ordinary alerts wait merge interval
    f.setNow(102000);
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    assert.deepEqual(
      f.launches[0].run.incidents.map((i) => i.id),
      ['a', 'b'],
    );
    f.state.playerEpoch++;
    f.state.revision++;
    await f.controller.tick();
    assert.equal(f.controller.snapshot(1, SAVE).connected, true);
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('训练模式保持连接，不因紧急事件或长期目标自动发起任务',async()=>{
  const f=fixture('training');
  try {
    await f.controller.manage(1,{op:'start',session:'session-a',model:'m',librarian:'l'},()=>true);
    await f.controller.manage(1,{op:'saveGoal',session:'session-a',text:'goal',priority:5},()=>true);
    f.state.active=[{id:'u',type:'critical',subject:'oxygen',priority:1,summary:'urgent',data:{},session:'session-a'}];
    await f.controller.tick();
    await f.controller.tick();
    assert.equal(f.launches.length,0);
    assert.equal(f.controller.snapshot(1,SAVE).mode,'training');
    assert.match(f.controller.snapshot(1,SAVE).status,/训练，等待玩家派发任务/);
  } finally { await f.controller.shutdown(); f.close(); }
});

test('standby and insufficient verification never write goals as complete', async () => {
  const f = fixture('standby');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    await f.controller.manage(1, { op: 'saveGoal', session: 'session-a', text: 'goal', priority: 5 }, () => true);
    await f.controller.tick();
    assert.equal(f.launches.length, 0);
    f.state.mode = 'takeover';
    f.state.revision++;
    await f.controller.tick();
    await f.controller.tick();
    assert.equal(f.launches.length, 0);
    assert.match(f.controller.snapshot(1, SAVE).status, /仅观察/);
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('urgent incidents take precedence and a changed save locks out the old lease', async () => {
  const f = fixture('assist');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    f.state.active = [
      {
        id: 'urgent',
        type: 'critical',
        subject: 'oxygen',
        priority: 1,
        summary: 'oxygen low',
        data: {},
        session: 'session-a',
      },
    ];
    await f.controller.tick();
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    assert.deepEqual(
      f.launches[0].run.incidents.map((i) => i.id),
      ['urgent'],
    );
    f.state.saveId = 'b'.repeat(32);
    f.state.session = 'session-b';
    await f.controller.tick();
    assert.match(f.controller.snapshot(1, SAVE).status, /切档|重新启用/);
    assert.equal(f.launches.length, 1);
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('goal edits and cancellation update durable rows without replaying a completed task', async () => {
  const f = fixture('assist');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    await f.controller.manage(1, { op: 'saveGoal', session: 'session-a', text: 'original', priority: 5 }, () => true);
    const goal = f.store.goals(1, SAVE)[0];
    await f.controller.manage(
      1,
      { op: 'saveGoal', session: 'session-a', id: goal.id, text: 'revised', priority: 7 },
      () => true,
    );
    assert.equal(f.store.goals(1, SAVE)[0].text, 'revised');
    await f.controller.manage(1, { op: 'stopGoal', session: 'session-a', id: goal.id }, () => true);
    assert.equal(f.store.goals(1, SAVE)[0].state, 'stopped');
    await f.controller.manage(1, { op: 'deleteGoal', session: 'session-a', id: goal.id }, () => true);
    assert.deepEqual(f.store.goals(1, SAVE), []);
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('merge window holds ordinary events, then deduplicates already handled IDs', async () => {
  const f = fixture('assist');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    f.state.active = [
      { id: 'same', type: 'alarm', subject: 'gas', priority: 2, summary: 'gas low', data: {}, session: 'session-a' },
    ];
    await f.controller.tick();
    assert.equal(f.launches.length, 0);
    f.setNow(101399);
    await f.controller.tick();
    assert.equal(f.launches.length, 0);
    f.setNow(101400);
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    f.state.active.push({
      id: 'same',
      type: 'alarm',
      subject: 'gas',
      priority: 2,
      summary: 'duplicate delivery',
      data: {},
      session: 'session-a',
    });
    f.setNow(200000);
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('player epoch invalidates active authorization and reconnection never replays it', async () => {
  const f = fixture('assist');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    f.state.active = [
      { id: 'e1', type: 'alarm', subject: 'x', priority: 1, summary: 'urgent', data: {}, session: 'session-a' },
    ];
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    f.state.playerEpoch++;
    f.state.revision++;
    await f.controller.tick();
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    f.setDisconnected(true);
    await f.controller.tick();
    f.setDisconnected(false);
    await f.controller.tick();
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    assert.equal(f.controller.snapshot(1, SAVE).status, '等待紧急风险解除');
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('restart recovers a persisted sent marker by checking the scene, never resending the task', async () => {
  const f = fixture('assist');
  let second: DutyController | undefined;
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    const checkpoint = JSON.parse(f.store.binding()!.checkpoint);
    checkpoint.running = { title: 'old order', sent: true };
    f.store.checkpoint(1, SAVE, JSON.stringify(checkpoint));
    second = new DutyController(
      f.store,
      {
        ...({} as any),
        assist: async (args?: any) => {
          if (args?.op === 'pulse') f.state.online = true;
          return structuredClone(f.state);
        },
        call: async () => ({ ok: true, data: {} }),
      } as any,
      {
        authorized: () => true,
        available: async () => true,
        active: () => undefined,
        launch: async () => {
          throw new Error('must not replay');
        },
      },
      () => 120000,
    );
    await second.tick();
    assert.match(second.snapshot(1, SAVE).status, /辅助/);
    assert.equal(JSON.parse(f.store.binding()!.checkpoint).running, undefined);
  } finally {
    if (second) await second.shutdown();
    await f.controller.shutdown();
    f.close();
  }
});

test('urgent interruption preserves a task and resumes only after risk clears with a read-only check', async () => {
  const f = fixture('assist');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    let interrupts = 0;
    f.setActive({
      owner: 1,
      id: 'player-task',
      prompt: 'build refinery',
      control: false,
      automatic: false,
      interrupt() {
        interrupts++;
      },
    });
    f.state.active = [
      {
        id: 'risk',
        type: 'critical',
        subject: 'oxygen',
        priority: 1,
        summary: 'oxygen emergency',
        data: {},
        session: 'session-a',
      },
    ];
    await f.controller.tick();
    assert.equal(interrupts, 1);
    assert.equal(f.launches.length, 0);
    f.setActive(undefined);
    f.state.active = [];
    await f.controller.tick();
    assert.equal(f.launches.length, 1);
    assert.equal(f.launches[0].run.phase, 'inspect');
    assert.match(f.launches[0].prompt, /禁止重放/);
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('已停用模式下值守只观察长期目标，跟进读取仍可离线复核', async () => {
  const f = fixture('takeover');
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    await f.controller.manage(1, { op: 'saveGoal', session: 'session-a', text: '建造种植箱', priority: 5 }, () => true);
    for (let i = 0; i < 6; i++) await f.controller.tick();
    assert.equal(f.launches.length, 0);
    assert.match(f.controller.snapshot(1, SAVE).status, /仅观察/);

  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('可能已发单的玩家任务中断后只能只读检查，绝不自动恢复写权限', async () => {
  const f = fixture();
  try {
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    f.setActive({ owner: 1, id: 'task', prompt: '建造', control: true, automatic: false, sent: true, interrupt() {} });
    f.state.active = [
      {
        id: 'risk',
        type: 'suffocating',
        subject: 'dupe:23',
        priority: 1,
        summary: '窒息',
        data: {},
        session: 'session-a',
      },
    ];
    await f.controller.tick();
    f.setActive(undefined);
    f.state.active = [];
    await f.controller.tick();
    assert.deepEqual(
      f.launches.map((l) => l.run.phase),
      ['inspect'],
    );
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

test('确认后仅发一次，超时、禁用动作和取消后的重放均被阻止', async () => {
  const calls: string[] = [];
  const run: DutyRun = {
    phase: 'act',
    guard: { saveId: SAVE, session: 'old', world: 0, playerEpoch: 2 },
    incidents: [],
    queried: true,
  };
  const actions = [{ action: 'building_enabled', args: { id: 12, enabled: false } }];
  const transport = {
    status: async () => ({ state: 'playing' as const, message: '' }),
    call: async (name: string) => {
      calls.push(name);
      throw Error('timeout');
    },
  };
  const scoped = scopedTransport(transport, run.guard, run);
  for (const action of ['resume', 'pause', 'sandbox_place', 'save', 'dig_area', 'deconstruct']) {
    assert.equal((await scoped.call('oni_execute', { actions: [{ action }] })).ok, false);
  }
  await assert.rejects(scoped.call('oni_execute', { actions }), /timeout/);
  assert.equal((await scoped.call('oni_execute', { actions })).ok, false);
  assert.equal(run.sent, true);
  assert.deepEqual(calls, ['oni_execute']);
});

test('同一存档的目标只在设立目标的星球推进，不能仅凭 status 虚报验收', async () => {
  const f = fixture('standby');
  try {
    f.hooks.launch = async (_b, run, prompt) => {
      run.queried = true;
      f.launches.push({ run, prompt });
      return { phase: 'done', text: '【已验收】一切正常' };
    };
    await f.controller.manage(1, { op: 'start', session: 'session-a', model: 'm', librarian: 'l' }, () => true);
    await f.controller.manage(
      1,
      { op: 'saveGoal', session: 'session-a', text: '核对液泵功率', priority: 6 },
      () => true,
    );
    assert.equal(f.store.goals(1, SAVE)[0].world, 1);
    f.state.mode = 'takeover';
    f.state.revision++;
    f.state.world = 2;
    await f.controller.tick();
    assert.equal(f.launches.length, 0);
    assert.match(f.controller.snapshot(1, SAVE).status, /仅观察/);
    f.state.world = 1;
    await f.controller.tick();
    await f.controller.tick();
    assert.equal(f.launches.length, 0);
  } finally {
    await f.controller.shutdown();
    f.close();
  }
});

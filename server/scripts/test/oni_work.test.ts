import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceWork } from '../ai_game_helper/lila_oni_mcp/work.js';
import type { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

type Call = (method: string, args: Record<string, unknown>) => Promise<{ ok: boolean; data: unknown }>;

/** 构造确定性的游戏替身，所有数据都来自本地模拟，不连接实机。 */
function fake(call: Call, state: { paused: boolean }) {
  const transport: Pick<OniTransport, 'call' | 'status'> = {
    call: (name, args) => call(name, args),
    async status() { return { state: 'playing', message: 'test', paused: state.paused }; },
  };
  return transport;
}

test('参数错误时不访问游戏', async () => {
  let calls = 0;
  const transport = fake(async () => { calls++; return { ok: true, data: {} }; }, { paused: true });
  const result = await advanceWork(transport, { prefab: 'X', material: 'Water', seconds: 2 }, new AbortController().signal);
  assert.equal(result.ok, false);
  assert.equal(calls, 0);
});

test('要求存档开始时已暂停', async () => {
  let calls = 0;
  const transport = fake(async method => {
    calls++;
    return method === 'oni_events'
      ? { ok: true, data: { session: 'save-1', last: 1, next: 1, events: [], gap: false } }
      : { ok: true, data: {} };
  }, { paused: false });
  const result = await advanceWork(transport, { material: 'Water', kg: 10, seconds: 2 }, new AbortController().signal);
  assert.equal(result.ok, false);
  assert.equal(calls, 2);
  assert.deepEqual(result.data, { reason: '开始推进前必须已暂停且处于存档中。', current: undefined, target: 10, paused: false });
});

test('材料达到目标后暂停、移除本任务规则并恢复原速度', async () => {
  const state = { paused: true };
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  let targetReads = 0;
  const transport = fake(async (method, args) => {
    calls.push({ method, args });
    if (method === 'oni_events') return { ok: true, data: { session: 'save-1', last: 5, next: 5, events: [], gap: false } };
    if (method === 'oni_query' && (args.queries as { group: string }[])[0].group === 'status') {
      return { ok: true, data: [{ timeSeconds: 10, speedLevel: 2, paused: state.paused }] };
    }
    if (method === 'oni_query') {
      targetReads++;
      return { ok: true, data: [{ amount: targetReads > 1 ? 12 : 3 }] };
    }
    if (method === 'oni_watch') return { ok: true, data: { registered: true } };
    if (method === 'oni_execute') {
      const actions = args.actions as { action: string; args?: { level: number } }[];
      if (actions.some(action => action.action === 'resume')) state.paused = false;
      if (actions.some(action => action.action === 'pause')) state.paused = true;
      return { ok: true, data: {} };
    }
    return { ok: true, data: {} };
  }, state);
  const result = await advanceWork(transport, { material: 'Water', kg: 10, seconds: 1 }, new AbortController().signal);
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, { current: 12, target: 10, paused: true, complete: true });
  const watchCall = calls.find(call => call.method === 'oni_watch');
  assert.ok(watchCall);
  assert.equal(watchCall.args.value, 11);
  assert.equal(watchCall.args.op, 'gte');
  assert.equal(watchCall.args.once, true);
  assert.equal(watchCall.args.action, 'pause');
  assert.deepEqual(calls.filter(call => call.method === 'oni_unwatch').map(call => call.args), [{ id: watchCall.args.id }]);
  const executed = calls.filter(call => call.method === 'oni_execute').map(call => call.args.actions);
  assert.deepEqual(executed, [
    [{ action: 'speed', args: { level: 3 } }, { action: 'resume' }],
    [{ action: 'pause' }],
    [{ action: 'speed', args: { level: 2 } }],
  ]);
});

test('目标已完成时不恢复模拟或安装监测规则', async () => {
  const state = { paused: true };
  const methods: string[] = [];
  const transport = fake(async (method, args) => {
    methods.push(method);
    if (method === 'oni_events') return { ok: true, data: { session: 'save-1', last: 1, next: 1, events: [], gap: false } };
    if (method === 'oni_query' && (args.queries as { group: string }[])[0].group === 'status') return { ok: true, data: [{ paused: true, timeSeconds: 10, speed: 1 }] };
    if (method === 'oni_query') return { ok: true, data: [{ complete: true, prefab: 'OxygenDiffuser' }] };
    return { ok: true, data: {} };
  }, state);
  const result = await advanceWork(transport, { prefab: 'OxygenDiffuser', x: 1, y: 2, world: 0, seconds: 5 }, new AbortController().signal);
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, { current: true, target: true, paused: true, complete: true });
  assert.equal(methods.includes('oni_watch'), false);
  assert.equal(methods.includes('oni_execute'), false);
});

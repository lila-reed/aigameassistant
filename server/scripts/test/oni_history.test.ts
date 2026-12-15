import { test } from 'node:test';
import assert from 'node:assert/strict';
import tools from '../../config/agents/tools.json' with { type: 'json' };
import agent from '../../config/agents/game_helper/lila_oni_mcp.json' with { type: 'json' };
import { decideDuty } from '../ai_game_helper/lila_oni_mcp/decision.js';
import { scopedTransport } from '../ai_game_helper/lila_oni_mcp/duty_protocol.js';
import { reviewHistory, readHistory, workEvidence } from '../ai_game_helper/lila_oni_mcp/history.js';

test('history review methods are registered for the normal and compact assistant paths', () => {
  const methods = (tools.lila_oni_mcp.inputSchema as any).properties.method.enum as string[];
  assert.ok(methods.includes('oni_history'));
  assert.ok(methods.includes('oni_record'));
  assert.match(tools.lila_oni_mcp.description, /nextBefore/);
  assert.ok(agent.instructions.some((line) => line.includes('oni_history')));
  assert.ok(agent.instructions.some((line) => line.includes('oni_record')));
});

test('compact decisions can cross-check a device in history without executing an order', async () => {
  const calls: string[] = [];
  let turn = 0;
  const result = await decideDuty(
    {
      async call(method, args) {
        calls.push(method);
        if (method === 'oni_query') return { results: [{ group: 'status', data: { paused: true } }] };
        assert.equal(method, 'oni_history');
        assert.deepEqual(args, { group: 'device', deviceId: 17, limit: 6 });
        return { rows: [{ seq: 9, event: 'work_started', name: '鲁比' }], dropped: 0 };
      },
      async decide(_, facts) {
        if (turn++ === 0)
          return JSON.stringify({ text: '检查', history: { group: 'device', deviceId: 17, limit: 40 } });
        assert.match(facts, /work_started/);
        return JSON.stringify({ text: '鲁比开始操作' });
      },
      record() {},
    },
    { phase: 'inspect', incidents: [] },
    '复盘设备操作',
    '',
  );
  assert.equal(result.text, '鲁比开始操作');
  assert.deepEqual(calls, ['oni_query', 'oni_history']);
});

test('subscriptions require a host guard and cannot override the player or edit duty settings', async () => {
  const guard = { session: 'abc', saveId: 'xyz', world: 0, playerEpoch: 3 };
  const request = { op: 'remove', id: 'my-area' };
  const sent: object[] = [];
  const port = {
    async status(): Promise<never> {
      throw Error('unused');
    },
    async call(name: string, args: Record<string, unknown>) {
      sent.push({ name, args });
      return { ok: true, data: { removed: true } };
    },
  };
  assert.equal((await scopedTransport(port).call('oni_record', request)).ok, false);
  assert.equal((await scopedTransport(port, guard).call('oni_record', { ...request, guard })).ok, false);
  assert.equal(
    (await scopedTransport(port, guard, { phase: 'suggest', incidents: [], guard }).call('oni_record', request)).ok,
    false,
  );
  assert.equal((await scopedTransport(port, guard).call('oni_record', request)).ok, true);
  assert.deepEqual(sent, [{ name: 'oni_record', args: { ...request, guard } }]);
});

test('an empty history page is continued on the same timeline only', async () => {
  const calls: unknown[] = [];
  const page = await readHistory(
    async (_, args) => {
      calls.push(args);
      return calls.length === 1
        ? { session: 'one', rows: [], nextBefore: 31 }
        : { session: 'one', rows: [{ time: 23 }], nextBefore: null };
    },
    { group: 'crew' },
  );
  assert.deepEqual(calls, [
    { group: 'crew', limit: 6 },
    { group: 'crew', session: 'one', before: 31, limit: 6 },
  ]);
  assert.equal(page.rows[0].time, 23);
});

test('local transport and signal review reads live layers and pipe history', async () => {
  for (const layer of ['信号线路', '固体运输管道', '运载管道']) {
    const calls: unknown[] = [];
    await reviewHistory(
      {
        async call(method, args) {
          calls.push([method, args]);
          return { rows: [] };
        },
        async decide() { return JSON.stringify({ text: '无记录' }); },
        record() {},
      },
      '复盘世界0 (1,2) 的' + layer,
      false,
    );
    assert.deepEqual(calls, [
      ['oni_history', {}],
      ['oni_query', { queries: [{ group: 'layers', x: 1, y: 2 }] }],
      ['oni_history', { group: 'pipes', world: 0, x: 1, y: 2, limit: 12 }],
    ]);
  }
});

test('a model can subscribe once and the host reads the actual baseline before reporting', async () => {
  const calls: string[] = [];
  let turn = 0;
  const result = await reviewHistory(
    {
      async call(method, args) {
        calls.push(method);
        if (method === 'oni_record') return { created: true, subscription: { group: 'cells', id: 'farm', start: 30 } };
        return args.subscription ? { rows: [{ event: 'baseline', element: 'Water' }] } : { subscriptions: [] };
      },
      async decide(_, facts) {
        turn++;
        if (turn === 1) return JSON.stringify({ text: '等待宿主执行。' });
        if (turn === 2)
          return JSON.stringify({
            text: '登记',
            record: { op: 'add', id: 'farm', group: 'cells', world: 0, x: 1, y: 2 },
          });
        assert.match(facts, /Water/);
        return JSON.stringify({ text: '开始记录，基线是水。' });
      },
      record() {},
    },
    '给我订阅世界0 (1,2) 地图格',
    true,
  );
  assert.deepEqual(calls, ['oni_history', 'oni_record', 'oni_history']);
  assert.equal(result.blocked, false);
  assert.match(result.text, /基线/);
});

test('read-only review rejects a model trying to add a subscription', async () => {
  const result = await reviewHistory(
    {
      async call(method) {
        assert.equal(method, 'oni_history');
        return { subscriptions: [] };
      },
      async decide() {
        return JSON.stringify({ text: '记录', record: { op: 'add' } });
      },
      record() {},
    },
    '只读复盘',
    false,
  );
  assert.ok(result.blocked);
});

test('sparse partial pages and repeated jobs on one machine keep their own time ranges', async () => {
  const rows = [
    { seq: 4, time: 14, dupeId: 9, deviceId: 3, choreId: 2, event: 'work_completed' },
    { seq: 3, time: 11, dupeId: 9, deviceId: 3, choreId: 2, event: 'work_started' },
    { seq: 2, time: 9, dupeId: 9, deviceId: 3, choreId: 1, event: 'work_completed' },
    { seq: 1, time: 7, dupeId: 9, deviceId: 3, choreId: 1, event: 'work_started' },
  ];
  const data = await readHistory(
    async (_, args) => {
      if (!args.before) return { session: 'test', rows: rows.slice(0, 1), nextBefore: 4 };
      assert.equal(args.limit, 3);
      return { session: 'test', rows: rows.slice(1), nextBefore: null };
    },
    { group: 'device', limit: 4 },
  );
  const evidence = workEvidence(data);
  assert.deepEqual(evidence.rows, [
    { ...rows[0], startedAt: 11, startSeq: 3 },
    { ...rows[2], startedAt: 7, startSeq: 1 },
  ]);
  assert.equal(data.rows.length, 4);
});

test('previous branch and current pipe are separate sources', async () => {
  const result = await reviewHistory(
    {
      async call(method, args) {
        if (method === 'oni_query') return { results: [{ data: { element: 'Vacuum' } }] };
        if (!args.group)
          return {
            timelines: [
              { active: true, session: 'current' },
              { active: false, session: 'past' },
            ],
          };
        assert.equal(args.session, 'past');
        assert.equal(args.subscription, 'flowcheck');
        return { session: 'past', rows: [{ element: 'Water' }] };
      },
      async decide(_, facts) {
        assert.match(facts, /Vacuum/);
        assert.match(facts, /Water/);
        return JSON.stringify({ text: '现在为空，旧记录有水。' });
      },
      record() {},
    },
    '复盘上一条读档时间线名为 flowcheck 的液管 (86,106)',
    false,
  );
  assert.ok(!result.blocked);
});

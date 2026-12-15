import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

/** 仅限已知开发档。指定 --run 1201 可验证滚动窗口；默认只验证面板及静态订阅。 */
const SAVE = 'fb6eff81ff924063a647c2bec45b6f29';
const RUN = process.argv[2] === '--run' ? Number(process.argv[3]) : 0;
assert.ok(Number.isInteger(RUN) && RUN >= 0 && RUN <= 1201);
const client = new Client({ name: 'oni-replay-test', version: '0.12.0' });
const token = (await readFile(process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt', 'utf8')).trim();
const endpoint = new URL('http://127.0.0.1:18741/mcp/');
const id = 'replay-' + randomUUID();
const traces = [
  { id: 'test-pipe', group: 'pipes', layer: 'liquid', world: 0, x: 84, y: 106, width: 4, interval: 0.2, seconds: 1200 },
  { id: 'test-gas', group: 'pipes', layer: 'gas', world: 0, x: 84, y: 106, seconds: 10 },
  { id: 'test-cells', group: 'cells', world: 0, x: 92, y: 120, width: 3, height: 2, interval: 1, seconds: 1200 },
];

/** 预期失败也必须由 MOD 明确拒绝。 */
async function call(name, args = {}, error = false) {
  const r = await client.callTool({ name, arguments: args });
  assert.equal(!!r.isError, error, name + ' ' + JSON.stringify(r.structuredContent ?? r.content).slice(0, 320));
  return r.structuredContent;
}
const history = (args = {}) => call('oni_history', args);
const execute = (...actions) => call('oni_execute', { requestId: randomUUID(), actions });
async function check() {
  const result = await call('oni_query', {
    queries: [{ group: 'difficulty' }, { group: 'status' }, { group: 'duplicants' }],
  });
  const [settings, status, crew] = result.results.map((row) => row.data);
  assert.equal(settings.saveId, SAVE);
  assert.equal(settings.sandbox, true);
  assert.equal(status.activeWorld, 0);
  assert.equal(status.duplicants, 3);
  return { session: settings.session, status, people: crew.items };
}

/** 用真实按钮验证本机开关、助手撤销权限和监测区域互相独立。 */
async function panel(session) {
  const click = (key) => call('oni_ui', { tab: 'history', click: key, session });
  assert.equal((await call('oni_ui', { tab: 'history' })).tab, 'history');
  const initial = await history();
  assert.deepEqual(initial.settings, { crew: true, device: true, allowAgent: true, cycles: 2 });
  assert.deepEqual(initial.subscriptions, []);
  try {
    await click('more');
    await click('crew');
    await click('device');
    assert.deepEqual((await history()).settings, { crew: false, device: false, allowAgent: true, cycles: 3 });
    await click('less');
    await click('crew');
    await click('device');
    await click('cells');
    const range = (op, extra = {}) => call('oni_test_blueprint', { session, op, ...extra });
    await range('rangeInput', { text: 'ONI1[' + SAVE + '/0/92,119:94,121]' });
    assert.equal((await range('rangeApply')).open, false);
    const test = { op: 'add', ...traces[0] };
    assert.ok((await call('oni_record', test)).created);
    assert.equal((await call('oni_record', test)).created, false);
    await call('oni_record', { ...test, seconds: 42 }, true);
    await call('oni_record', { ...test, id: 'hidden', x: 0, y: 0 }, true);
    await call('oni_record', { ...test, id: 'huge', width: 16, height: 16 }, true);
    await call('oni_record', { ...test, id: 'wrong-world', world: 2 }, true);
    await call('oni_record', { op: 'remove', id: 'ui-cells' }, true);
    await click('agent');
    await call('oni_record', test, true);
    const active = (await history()).subscriptions;
    assert.equal(active.length, 1);
    assert.equal(active[0].player, true);
    assert.equal((await history({ group: 'cells', subscription: 'ui-cells' })).rows.length, 9);
  } finally {
    const state = await history();
    if (!state.settings.crew) await click('crew');
    if (!state.settings.device) await click('device');
    if (state.settings.cycles === 3) await click('less');
    if (!state.settings.allowAgent) await click('agent');
    if (state.subscriptions.some((t) => t.id === 'ui-cells')) await click('cells');
    await call('oni_ui', { open: false });
  }
  console.log('panel verified', session);
}

/** 一次只读一小页。即使空页也要检查续读游标。 */
async function recent(group, event, limit = 2) {
  let before;
  for (let page = 0; page < 100; page++) {
    const result = await history({ group, event, limit, before });
    assert.equal(result.unreadable, 0);
    if (result.rows.length || result.nextBefore === null) return result.rows;
    assert.ok(!before || result.nextBefore < before);
    before = result.nextBefore;
  }
  throw Error('Too many pages');
}

/** 将进度、健康与分配的缓冲容量同步写到测试日志。任何危险迹象立即停止。 */
async function run() {
  const start = await check();
  assert.ok(start.status.paused);
  const state = await call('oni_assist');
  assert.ok(!state.online && state.mode === 'standby');
  assert.deepEqual((await history()).subscriptions, []);
  let watched = false,
    advanced = false;
  try {
    await panel(start.session);
    for (const t of traces) await call('oni_record', { op: 'add', ...t });
    const initial = await history();
    await wait(550);
    assert.equal((await history()).storage.events, initial.storage.events);
    const pipe = (await history({ group: 'pipes', subscription: 'test-pipe' })).rows;
    assert.ok(pipe.length >= 4 && pipe[0].present);
    if (!RUN) return;
    const end = start.status.timeSeconds + RUN;
    await call('oni_watch', {
      id,
      query: { group: 'status' },
      path: 'timeSeconds',
      op: 'gte',
      value: end,
      once: true,
      action: 'pause',
    });
    watched = true;
    advanced = true;
    await execute({ action: 'speed', args: { level: 3 } }, { action: 'resume' });
    let next = 0;
    for (let n = 0; n < RUN + 15; n++) {
      await wait(1500);
      const { status, people, session } = await check();
      assert.equal(session, start.session);
      const elapsed = status.timeSeconds - start.status.timeSeconds;
      if (elapsed >= next || status.paused) {
        const { storage, dropped, warning, limited, subscriptions } = await history();
        console.log(
          JSON.stringify({
            elapsed,
            events: storage.events,
            dropped,
            warning,
            limited,
            bytes: storage.activeBytes,
            buffer: storage.retainedBufferBytes,
            peak: storage.peakPending,
            disk: storage.diskBytes,
            subs: subscriptions.length,
            crew: people.map((d) => [d.chore, d.health, Math.round(d.breath), Math.round(d.calories / 1000)]),
          }),
        );
        assert.ok(!dropped && !warning && !limited && storage.retainedBufferBytes <= storage.maxBufferBytes);
        next += 60;
      }
      if (people.some((d) => d.health < 90 || d.breath < 15 || d.stress > 55 || d.calories < 150000))
        throw Error('crew risk');
      if (status.paused || elapsed >= RUN) break;
    }
  } finally {
    await call('oni_pause');
    await wait(1100);
    const end = await check();
    assert.equal(end.session, start.session);
    assert.ok(end.status.paused);
    if (watched) await call('oni_unwatch', { id });
    for (const t of traces) await call('oni_record', { op: 'remove', id: t.id });
    if (advanced) await execute({ action: 'speed', args: { level: start.status.speed } }, { action: 'save' });
    const final = await check();
    assert.ok(final.status.paused && final.status.speed === start.status.speed);
    console.log('PAUSED', final.status.timeSeconds, await history());
  }
  if (RUN) {
    assert.ok((await check()).status.timeSeconds - start.status.timeSeconds >= RUN - 1);
    for (const [group, event] of [
      ['crew', 'chore_selected'],
      ['device', 'work_started'],
      ['device', 'device_started'],
      ['cells', 'changed'],
      ['pipes', 'changed'],
    ]) {
      const rows = await recent(group, event);
      console.log(group, event, JSON.stringify(rows));
      if (RUN >= 600 && group !== 'pipes') assert.ok(rows.length);
    }
  }
}
await client.connect(
  new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers: { 'X-ONI-Control': token }, redirect: 'error' },
  }),
);
try {
  await run();
} finally {
  await client.close();
}

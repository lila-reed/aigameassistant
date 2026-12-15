/** 只在玩家授权的测试沙盒运行。不会替线上值守修改任何模式。 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

/** 经由 MOD 的真实主线程，串行验证三个模式及辅助建议的一次性批准。 */
async function testSettings() {
  const client = new Client({ name: 'oni-setting-test', version: '1.0.0' });
  const token = (await readFile(process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt', 'utf8')).trim();
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18741/mcp/'), {
      requestInit: { headers: { 'X-ONI-Control': token }, redirect: 'error' },
    }),
  );
  async function call(name, args = {}, fails = false) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(!!result.isError, fails, name + ' ' + JSON.stringify(result.content).slice(0, 300));
    return result.structuredContent;
  }
  try {
    const initial = await call('oni_assist');
    assert.ok(
      initial.paused && initial.saveId && !initial.online && !initial.offer,
      '需要在暂停的测试存档中停用线上值守',
    );
    assert.equal((await call('oni_query', { queries: [{ group: 'difficulty' }] })).results[0].data.sandbox, true);
    assert.ok(!initial.rules.some((r) => r.type === 'oxygen_deficit' || r.label === '氧气生成不足'));
    const { saveId, session } = initial;
    const auth = { host: randomUUID(), saveId, session };
    const command = (op, extra = {}) => call('oni_assist', { ...auth, op, ...extra });
    const click = (click, tab = 'events') => call('oni_ui', { open: true, tab, session, click });
    const applyPlatformMode = async (mode) => {
      const base = { session, saveId, mode, ai: true, developer: true };
      const first = await call('oni_platform', base);
      if (first.request) await call('oni_platform', { ...base, ack: first.request.id });
    };
    await applyPlatformMode('standby');
    const snapshot = async () => {
      await delay(700);
      console.log('截图', (await call('oni_screenshot')).path);
    };
    try {
      let state = await command('pulse');
      await click('standby');
      await call('oni_ui', { open: true, tab: 'events' });
      await snapshot();
      assert.equal((await command('pulse')).mode, 'standby');
      await click('emergency');
      assert.equal((await command('pulse')).emergency, !initial.emergency);
      await click('emergency');
      await click('assist');
      await applyPlatformMode('assist');
      if (!initial.rules.find((r) => r.type === 'skill_point').enabled) await click('skill_point');
      await delay(1200);
      state = await command('pulse');
      console.log(
        '现场',
        state.mode,
        state.active.map((a) => a.summary),
      );
      assert.equal(state.mode, 'assist');
      const incident = state.active.find((a) => a.type === 'skill_point') ?? state.active[0];
      assert.ok(incident, '请在有可用技能点或其他真实事件的测试档中执行');
      const id = randomUUID();
      const incidents = [incident.id];
      const actions = [{ action: 'pause' }];
      const guard = {
        ...auth,
        world: state.world,
        revision: state.revision,
        playerEpoch: state.playerEpoch,
        incidents,
        offer: id,
      };
      const attempt = (fails) => call('oni_execute', { requestId: randomUUID(), guard, actions }, fails);
      await command('offer', {
        id,
        revision: state.revision,
        incidents,
        actions,
        text: '界面验证 · ' + incident.summary + '。是否代办一次暂停检查？',
      });
      await attempt(true);
      await call('oni_ui', { open: true, tab: 'watches' });
      await snapshot();
      await click('accept', 'watches');
      assert.equal((await command('pulse')).offer.state, 'approved');
      await call('oni_execute', { requestId: randomUUID(), guard, actions: [...actions, ...actions] }, true);
      assert.ok((await attempt(false)).ok);
      assert.equal((await command('pulse')).offer, null);
      await attempt(true);
      await command('clear', { id });
      await attempt(true);
      await command('offer', {
        id: randomUUID(),
        revision: state.revision,
        incidents,
        actions,
        text: '界面验证 · 拒绝后不可执行。',
      });
      await click('decline', 'watches');
      assert.equal((await command('pulse')).offer.state, 'rejected');
      await click('takeover');
      await applyPlatformMode('takeover');
      state = await command('pulse');
      assert.equal(state.mode, 'takeover');
      assert.equal(state.offer, null);
      await attempt(true);
      guard.revision = state.revision;
      delete guard.offer;
      assert.ok((await attempt(false)).ok);
      await click(incident.type);
      await attempt(true);
      assert.ok(!(await command('pulse')).active.some((a) => a.id === incident.id));
      console.log('辅助确认、拒绝、接管、权限代次和事件撤销正常');
    } finally {
      const current = await call('oni_assist');
      if (current.session === session) {
        for (const rule of current.rules)
          if (rule.enabled !== initial.rules.find((r) => r.type === rule.type).enabled) await click(rule.type);
        if (current.emergency !== initial.emergency) await click('emergency');
        await click(initial.mode);
        await applyPlatformMode(initial.mode);
        await call('oni_ui', { open: false });
        if (current.online) await command('stop');
        await call('oni_pause');
        await delay(900);
        const end = await call('oni_assist');
        assert.ok(end.paused && !end.online && end.mode === initial.mode && end.emergency === initial.emergency);
        assert.deepEqual(end.rules, initial.rules);
      }
    }
  } finally {
    await client.close();
  }
}
await testSettings();

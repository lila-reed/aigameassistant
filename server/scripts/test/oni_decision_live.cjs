/** 在临时数据目录中启动 loopback 助手，使用本地订阅。仅显式运行时消耗额度。 */
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../../..');
const game = path.join(root, 'mcp/oxygennotincluded/client.mjs');
const modelName = 'gpt-6-luna';
const account = process.env.ONI_TEST_ACCOUNT;
const tasks = process.argv.slice(2);
if (!account || !tasks.length) throw Error('需指定 ONI_TEST_ACCOUNT 和至少一项指令（--connect 只测连接）');
if (tasks.includes('--rollback-cancel') && tasks.length !== 1) throw Error('取消回退演练需要单独运行');
const cfg = require('../../config/main.json');
fs.mkdirSync(path.join(root, '.bin'), { recursive: true });
const directory = fs.mkdtempSync(path.join(root, '.bin/oni-live-'));
process.env.ASSISTANT_DATABASE_FILE = path.join(directory, cfg.databaseFileName);
process.env.PORT = '0';
// 演练只覆盖真实提案与取消。传输层拦截提交，测试不能代替玩家完成确认。
let cancellation = false;
if (tasks[0] === '--rollback-cancel') {
  const { OniTransport } = require('../ai_game_helper/lila_oni_mcp/transport.ts');
  const original = OniTransport.prototype.rollback;
  OniTransport.prototype.rollback = async function (args, signal) {
    assert.ok(['list', 'prepare', 'status', 'cancel'].includes(args.op), '测试禁止提交读档');
    if (args.op === 'list') {
      const live = await this.assist();
      assert.ok(
        live.saveId === 'fb6eff81ff924063a647c2bec45b6f29' &&
          live.paused &&
          !live.online &&
          (await this.memoryContext()).sandbox,
      );
    }
    const data = await original.call(this, args, signal);
    if (args.op === 'list')
      console.log(
        'POINTS',
        data.targets.map((p) => [p.cycle, p.seconds]),
      );
    if (args.op === 'prepare') {
      console.log('PROPOSAL', data.state, args.analysis);
      assert.equal(data.state, 'waiting');
      await delay(500);
      console.log('DIALOG', await this.capture(AbortSignal.timeout(5000)));
      assert.throws(() => local('oni_test_confirm'));
      await delay(500);
      const state = await original.call(this, { op: 'status', id: args.id }, signal);
      assert.equal(state.state, 'waiting');
      const cancelled = await original.call(this, { op: 'cancel', id: args.id }, signal);
      cancellation = cancelled.state === 'cancelled';
    }
    return data;
  };
}
/** 只在本机测试端模拟游戏输入、关闭窗口及收尾暂停。 */
function local(method, args = {}) {
  return JSON.parse(
    execFileSync(process.execPath, [game, method, JSON.stringify(args)], { encoding: 'utf8', timeout: 15000 }),
  );
}

/** 通过 loopback /api/oni-helper 测试任务，不使用登录凭据。 */
async function run(server) {
  const db = require('../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.ts').getSqliteManager();
  const { agentSettings } = require('../platform/agent_settings.ts');
  const origin = 'http://127.0.0.1:' + server.address().port;
  /** 所有控制请求仅来自同源 loopback，不携带认证凭据。 */
  async function api(route, data) {
    const response = await fetch(origin + '/api/oni-helper/' + route, {
      method: data ? 'POST' : 'GET',
      body: data && JSON.stringify(data),
      headers: {
        Connection: 'close',
        Origin: origin,
        'Content-Type': 'application/json',
      },
    });
    const body = await response.json();
    assert.ok(response.ok, body.error);
    return body;
  }
  try {
    db.models.addSubscription(account, '测试订阅');
    agentSettings().put('oni-luna', 'codex:' + account, modelName);
    const { models } = await api('models');
    const model = models.find((m) => m.label.includes(modelName) && m.label.includes('codex'));
    assert.ok(model, '未找到订阅模型');
    const { game: state } = await api('state');
    console.log('LIVE', state, model.label);
    assert.equal(state.state, 'playing');
    assert.equal(state.paused, true);
    if (tasks[0] === '--goal-test') return await goalTrial(api, model.id);
    if (tasks[0] === '--idle') return await idleTrial(api, model.id);
    if (tasks[0] === '--duty') return await dutyTrial(api, model.id);
    for (const task of tasks) {
      const readOnly = task.startsWith('--read=');
      const text = task === '--rollback-cancel' ? '请申请回档' : readOnly ? task.slice('--read='.length) : task;
      const check = text === '--connect';
      let input = {
        prompt: '调用 oni_get_status 判断 MOD 与游戏是否实际连通。报告周期、复制人数和暂停状态。只读，不执行其他操作。',
      };
      if (!check) {
        const { messages } = local('oni_test_reply', { text });
        local('oni_ui', { open: false });
        const last = messages.at(-1);
        assert.equal(last.source, 'game');
        assert.equal(last.text, text);
        input = { messageId: last.id };
      }
      const { id } = await api('run', { ...input, model: model.id, control: !check && !readOnly });
      console.log('TASK', id, text);
      let index = 0;
      for (;;) {
        await delay(800);
        const { task, busy } = await api('state?task=' + id);
        for (const event of task.events.slice(index)) {
          if (event.kind === 'call' || event.kind === 'error' || event.title.startsWith('知识库'))
            console.log(event.title, event.detail?.slice(0, 720));
        }
        index = task.events.length;
        if (!busy) {
          console.log('RESULT', task.phase, task.text, JSON.stringify(task.usage));
          if (tasks[0] === '--rollback-cancel') {
            assert.equal(task.phase, 'blocked');
            assert.ok(cancellation && task.text.includes('没有读档'));
            assert.ok(task.events.some((e) => e.title === '回退前复盘' && e.detail.includes('work_')));
            console.log('ROLLBACK_CANCEL_PASS');
          } else assert.equal(task.phase, 'done');
          if (check) assert.ok(task.events.some((e) => e.kind === 'result' && e.title === 'oni_get_status'));
          break;
        }
      }
    }
  } finally {
    local('oni_pause');
    await delay(1000);
    const status = local('oni_get_status');
    console.log('PAUSED', status.paused);
    assert.equal(status.paused, true);
  }
}

async function start() {
  const application = require('../platform/application.ts');
  const instance = await application.start();
  try {
    await run(instance.server);
  } finally {
    await instance.stop();
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

start().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

/** 测试账号及目标仅写临时库。只在暂停、无其他宿主的开发沙盒运行。 */
async function dutyTrial(api, model) {
  const original = local('oni_assist');
  const { session } = original;
  assert.ok(original.paused && !original.online && original.saveId);
  assert.ok(local('oni_query', { queries: [{ group: 'difficulty' }] }).results[0].data.sandbox);
  const click = (click, tab = 'events') => local('oni_ui', { open: true, session, tab, click });
  const close = () => local('oni_ui', { open: false });
  async function wait(check) {
    const deadline = Date.now() + 200000;
    while (Date.now() < deadline) {
      const state = await api('state');
      if (check(state)) return state;
      await delay(1200);
    }
    throw Error('值守测试超时');
  }
  function report(state) {
    const { task } = state;
    console.log('DUTY', state.duty.status, task?.phase, task?.text, JSON.stringify(task?.usage));
    for (const event of task?.events ?? [])
      if (['call', 'error'].includes(event.kind)) console.log(event.title, event.detail?.slice(0, 280));
    assert.equal(task?.phase, 'done');
    assert.ok(task.events.some((e) => e.title === 'oni_query' && e.kind === 'call'));
  }
  try {
    click('standby');
    for (const rule of original.rules)
      if (
        (rule.type === 'print_ready' && !rule.enabled) ||
        (rule.type !== 'print_ready' && original.active.some((i) => i.type === rule.type))
      )
        click(rule.type);
    close();
    await api('duty', { op: 'start', model, librarian: model, session });
    await delay(4000);
    const standby = await api('state');
    assert.equal(standby.history.length, 0);
    assert.ok(
      standby.duty.active.some((i) => i.type === 'print_ready'),
      '本次试验需要有打印物可用',
    );
    click('assist');
    close();
    const assist = await wait((s) => s.task?.phase && !s.busy && s.duty.log.length >= 4);
    report(assist);
    if (local('oni_assist').offer?.state === 'waiting') {
      click('decline', 'watches');
      close();
    }
    await delay(2600);
    click('takeover');
    close();
    await wait((s) => s.duty.mode === 'takeover');
    const input =
      '/改目标 只读核对当前世界第 83 列、第 105 行的液泵是否在工作，若停机请按 machine 实际字段指出原因。不要改动任何设施。';
    local('oni_test_reply', { text: input });
    close();
    const result = await wait(
      (s) => !s.busy && s.history.length >= 2 && s.duty.goals[0] && !s.duty.goals[0].note.startsWith('进行中'),
    );
    report(result);
    assert.equal(result.duty.goals[0].state, 'done');
    assert.equal(result.task.control, false);
    assert.ok(result.task.events.some((e) => e.kind === 'call' && e.detail?.includes('machine')));
    console.log('DUTY_PASS', JSON.stringify(result.duty.goals));
  } finally {
    await api('duty', { op: 'stop' }).catch(() => {});
    const final = local('oni_assist');
    if (final.session === session) {
      for (const rule of final.rules)
        if (rule.enabled !== original.rules.find((r) => r.type === rule.type).enabled) click(rule.type);
      click(original.mode);
      close();
    }
  }
}

/** 普通施工的接管实验，只有本测试驱动可以推进模拟。 */
async function goalTrial(api, model) {
  const { OniTransport } = require('../ai_game_helper/lila_oni_mcp/transport.ts');
  const { scopedTransport, guardFrom } = require('../ai_game_helper/lila_oni_mcp/duty_protocol.ts');
  const { advanceWork } = require('../ai_game_helper/lila_oni_mcp/work.ts');
  const game = new OniTransport();
  const original = local('oni_assist');
  const { session } = original;
  assert.equal(original.saveId, 'fb6eff81ff924063a647c2bec45b6f29');
  assert.ok(original.paused && !original.online && (await game.memoryContext()).sandbox);
  const target = { world: 0, x: 93, y: 111, prefab: 'PlanterBox' };
  const click = (click) => local('oni_ui', { open: true, session, tab: 'events', click });
  const report = (state) => {
    const { task } = state;
    console.log('GOAL', task.phase, task.text, task.usage, state.duty.goals[0]?.note);
    for (const event of task.events)
      if (event.kind === 'call' || event.kind === 'error') console.log(event.title, event.detail?.slice(0, 290));
  };
  async function wait(previous) {
    const deadline = Date.now() + 150000;
    while (Date.now() < deadline) {
      const state = await api('state');
      if (!state.busy && state.task && state.task.id !== previous && state.duty.goals[0]?.note !== '进行中，等待回读')
        return state;
      await delay(1100);
    }
    throw Error('未收到值守回执');
  }
  try {
    for (const rule of original.rules)
      if (rule.enabled && ['print_ready', 'idle'].includes(rule.type)) click(rule.type);
    click('takeover');
    local('oni_ui', { open: false });
    await api('duty', { op: 'start', model, librarian: model, session });
    const text =
      '在世界0的(93,111)放置一个种植箱 PlanterBox，预留至少500 kg 泥土，不能开挖。先查 facility，已竣工即按现场验收，已在施工就等待，不得重复下单。新建时请用 oni_plan 的 module 方案 planters、count=1，确认合适则提交。由我推进时间，请登记完工验收。';
    await api('duty', { op: 'saveGoal', text, priority: 7, session });
    const first = await wait();
    report(first);
    assert.equal(first.task.phase, 'done');
    if (first.duty.goals[0].state !== 'done') {
      assert.equal(first.duty.goals[0].state, 'waiting');
      assert.ok(first.duty.goals[0].note.includes('游戏秒'));
      await delay(4500);
      assert.equal((await api('state')).history.length, 1);
      const work = await advanceWork(
        scopedTransport(game, guardFrom(original)),
        { ...target, seconds: 110 },
        AbortSignal.timeout(90000),
      );
      console.log('WORK', work);
      assert.ok(work.ok);
      const final = await wait(first.task.id);
      report(final);
      assert.equal(final.duty.goals[0].state, 'done');
      assert.equal(final.history.length, 2);
    }
    const read = await game.call('oni_query', {
      queries: [{ group: 'facility', x: target.x, y: target.y, world: target.world }],
    });
    const actual = read.data.results[0].data;
    assert.ok(actual.complete && actual.prefab === target.prefab);
    console.log('GOAL_PASS', actual);
  } finally {
    await api('duty', { op: 'stop' }).catch(() => {});
    if ((await game.assist()).session === session) {
      const final = local('oni_assist');
      for (const rule of final.rules)
        if (rule.enabled !== original.rules.find((r) => r.type === rule.type).enabled) click(rule.type);
      click(original.mode);
      local('oni_ui', { open: false });
    }
  }
}

/** 真实的工作时段空闲事件。持有游戏内截止监测才可推进，不替玩家批准任何建议。 */
async function idleTrial(api, model) {
  const { OniTransport } = require('../ai_game_helper/lila_oni_mcp/transport.ts');
  const { guardFrom, scopedTransport } = require('../ai_game_helper/lila_oni_mcp/duty_protocol.ts');
  const real = new OniTransport();
  const original = await real.assist();
  const { session, saveId, world, speed } = original;
  assert.equal(saveId, 'fb6eff81ff924063a647c2bec45b6f29');
  assert.ok(original.paused && !original.online && world === 0 && (await real.memoryContext()).sandbox);
  const game = scopedTransport(real, guardFrom(original));
  const command = async (actions) => {
    const result = await game.call('oni_execute', { requestId: randomUUID(), actions });
    assert.ok(result.ok && result.data.ok, JSON.stringify(result.data));
  };
  const click = (click) => local('oni_ui', { open: true, session, tab: 'events', click });
  const originalRules = local('oni_assist').rules;
  const id = 'idle-check-' + randomUUID();
  let registered = false,
    started = false;
  try {
    const prior = (await real.call('oni_query', { queries: [{ group: 'duplicants' }] })).data.results[0].data.items;
    assert.ok(
      prior.some((d) => d.chore === 'IdleChore'),
      '需要刚进入工作时段空闲的复制人',
    );
    assert.ok(prior.every((d) => d.breath >= 80 && d.health >= 90 && d.stress < 40));
    for (const rule of originalRules) {
      if ((rule.enabled && rule.type === 'print_ready') || (!rule.enabled && rule.type === 'idle')) click(rule.type);
    }
    click('assist');
    local('oni_ui', { open: false });
    await api('duty', { op: 'start', model, librarian: model, session });
    if (!original.active.some((i) => i.type === 'idle')) {
      const limit = original.timeSeconds + 43;
      const watch = await game.call('oni_watch', {
        id,
        query: { group: 'status' },
        path: 'timeSeconds',
        op: 'gte',
        value: limit,
        action: 'pause',
        once: true,
      });
      assert.ok(watch.ok);
      registered = true;
      started = true;
      await command([{ action: 'speed', args: { level: 3 } }, { action: 'resume' }]);
      const end = Date.now() + 60000;
      let latest;
      do {
        await delay(600);
        latest = await real.assist();
        const observed = (await real.call('oni_query', { queries: [{ group: 'duplicants' }] })).data.results[0].data
          .items;
        console.log(
          'TICK',
          Math.round(latest.timeSeconds - original.timeSeconds),
          observed.map((i) => i.chore),
          latest.active.map((i) => i.type),
        );
        assert.equal(latest.session, session);
        if (latest.active.some((i) => i.type === 'idle')) break;
        if (latest.active.some((i) => i.priority === 1)) throw Error('发生紧急事件，立即终止本次测试');
      } while (!latest.paused && latest.timeSeconds < limit + 2 && Date.now() < end);
      await command([{ action: 'pause' }, { action: 'speed', args: { level: speed } }]);
    }
    const stopped = await real.assist();
    assert.ok(stopped.paused && stopped.speed === speed);
    started = false;
    console.log(
      'IDLE',
      stopped.timeSeconds - original.timeSeconds,
      stopped.active.map((i) => [i.type, i.summary, i.data.idleSeconds]),
    );
    assert.ok(
      stopped.active.some((i) => i.type === 'idle' && i.data.idleSeconds >= 30),
      '本次未出现连续工作空闲',
    );
    const deadline = Date.now() + 95000;
    do {
      const { task, busy, duty, history } = await api('state');
      if (task && !busy && task.phase !== 'running' && duty.log.length >= 3) {
        console.log('DUTY', task.phase, task.text, task.usage, '任务数', history.length);
        assert.equal(task.phase, 'done');
        assert.ok(task.prompt.includes('idle'));
        assert.equal(task.automation, 'suggest');
        assert.doesNotMatch(task.text, /没有.{0,10}接口|无可用接口|oni_execute/);
        assert.ok(task.events.some((e) => e.kind === 'call' && e.title === 'oni_query'));
        const events = task.events.filter((e) => e.title === 'oni_execute' && e.kind === 'result');
        assert.ok(events.every((event) => event.detail.includes('preview')));
        await delay(3800);
        assert.equal((await api('state')).history.length, history.length, '同一事件不可重复唤醒');
        return;
      }
      await delay(900);
    } while (Date.now() < deadline);
    throw Error('未收到空闲反馈');
  } finally {
    try {
      if (started) await command([{ action: 'pause' }, { action: 'speed', args: { level: speed } }]);
      const now = await real.assist();
      if (registered && now.session === session && now.paused) await game.call('oni_unwatch', { id });
    } finally {
      await api('duty', { op: 'stop' }).catch(() => {});
      const current = local('oni_assist');
      if (current.session === session) {
        for (const rule of current.rules)
          if (rule.enabled !== originalRules.find((old) => old.type === rule.type).enabled) click(rule.type);
        click(original.mode);
        local('oni_ui', { open: false });
      }
    }
  }
}

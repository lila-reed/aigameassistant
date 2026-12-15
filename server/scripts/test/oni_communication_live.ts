import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { loadCodexAccounts } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { OniJournal } from '../ai_game_helper/lila_oni_mcp/journal.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const MODEL = 'gpt-6-luna';
const LIMIT_MS = 240_000;
const execFileAsync = promisify(execFile);

/** 使用项目的本机客户端运行仅供人工调试的游戏交互工具。 */
async function clientCall<T>(method: string, args: Record<string, unknown> = {}): Promise<T> {
  const { stdout } = await execFileAsync(process.execPath, [
    'mcp/oxygennotincluded/client.mjs', method, JSON.stringify(args),
  ], { encoding: 'utf8', timeout: 15_000 });
  return JSON.parse(stdout) as T;
}

/** 本机显式启用的订阅通信验收，仅向模型开放消息与弹窗能力。 */
test('Codex 读取玩家消息并发送消息和原生提醒', { skip: ACCOUNT !== 'personal' }, async () => {
  const account = (await loadCodexAccounts()).find(item => item.id === ACCOUNT);
  assert.ok(account, '请确认本机存在 personal 测试账户');

  const transport = new OniTransport();
  const initial = await transport.status();
  assert.equal(initial.state, 'playing', initial.message);
  assert.equal(initial.paused, true, '请先暂停测试存档');

  const taskId = randomUUID();
  const journal = new OniJournal(taskId, transport);
  const codeA = '口令A-' + randomUUID().slice(0, 8);
  const codeB = '口令B-' + randomUUID().slice(0, 8);
  const observedReplies: string[] = [];
  const observedAlerts: string[] = [];
  let injected = false;

  const prompt = '在游戏内按顺序执行以下四次工具调用，每次只调一个方法。第1次 oni_messages 读取最新一条 game 消息。第2次 oni_send_message，text 填「收到 」加最新的完整口令A（包括连字符和编号）。第3次 oni_alert，text 填「重要提醒 」加第2次工具回执 playerMessages 里的完整口令B。第4次 oni_send_message，text 填「已提醒 」加完整口令B。每一步都要拿到实际回执再继续，不重复查询。最后汇报。';
  let alertOpen = false;
  let answer = '';
  let delivered = false;
  console.log('任务', taskId);
  await journal.write({ kind: 'user', model: MODEL, text: prompt, control: true });
  try {
    const ui = await clientCall<{ alert: boolean }>('oni_ui');
    assert.equal(ui.alert, false, '已有其他待确认提醒');
    await clientCall('oni_test_reply', { text: codeA });
    await journal.write({ kind: 'test-player-reply', text: codeA });
    await journal.watch();
    const outcome = await runOniTask({
      prompt,
      control: true,
      signal: AbortSignal.timeout(LIMIT_MS),
      runtime: async () => createCodexRuntime({ accountId: account.id, model: MODEL }),
      emit: event => console.log(event.title, event.kind === 'call' ? event.detail : ''),
      record: entry => journal.write(entry),
      playerUpdates: async () => {
        const updates = await journal.playerUpdates();
        if (JSON.stringify(updates).includes(codeB)) delivered = true;
        return updates;
      },
      transport: {
        status: signal => transport.status(signal),
        async call(name, args, signal) {
          assert.ok(['oni_messages', 'oni_send_message', 'oni_alert'].includes(name), `禁止的工具调用: ${name}`);
          if (name === 'oni_messages') assert.equal(injected, false, '中途消息必须由本轮工具回执送达');
          const result = await transport.call(name, args, signal);
          assert.ok(result.ok, JSON.stringify(result.data).slice(0, 200));
          if (name === 'oni_send_message') {
            const messages = (result.data as {messages: {text: string; source: string}[]}).messages;
            assert.equal(messages.at(-1)?.text, args.text);
            assert.equal(messages.at(-1)?.source, 'external');
            assert.equal(typeof args.text, 'string');
            observedReplies.push(args.text as string);
          }
          if (name === 'oni_alert') {
            assert.equal(typeof args.text, 'string');
            assert.equal((result.data as {shown: boolean}).shown, true);
            alertOpen = true;
            observedAlerts.push(args.text as string);
          }
          if (name === 'oni_send_message' && !injected) {
            injected = true;
            await clientCall('oni_test_reply', { text: codeB });
            await journal.write({ kind: 'test-player-reply', text: codeB });
          }
          return result;
        },
      },
    });

    answer = outcome.text;
    console.log(MODEL, outcome.text);
    assert.ok(delivered, '未向模型传递玩家中途消息');
    assert.equal(outcome.blocked, false, outcome.text);
    assert.ok(injected, '模型没有发送首条消息，未能注入第二条玩家消息');
    assert.ok(observedReplies.some(message => message.includes(codeA)), '首条回执未引用口令 A');
    assert.ok(observedReplies.some(message => message.includes(codeB)), '后续游戏消息未引用口令 B');
    assert.ok(observedAlerts.some(message => message.includes(codeB)), '原生弹窗未引用口令 B');
    assert.ok(observedReplies.some(message => message.includes(codeA)) && observedReplies.length >= 2);

    const screenshot = await clientCall<{ path?: string }>('oni_screenshot');
    assert.ok(screenshot.path, '截图工具未返回保存路径');
    console.log('ONI 截图:', screenshot.path);
    await journal.write({ kind: 'screenshot', path: screenshot.path });
    const confirmation = await clientCall<{confirmed: boolean; visible: boolean}>('oni_test_confirm');
    assert.equal(confirmation.confirmed, true);
    assert.equal(confirmation.visible, false);
    alertOpen = false;
    await journal.write({ kind: 'test-confirm', result: confirmation });
    await clientCall('oni_ui', { open: false });
    await journal.write({ kind: 'ui-closed' });
  } finally {
    if (alertOpen) await clientCall('oni_test_confirm').catch(() => undefined);
    await journal.finish({ kind: 'assistant', text: answer });
    await clientCall('oni_ui', { open: false }).catch(() => undefined);
    await transport.call('oni_execute', { requestId: randomUUID(), actions: [{ action: 'pause' }] });
    const state = await transport.status();
    console.log(state);
    assert.equal(state.paused, true, '测试结束后存档必须保持暂停');

  }
});

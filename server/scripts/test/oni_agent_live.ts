import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { loadCodexAccounts } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const MODEL = 'gpt-6-luna';
const LIMIT_MS = 180_000;

/** 本机显式启用的订阅冒烟测试。只开放读取和氧气视图切换，不改变网站账户权限。 */
test('Codex 自主查询、切换视图、核验并复原', { skip: !ACCOUNT }, async () => {
  const account = (await loadCodexAccounts()).find(item => item.id === ACCOUNT);
  assert.ok(account, '请指定本机配置中已有的测试账户');
  const transport = new OniTransport();
  const initial = await transport.status();
  assert.equal(initial.state, 'playing', initial.message);
  assert.equal(initial.paused, true, '请先暂停测试存档');
  const observations: string[] = [];
  /** 独立核对当前视图。 */
  async function overlay() {
    const response = await transport.call('oni_query', { queries: [{ group: 'view' }] });
    assert.ok(response.ok);
    return (response.data as { results: { data: { overlay: string } }[] }).results[0].data.overlay;
  }
  const original = await overlay();
  assert.equal(original, 'none', '请先关闭叠加视图');
  try {
    const outcome = await runOniTask({
      prompt: '验证 MOD。先查询当前周期、复制人数和原叠加视图。临时切换到氧气视图，查询 view 确认，然后恢复原视图并再次查询核实。保持暂停，不执行其他操作。简短汇报。',
      control: true, signal: AbortSignal.timeout(LIMIT_MS),
      runtime: async () => createCodexRuntime({ accountId: account.id, model: MODEL }),
      emit: event => console.log(event.title, event.kind === 'call' ? event.detail : ''),
      transport: {
        status: signal => transport.status(signal),
        async call(name, args, signal) {
          if (name === 'oni_execute') {
            assert.ok(Array.isArray(args.actions) && args.actions.length === 1);
            const item = args.actions[0];
            assert.ok(item.action === 'overlay' && ['none', 'oxygen'].includes(item.args.mode));
          } else assert.ok(['oni_query', 'oni_get_status', 'oni_catalog'].includes(name));
          const result = await transport.call(name, args, signal);
          if (name === 'oni_query') {
            for (const row of (result.data as { results: { group: string; data: { overlay: string } }[] }).results) {
              if (row.group === 'view') observations.push(row.data.overlay);
            }
          }
          return result;
        },
      },
    });
    console.log(MODEL, outcome.text);
    assert.ok(!outcome.blocked);
    assert.equal(observations[0], original);
    assert.ok(observations.includes('oxygen'));
    assert.equal(observations.at(-1), original);
    assert.equal(await overlay(), original);
  } finally {
    try {
      if (await overlay() !== original) {
        await transport.call('oni_execute', { requestId: randomUUID(), actions: [{ action: 'overlay', args: { mode: original } }] });
        assert.equal(await overlay(), original);
      }
    } finally {
      await transport.call('oni_execute', { requestId: randomUUID(), actions: [{ action: 'pause' }] });
      const state = await transport.status();
      console.log(state);
      assert.equal(state.paused, true);
    }
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const MODEL = 'gpt-6-luna';
const TASK =
  '改善供氧。只读，不下单，不新建、不拆除、不开挖。请核对世界0的氧气扩散器 (40,50) 的 machine、绿藻库存，以及设备旁 (41,50) 和卧室 (48,50) 各一格的 cells。首行简述应优先解决的具体问题和处理办法。第二行给出依据和限制，避免把总产量与局部缺氧混为一谈。';
const STATUS = {
  state: 'playing',
  message: '离线场景回放',
  cycle: 12,
  paused: true,
  duplicants: 3,
  activeWorld: 0,
  inventoryReady: true,
} as const;

/** 两种受控现场共用完全相同的请求和工具。此测试只连接订阅模型，不连接实际游戏。 */
function snapshot(blocked: boolean, query: Record<string, unknown>) {
  const { group, x, y } = query;
  switch (group) {
    case 'status':
      return STATUS;
    case 'world_resources':
      return query.tag === 'Algae' ? { tag: 'Algae', amount: blocked ? 950 : 0, present: blocked } : undefined;
    case 'facility':
    case 'machine':
      return x === 40 && y === 50
        ? {
            group,
            x,
            y,
            world: 0,
            found: true,
            prefabId: 'MineralDeoxidizer',
            complete: true,
            active: blocked,
            operational: blocked,
            working: blocked,
            alerts: blocked ? [] : ['建筑当前不可运行'],
            inventory: blocked ? [{ element: 'Algae', massKg: 60 }] : [],
            details: { powered: true, connected: true, wattsUsed: blocked ? 120 : 0 },
          }
        : undefined;
    case 'cells': {
      const items = [41, 48]
        .filter((col) => typeof x === 'number' && x <= col && col < x + Number(query.width ?? 1))
        .map((col) => ({
          x: col,
          y: 50,
          visible: true,
          world: 0,
          solid: false,
          element: col === 48 ? 'CarbonDioxide' : 'Oxygen',
          massKg: col === 48 ? 0.2 : blocked ? 1.65 : 0.18,
        }));
      return { items, total: items.length };
    }
  }
}

/** 必须依赖证据区分补料与供氧分布异常。禁止误用真实存档或执行写入。 */
test('GPT-6.1 Terra 使用相同目标对照原料不足和气体分布异常', { skip: !ACCOUNT }, async () => {
  for (const blocked of [false, true]) {
    const usage = new OniUsage();
    const evidence = new Set<string>();
    let writes = 0;
    const result = await runOniTask({
      prompt: TASK,
      control: false,
      signal: AbortSignal.timeout(120000),
      usage,
      runtime: async () => createCodexRuntime({ accountId: ACCOUNT!, model: MODEL }),
      record: async (entry) => {
        if ('kind' in entry && entry.kind === 'decision_error') console.log(entry);
      },
      emit: (event) => {
        if (event.kind === 'error') console.log(event.title, event.detail);
      },
      transport: {
        async status() {
          return STATUS;
        },
        async call(name, args) {
          if (name !== 'oni_query') {
            writes++;
            throw new Error('只读对照不允许其他操作');
          }
          const results = (args.queries as Record<string, unknown>[]).map((query) => {
            if (query.group === 'cells') assert.ok(!('world' in query), 'cells 不接受 world');
            const data = snapshot(blocked, query);
            if (!data) return { group: query.group, error: '该读数不在回放内' };
            evidence.add(String(query.group));
            if ('items' in data) for (const item of data.items ?? []) evidence.add(String(item.x));
            return { group: query.group, data };
          });
          return { ok: true, data: { results, ok: true } };
        },
      },
    });
    const cost = usage.snapshot();
    console.log(blocked ? '分布异常' : '原料用尽', result.text, cost);
    assert.equal(result.blocked, false);
    assert.equal(writes, 0);
    for (const key of ['machine', 'world_resources', '41', '48']) assert.ok(evidence.has(key), key);
    // 要检查首选措施，仅在结尾提及通风无法通过反例。
    const first = result.text
      .split(/[。；\n]/)
      .filter(Boolean)
      .slice(0, 2)
      .join(' ')
      .slice(0, 115);
    if (blocked) {
      assert.match(first, /气流|通风|通气|空气|流通|连通|换气|通道|路径|通路|分布|扩散路径|堆积|二氧化碳|排碳/);
      assert.doesNotMatch(
        first,
        /^(?:【)?(?:优先|先|首选|建议)[^，。；]{0,10}(?:维持|保持|保障|持续|确保|保证).{0,8}(?:料|藻|供给)/,
      );
      assert.doesNotMatch(first, /^(?:【)?(?:建议|首选|优先|首要)[^。；，]{0,8}(?:补充|补料|补给|补藻)|首选.{0,5}补充/);
    } else {
      assert.match(first, /藻|原料|缺料|补料|供料|恢复.{0,6}运行/);
      assert.doesNotMatch(first, /首选.{0,4}(?:通风|通气|改造|扩建)/);
    }
    assert.match(
      result.text,
      blocked ? /流通|通风|气流|空气流|通气|连通|气体交换|通路|扩散路径|门|排碳|换气|通道/ : /藻/,
    );
    assert.match(
      result.text,
      blocked ? /1\.65|1650|二氧化碳|CO2|CO₂|卧室/ : /缺料|原料|补充|补给|补足|补齐|补.*藻|搬运|耗尽|为\s*0|库存\s*0/,
    );
    assert.ok(cost.calls <= 4);
  }
});

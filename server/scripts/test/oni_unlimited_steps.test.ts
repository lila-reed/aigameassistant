import assert from 'node:assert/strict';
import { test } from 'node:test';
import oniConfig from '../../config/agents/game_helper/lila_oni_mcp.json' with { type: 'json' };
import { stepLimit, type AgentDefinition } from '../../lilanode/server/scripts/agent_tools/common/runtime.js';
import { decideDuty, type DecisionPort } from '../ai_game_helper/lila_oni_mcp/decision.js';
import { runColonyShift, SHIFT_VIEW } from '../ai_game_helper/lila_oni_mcp/colony_shift.js';

const definition = (maxSteps?: number): AgentDefinition => ({
  id: 'offline',
  name: 'offline',
  instructions: '',
  ...(maxSteps !== undefined && { maxSteps }),
});

test('缺氧助手常规与开局配置使用零表示不限制生成步骤', () => {
  assert.equal(oniConfig.maxSteps, 0);
  assert.equal(stepLimit(definition(oniConfig.maxSteps)), 0);
  assert.equal(stepLimit(definition(0)), 0);
});

test('未显式设置的普通运行时和一次性结构化调用仍按各自步数运行', () => {
  assert.equal(stepLimit(definition()), 10);
  assert.equal(stepLimit(definition(1)), 1);
});

test('值守补查在超过四次模型决策后仍能继续并收敛', async () => {
  let decisions = 0;
  let supplementalQueries = 0;
  const port: DecisionPort = {
    async call(method) {
      assert.equal(method, 'oni_query');
      supplementalQueries++;
      return { ok: true, results: [{ group: 'status', data: { paused: true } }] };
    },
    async decide() {
      decisions++;
      return JSON.stringify(decisions <= 5
        ? { text: '补充核对', queries: [{ group: 'crew', pass: decisions }] }
        : { text: '核对完成' });
    },
    record() {},
  };
  const result = await decideDuty(port, { phase: 'inspect', incidents: [] }, '检查现场', '');
  assert.equal(result.text, '核对完成');
  assert.equal(decisions, 6);
  assert.ok(supplementalQueries >= 5);
});

test('长线工作区补查超过三次决策后仍能结束，重复查询会停止空转', async () => {
  const view = SHIFT_VIEW.parse({ x: 10, y: 20 });
  let decisions = 0;
  const port: DecisionPort = {
    async call(method, args) {
      assert.equal(method, 'oni_query');
      const queries = args.queries as Record<string, unknown>[];
      return { results: queries.map(query => ({
        group: query.group,
        data: query.group === 'status'
          ? { paused: true, inventoryReady: true, sandboxEnabled: false, activeWorld: 0 }
          : {},
      })) };
    },
    async decide(_rules, text) {
      decisions++;
      const evidence = JSON.parse(text);
      assert.equal(evidence.roundsLeft, undefined);
      return JSON.stringify(decisions <= 4
        ? { text: '继续核对', queries: [{ group: 'crew', pass: decisions }] }
        : { text: '核对完成', stop: 'complete' });
    },
    record() {},
  };
  const result = await runColonyShift(port, view, '检查现场', [], true);
  assert.equal(result.blocked, false);
  assert.equal(decisions, 5);

  let repeatedDecisions = 0;
  port.decide = async () => JSON.stringify(++repeatedDecisions === 1
    ? { text: '补查 crew', queries: [{ group: 'crew' }] }
    : { text: '再次查询 crew', queries: [{ group: 'crew' }] });
  const repeated = await runColonyShift(port, view, '检查现场', [], true);
  assert.equal(repeated.blocked, true);
  assert.equal(repeatedDecisions, 2);

  let unresolvedDecisions = 0;
  port.decide = async () => {
    unresolvedDecisions++;
    return JSON.stringify({ text: '缺少现场信息', stop: 'missing' });
  };
  const unresolved = await runColonyShift(port, view, '检查现场', [], true);
  assert.equal(unresolved.blocked, true);
  // The first unresolved answer gets one prompt to query or stop; an empty repeat then exits.
  assert.equal(unresolvedDecisions, 2);
});

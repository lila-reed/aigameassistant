import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';

test('Codex 累计 usage 不与单步 usage 双重相加', () => {
  let now = 100;
  const usage = new OniUsage(() => now);
  usage.observe('step-finish', {
    step: 1,
    usage: { input_tokens: 10, output_tokens: 2 },
    totalUsage: { input_tokens: 10, cached_input_tokens: 3, output_tokens: 2 },
  });
  usage.observe('step-finish', {
    step: 2,
    usage: { input_tokens: 12, output_tokens: 4 },
    totalUsage: { input_tokens: 22, cached_input_tokens: 5, output_tokens: 6 },
  });
  now = 145;
  assert.deepEqual(usage.snapshot(), { input: 22, cached: 5, output: 6, calls: 2, searchCalls: 0, elapsedMs: 45 });
});

test('Mastra 单步 usage 累加并忽略重复步骤事件', () => {
  const usage = new OniUsage(() => 20);
  const event = { stepRunId: 'step-a', usage: { inputTokens: 8, cachedInputTokens: 2, outputTokens: 3 } };
  usage.observe('step-finish', event);
  usage.observe('step-finish', event);
  usage.observe('step-finish', { stepRunId: 'step-b', usage: { inputTokens: 5, outputTokens: 4 } });
  assert.deepEqual(usage.snapshot(), { input: 13, cached: 2, output: 7, calls: 2, searchCalls: 0, elapsedMs: 0 });
});

test('未提供的 usage 维度保持缺失且非完成事件不计入调用', () => {
  const usage = new OniUsage(() => 10);
  usage.observe('step-start', { step: 1, usage: { input_tokens: 4 } });
  usage.observe('step-finish', { step: 1, usage: { input_tokens: 4 } });
  assert.deepEqual(usage.snapshot(), { input: 4, calls: 1, searchCalls: 0, elapsedMs: 0 });
});

test('无 usage 的已完成步骤计入 calls，但不伪造零 token', () => {
  const usage = new OniUsage(() => 7);
  usage.observe('step-finish', { step: 1 });
  assert.deepEqual(usage.snapshot(), { calls: 1, searchCalls: 0, elapsedMs: 0 });
});

test('同一目标的独立决策会话从各自累计量核算，重复事件只统计一次', () => {
  const usage = new OniUsage(() => 0);
  usage.observe('step-finish', {
    step: 1,
    totalUsage: { input_tokens: 7000, cached_input_tokens: 2000, output_tokens: 70 },
  });
  usage.nextSession();
  usage.observe('step-finish', {
    step: 1,
    totalUsage: { input_tokens: 6000, cached_input_tokens: 2500, output_tokens: 65 },
  });
  usage.observe('step-finish', {
    step: 1,
    totalUsage: { input_tokens: 6000, cached_input_tokens: 2500, output_tokens: 65 },
  });
  assert.deepEqual(usage.snapshot(), { input: 13000, cached: 4500, output: 135, calls: 2, searchCalls: 0, elapsedMs: 0 });
});

test('搜索用量独立累计且不占用模型输入额度', () => {
  const usage = new OniUsage(() => 0);
  usage.observe('step-finish', { step: 1, totalUsage: { input_tokens: 12, output_tokens: 2 } });
  usage.addSearch({ input_tokens: 90, output_tokens: 5 });
  usage.addSearch({ inputTokens: 30, cachedInputTokens: 10 });
  usage.recordSearch();
  usage.recordSearch();
  assert.deepEqual(usage.snapshot(), {
    input: 12,
    output: 2,
    calls: 1,
    searchCalls: 2,
    searchUsage: { input: 120, cached: 10, output: 5 },
    elapsedMs: 0,
  });
});

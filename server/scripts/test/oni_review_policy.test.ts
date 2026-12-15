import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARD, type Card, type Scope } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { matchReasons, reviewStatus } from '../ai_game_helper/lila_oni_mcp/review_policy.js';

const scope: Scope & { modVersion?: string; dlc?: string } = {
  owner: 1,
  saveId: 'save-a',
  session: 'session-a',
  levels: {},
  sandbox: false,
  build: 'U60-766861',
  modVersion: '1.0.0',
  dlc: 'Spaced Out',
};

function card(overrides: Partial<Card> = {}): Card {
  return CARD.parse({
    id: '11111111-1111-4111-8111-111111111111',
    layer: 'practice',
    title: '储水计算',
    text: '按水量计算完整周期。',
    tags: ['储水', '周期'],
    environment: [],
    difficulty: 'all',
    source: 'test',
    summaryModel: 'gpt-6.1-terra',
    version: 1,
    updated: '2026-12-13T00:00:00.000Z',
    ...overrides,
  });
}

test('无反馈和迁移补值不被判旧；使用频次只提升优先级', () => {
  const value = card({
    metrics: {
      saves: { count: 1, digests: [] },
      difficulty: { byDimension: {} },
      environments: { values: [], evidenceCount: 0, provenance: 'legacy' },
      builds: { values: ['U59-old'], evidenceCount: 0, provenance: 'legacy' },
      recentValidAt: null,
    },
  });
  assert.deepEqual(reviewStatus(value, scope).state, 'unverified');
  assert.equal(reviewStatus(value, scope, 8).priority, 8);
});

test('明确的实测构建变化触发复核，不因版本变化自动禁用', () => {
  const value = card({
    metrics: {
      saves: { count: 2, digests: [] },
      difficulty: { byDimension: {} },
      environments: { values: ['normal'], evidenceCount: 1, provenance: 'observed' },
      builds: { values: ['U59-old'], evidenceCount: 1, provenance: 'observed' },
      recentValidAt: null,
    },
    stats: { success: 2, failure: 0, uncertain: 0 },
  });
  const result = reviewStatus(value, scope, 2);
  assert.equal(result.state, 'review');
  assert.ok(result.priority > 0);
  assert.ok(result.reasons.some((reason) => reason.includes('构建')));
});

test('成功与反例并存时标为存疑', () => {
  const result = reviewStatus(card({ stats: { success: 2, failure: 1, uncertain: 0 } }), scope);
  assert.equal(result.state, 'disputed');
  assert.ok(result.reasons.length > 0);
});

test('检索理由只概述命中字段，不回显完整查询', () => {
  const query = '按水量计算';
  const reasons = matchReasons(card(), query);
  assert.ok(reasons.includes('正文匹配'));
  assert.ok(reasons.every((reason) => !reason.includes(query)));
  assert.deepEqual(matchReasons(card(), ''), []);
});

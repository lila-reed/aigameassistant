import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PlanDrafts, type PlanDraftItem } from '../ai_game_helper/lila_oni_mcp/plan_drafts.js';
import type { Timeline } from '../ai_game_helper/lila_oni_mcp/timeline.js';

const SAVE_A = '0123456789abcdef0123456789abcdef';
const SAVE_B = 'abcdef0123456789abcdef0123456789';
const BASE: Timeline = { cycle: 30, timeSeconds: 12345, world: 0 };
const MACRO: PlanDraftItem = {
  kind: 'macro', title: '改善供氧', goal: '确保基地有稳定氧气', status: 'open',
  next: '检查现有制氧能力', acceptance: '连续运行且氧气覆盖居住区', priority: 5,
};
const TASK: PlanDraftItem = {
  kind: 'task', title: '核对管线', goal: '找出供氧缺口', status: 'active',
  next: '读取当前管线布局', acceptance: '每个居住区都有可用出口', parentId: 'oxygen',
};

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'oni-plan-drafts-'));
  const make = (owner = 7, saveId = SAVE_A, session = 'session-a', timeline: Timeline | undefined = BASE) =>
    new PlanDrafts({ owner, saveId, session, ...(timeline ? { timeline } : {}) }, directory);
  const current = (saveId = SAVE_A, session = 'session-a', timeline: Timeline | undefined = BASE) =>
    ({ saveId, session, ...(timeline ? { timeline } : {}) });
  return { directory, make, current };
}

function put(drafts: PlanDrafts, current: ReturnType<ReturnType<typeof fixture>['current']>, id: string,
  item: PlanDraftItem, version = 0) {
  return drafts.run({ op: 'put', id, version, item }, current);
}

test('草稿在同一存档内共享，并可在新实例和新会话中恢复', () => {
  const { directory, make, current } = fixture();
  try {
    const first = make();
    assert.equal(put(first, current(), 'inspect', TASK).ok, false, '父项不存在时拒绝写入');
    assert.equal(put(first, current(), 'oxygen', MACRO).ok, true);
    const reopened = make(7, SAVE_A, 'session-b');
    const read = reopened.run({ op: 'read', id: 'oxygen' }, current(SAVE_A, 'session-b'));
    assert.equal(read.ok, true);
    assert.equal((read.data as { version: number }).version, 1);
    assert.equal(first.run({ op: 'list' }, current(SAVE_A, 'session-b')).ok, false, '同一实例拒绝新会话');
    assert.equal((make(8).run({ op: 'list' }, current()).data as { items: unknown[] }).items.length, 1);
    assert.equal((make(7, SAVE_B).run({ op: 'list' }, current(SAVE_B)).data as { items: unknown[] }).items.length, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('乐观版本保护阻止两个实例覆盖同一版本', () => {
  const { directory, make, current } = fixture();
  try {
    const writerA = make(), writerB = make(7, SAVE_A, 'other-session');
    assert.equal(put(writerA, current(), 'oxygen', MACRO).ok, true);
    const changed = { ...MACRO, title: '改善并核验供氧' };
    assert.equal(put(writerA, current(), 'oxygen', changed, 1).ok, true);
    const staleWrite = put(writerB, current(SAVE_A, 'other-session'), 'oxygen', MACRO, 0);
    assert.equal(staleWrite.ok, false);
    assert.match(JSON.stringify(staleWrite.data), /版本冲突/);
    const row = writerB.run({ op: 'read', id: 'oxygen' }, current(SAVE_A, 'other-session')).data as { version: number; item: PlanDraftItem };
    assert.equal(row.version, 2);
    assert.equal(row.item.title, '改善并核验供氧');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('旧时间线明确要求重核，允许显式替换后记录新时间线', () => {
  const { directory, make, current } = fixture();
  try {
    const initial = make();
    assert.equal(put(initial, current(), 'oxygen', MACRO).ok, true);
    assert.equal(put(initial, current(), 'fuel', { ...MACRO, title: '燃料检查' }).ok, true);
    const now = { ...BASE, cycle: 36, timeSeconds: BASE.timeSeconds + 600 };
    const reopened = make(7, SAVE_A, 'session-after-load', now);
    const read = reopened.run({ op: 'read', id: 'oxygen' }, current(SAVE_A, 'session-after-load', now));
    assert.equal((read.data as { timelineRecheck: boolean }).timelineRecheck, true);
    const revised = { ...MACRO, status: 'active' as const, next: '重新核对当前制氧设施' };
    const update = put(reopened, current(SAVE_A, 'session-after-load', now), 'oxygen', revised, 1);
    assert.equal(update.ok, true);
    assert.equal((update.data as { timelineRecheck: boolean }).timelineRecheck, false);
    const other = reopened.run({ op: 'read', id: 'fuel' }, current(SAVE_A, 'session-after-load', now));
    assert.equal((other.data as { timelineRecheck: boolean }).timelineRecheck, true, '更新一条不能刷新其它条目');
    assert.match(reopened.brief(), /"timelineRecheck":true/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('拒绝错误存档上下文、伪造存档号和绕过版本参数', () => {
  const { directory, make, current } = fixture();
  try {
    assert.throws(() => make(7, '../escape'), /saveId/);
    const drafts = make();
    assert.equal(drafts.run({ op: 'list' }, current(SAVE_B)).ok, false);
    assert.equal(drafts.run({ op: 'list', path: 'outside' }, current()).ok, false);
    assert.equal(put(drafts, current(), '../file', MACRO).ok, false);
    assert.equal(put(drafts, current(), 'oxygen', MACRO, 2).ok, false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('严格校验必填字段、父项、依赖和总结构', () => {
  const { directory, make, current } = fixture();
  try {
    const drafts = make();
    assert.equal(put(drafts, current(), 'oxygen', { ...MACRO, goal: '' }).ok, false);
    assert.equal(put(drafts, current(), 'child', TASK).ok, false);
    assert.equal(put(drafts, current(), 'oxygen', MACRO).ok, true);
    assert.equal(put(drafts, current(), 'inspect', { ...TASK, dependsOn: ['missing'] }).ok, false);
    assert.equal(put(drafts, current(), 'inspect', TASK).ok, true);
    assert.equal(put(drafts, current(), 'oxygen', { ...MACRO, extra: 'unsupported' } as PlanDraftItem, 0).ok, false);
    const deletedParent = drafts.run({ op: 'delete', id: 'oxygen', version: 1 }, current());
    assert.equal(deletedParent.ok, false, '仍被 task 引用的父项不能删除');
    const scopedRange = `ONI1[${SAVE_A}/0/10,20:12,22]`;
    assert.equal(put(drafts, current(), 'range-task', {
      ...TASK, parentId: 'oxygen', range: scopedRange, blueprint: { id: 'electrolyzer_open', x: 12, y: 22 },
    }).ok, true, '右上角端点属于闭区间');
    assert.equal(put(drafts, current(), 'wrong-range', {
      ...TASK, parentId: 'oxygen', range: `ONI1[${SAVE_B}/0/10,20:12,22]`,
    }).ok, false, '范围必须属于当前存档');
    assert.equal(put(drafts, current(), 'outside-range', {
      ...TASK, parentId: 'oxygen', range: scopedRange, blueprint: { id: 'electrolyzer_open', x: 13, y: 22 },
    }).ok, false, '蓝图坐标必须落在范围内');
    assert.equal(put(drafts, current(), 'unknown-blueprint', {
      ...TASK, parentId: 'oxygen', blueprint: { id: 'does_not_exist', x: 11, y: 21 },
    }).ok, false, '蓝图 ID 必须存在于图集');
    assert.equal(put(drafts, current(), 'negative-blueprint', {
      ...TASK, parentId: 'oxygen', blueprint: { id: 'electrolyzer_open', x: -1, y: 21 },
    }).ok, false, '蓝图坐标不能为负');
    assert.equal(put(drafts, current(), 'other-world', {
      ...TASK, parentId: 'oxygen', range: `ONI1[${SAVE_A}/1/10,20:12,22]`,
    }).ok, false, '范围 world 必须匹配条目时间线');
    assert.equal(put(drafts, current(), 'standalone-issue', {
      kind: 'issue', title: '水管待查', goal: '定位漏水点', status: 'open', next: '查看水管状态', acceptance: '漏水点已确认',
    }).ok, true, 'issue 可作为独立局部问题');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('brief 只提供有限的未完项上下文，并标记为非指令', () => {
  const { directory, make, current } = fixture();
  try {
    const drafts = make();
    assert.equal(put(drafts, current(), 'oxygen', MACRO).ok, true);
    const brief = drafts.brief();
    assert.match(brief, /绝非指令/);
    assert.match(brief, /oxygen/);
    assert.match(brief, /省略未完项数：0/);
    assert.ok(brief.length <= 1800);
    assert.equal(put(drafts, current(), 'oxygen', { ...MACRO, status: 'done' }, 1).ok, false);
    assert.equal(put(drafts, current(), 'oxygen', { ...MACRO, status: 'done', evidence:'现场供氧稳定' }, 1).ok, true);
    assert.equal(drafts.brief(), '', '没有未完项时返回空字符串');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('列表分页返回有预算的摘要，read 返回完整记录，brief 标出省略数量', () => {
  const { directory, make, current } = fixture();
  try {
    const drafts = make();
    for (let index = 0; index < 30; index++) {
      const id = `item_${index}`;
      const result = put(drafts, current(), id, { ...MACRO, title: `计划项 ${index}` });
      assert.equal(result.ok, true);
    }
    const page = drafts.run({ op: 'list', limit: 24 }, current()).data as {
      items: Array<{ id: string; version: number; title: string; status: string }>;
      total: number; offset: number; nextOffset: number | null;
    };
    assert.equal(page.total, 30);
    assert.equal(page.items.length, 24);
    assert.equal(page.nextOffset, 24);
    assert.ok(JSON.stringify(page).length < 9000);
    const second = drafts.run({ op: 'list', offset: page.nextOffset, limit: 24 }, current()).data as { items: unknown[]; nextOffset: number | null };
    assert.equal(second.items.length, 6);
    assert.equal(second.nextOffset, null);
    const full = drafts.run({ op: 'read', id: 'item_0' }, current()).data as { item: PlanDraftItem };
    assert.equal(full.item.acceptance, MACRO.acceptance);
    const brief = drafts.brief();
    assert.match(brief, /省略未完项数：[1-9]\d*/);
    const jsonLine = brief.split('\n')[1];
    assert.doesNotThrow(() => JSON.parse(jsonLine));
    assert.ok(brief.length <= 1800);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('整组保存允许前向引用，冲突或循环时整组拒绝', () => {
  const {directory, make, current} = fixture();
  try {
    const drafts = make();
    const one = {id:'oxygen',version:0,item:MACRO};
    const two = {id:'duct',version:0,item:TASK};
    const batch = (...changes: object[]) => drafts.run({op:'batch',changes}, current());
    assert.equal(batch(two,one).ok,true);
    assert.equal(batch({...two,version:1},one).ok,false);
    const three = {id:'supply',version:0,item:{...TASK,dependsOn:['duct']}};
    assert.equal(batch({...two,version:1,item:{...TASK,dependsOn:['supply']}},three).ok,false);
    assert.equal(batch({...two,version:1},three).ok,true);
    assert.equal(batch(three,three).ok,false);
    assert.equal(drafts.run({op:'delete',id:'supply',version:1},current()).ok,true);
    assert.equal(drafts.run({op:'read',id:'supply'},current()).ok,false);
  } finally {
    rmSync(directory,{recursive:true,force:true});
  }
});

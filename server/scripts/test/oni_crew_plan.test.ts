import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewPlan } from '../ai_game_helper/lila_oni_mcp/crew_plan.js';

function crew(name = 'Ada') {
  return { id: 7, name, attributes: { Digging: 10, Construction: 3 }, skills: [{ id: 'Digging', aptitude: 2 }],
    workPriorities: { Dig: 4, Build: 2 }, schedule: { name: 'Default', blocks: Array(24).fill('Worktime') } };
}
function reply(items = [crew()]) { return { results: [{ group: 'crew', data: { items } }] }; }

test('把紧凑复制人证据交给一次决策并合并提交、回读操作', async () => {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  let queried = 0;
  const summary = await crewPlan('给 Ada 改名并错开作息、调整工作优先级', async (instructions, evidence) => {
    assert.match(instructions, /用户任务/);
    assert.deepEqual(evidence, [crew()]);
    return { actions: [
      { action: 'rename', args: { id: 7, name: 'Ada-1' } },
      { action: 'schedule', args: { id: 7, offset: 4 } },
      { action: 'work_priority', args: { id: 7, categories: ['Dig', 'Build'], priority: 5 } },
    ] };
  }, async (method, args) => {
    calls.push({ method, args });
    if (method === 'oni_query') return ++queried === 1 ? reply() : reply([{ ...crew('Ada-1'), workPriorities: { Dig:5, Build:5 } }]);
    return { ok: true };
  });
  assert.equal(calls.filter(item => item.method === 'oni_query').length, 2);
  assert.deepEqual((calls.find(item => item.method === 'oni_execute')!.args.actions as unknown[]).length, 3);
  assert.match(summary, /已提交并回读 3 项操作/);
  assert.match(summary, /Ada-1/);
});

test('拒绝越权动作和证据中不存在的复制人，不提交', async () => {
  let executed = false;
  const result = await crewPlan('某项无关操作', async () => ({ actions: [{ action: 'pause', args: {} }] }), async method => {
    if (method === 'oni_execute') executed = true;
    return reply();
  });
  assert.match(result, /不允许/);
  assert.equal(executed, false);
});

test('优先级类别必须来自该复制人的查询证据', async () => {
  let executed = false;
  const result = await crewPlan('改优先级', async () => ({ actions: [{ action: 'work_priority', args: { id: 7, categories: ['Dig', 'NotAGroup'], priority: 4 } }] }), async method => {
    if (method === 'oni_execute') executed = true;
    return reply();
  });
  assert.match(result, /类别不在/);
  assert.equal(executed, false);
});

test('空动作不写入游戏，超额动作被拒绝', async () => {
  let writes = 0;
  const empty = await crewPlan('查看即可', async () => ({ actions: [] }), async method => { if (method === 'oni_execute') writes++; return reply(); });
  assert.match(empty, /没有需要调整/);
  const tooMany = await crewPlan('设置', async () => ({ actions: Array(17).fill({ action: 'rename', args: { id: 7, name: 'X' } }) }), async method => { if (method === 'oni_execute') writes++; return reply(); });
  assert.match(tooMany, /不超过 16/);
  assert.equal(writes, 0);
});

test('执行失败时报告阻碍且不伪称回读成功', async () => {
  const result = await crewPlan('改名', async () => ({ actions: [{ action: 'rename', args: { id: 7, name: 'Ada-2' } }] }), async method => {
    if (method === 'oni_execute') throw new Error('拒绝');
    return reply();
  });
  assert.match(result, /执行受阻：拒绝/);
});

test('复制人仍在旧日程时报告回读不一致', async () => {
  const person = crew();
  person.schedule.blocks[0] = 'Sleep';
  const result = await crewPlan('调整作息',async () => ({actions:[{action:'schedule',args:{id:7,offset:8}}]}),async () => reply([person]));
  assert.match(result,/回读状态与预期不一致/);
});

test('仅改名不允许调整工作优先级', async () => {
  const result = await crewPlan('改名',async () => ({actions:[{action:'work_priority',args:{id:7,categories:['Build'],priority:5}}]}),async method => {
    assert.equal(method,'oni_query');
    return reply();
  });
  assert.match(result,/未请求/);
});

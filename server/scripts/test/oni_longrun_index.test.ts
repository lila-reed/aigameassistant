import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildLongrunIndex, LONGRUN_START_TASK } from './oni_longrun_index.js';

const TASK_ONE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TASK_TWO = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

async function writeTask(root: string, name: string, text: string, modified: number) {
  const path = join(root, '.bin', 'longrun', name);
  await writeFile(path, text, 'utf8');
  const time = new Date(modified);
  await utimes(path, time, time);
}

function monitorRow(kind: string, timeSeconds: number, breath: number, health: number, stress: number) {
  return {
    kind, at: new Date(1700000000000 + timeSeconds * 1000).toISOString(), gameTimeSeconds: timeSeconds,
    ok: true, paused: kind === 'start' || kind === 'end', restoredSpeed: kind === 'end',
    reason: kind === 'end' ? '游戏内时间上限达到。' : undefined,
    queries: [
      { query: { group: 'status' }, data: { timeSeconds, paused: kind === 'start' || kind === 'end', duplicants: 1 } },
      { query: { group: 'duplicants' }, data: { count: 1, items: [{ name: '测试复制人', health, breath, stress }] } },
      { query: { group: 'food' }, data: { count: 2, kcalByWorld: { 0: 1800 } } },
    ],
  };
}

test('indexes only tasks from sentinel onward, applies segment labels, and never copies dialogue', async () => {
  const root = await mkdtemp(join(tmpdir(), 'oni-longrun-index-'));
  try {
    await mkdir(join(root, '.bin', 'longrun'), { recursive: true });
    await mkdir(join(root, '.bin', 'oni_helper'), { recursive: true });
    await writeTask(root, 'before.out', 'TASK 99999999-9999-4999-8999-999999999999 model\nPRIVATE_BEFORE', 1000);
    await writeTask(root, 'draft.out', `${LONGRUN_START_TASK} model\nPRIVATE_DRAFT`, 2000);
    await writeTask(root, 'stage-one.out', `TASK ${TASK_ONE} model { cycle: 1, timeSeconds: 20, world: 0 }\nPRIVATE_TASK_ONE`, 3000);
    await writeTask(root, 'stage-two.out', `TASK ${TASK_TWO} model { cycle: 2, timeSeconds: 40, world: 0 }\n{ input: 4, cached: 1, output: 2, calls: 1, elapsedMs: 80 }\nPRIVATE_TASK_TWO`, 4000);
    await writeFile(join(root, '.bin', 'oni_helper', `${TASK_ONE}.jsonl`), [
      JSON.stringify({ taskId: TASK_ONE, kind: 'assistant', choice: 'PRIVATE_ASSISTANT', usage: { input: 10, cached: 3, output: 4, calls: 1, elapsedMs: 90 } }),
      JSON.stringify({ taskId: TASK_ONE, kind: 'librarian', text: 'PRIVATE_LIBRARIAN', usage: { input: 7, cached: 2, output: 1, calls: 1, elapsedMs: 30 } }),
      JSON.stringify({ taskId: TASK_ONE, kind: 'measurement', simulationSeconds: 0, end: { timeline: { timeSeconds: 999 } } }),
    ].join('\n'), 'utf8');
    await writeFile(join(root, '.bin', 'longrun', 'a01.jsonl'), [
      monitorRow('sample', 100, 90, 100, 10), monitorRow('sample', 110, 70, 98, 20), monitorRow('end', 120, 80, 95, 30),
    ].map((row) => JSON.stringify(row)).join('\n'), 'utf8');
    await writeFile(join(root, '.bin', 'longrun', 'a02.jsonl'), [
      monitorRow('start', 200, 90, 100, 10), monitorRow('sample', 210, 70, 98, 20), monitorRow('end', 220, 80, 95, 30),
    ].map((row) => JSON.stringify(row)).join('\n'), 'utf8');

    const result = await buildLongrunIndex({
      rootDir: root, outputPath: '.bin/longrun/index.md',
      segments: [
        { label: '阶段一', fromTaskId: LONGRUN_START_TASK },
        { label: '阶段二', fromTaskId: TASK_TWO },
      ],
    });
    assert.deepEqual(result.tasks.map((task) => task.id), [LONGRUN_START_TASK, TASK_ONE, TASK_TWO]);
    assert.deepEqual(result.tasks.map((task) => task.stage), ['阶段一', '阶段一', '阶段二']);
    assert.equal(result.billing.length, 2);
    assert.equal(result.billing[0].input, 10);
    assert.equal(result.billing[1].cached, 1);
    assert.equal(result.librarianBilling.length, 1);
    assert.equal(result.librarianBilling[0].input, 7);
    assert.equal(result.tasks[1].simulationSeconds, 0);
    assert.equal(result.tasks[2].simulationSeconds, undefined);
    assert.equal(result.windows[0].startSeconds, 100);
    assert.equal(result.windows[0].durationSeconds, 20);
    assert.equal(result.windows[0].minHealth, 95);
    assert.equal(result.windows[0].minBreath, 70);
    assert.equal(result.windows[0].maxStress, 30);
    assert.equal(result.windows[0].endedCleanly, true);
    assert.equal(result.windows[1].startSeconds, 200);
    assert.equal(result.windows[1].durationSeconds, 20);
    assert.match(result.markdown, /kind=librarian/);
    assert.match(result.markdown, /simulationSeconds/);
    assert.match(result.markdown, /0\.0/);
    const report = await readFile(join(root, '.bin', 'longrun', 'index.md'), 'utf8');
    for (const secret of ['PRIVATE_BEFORE', 'PRIVATE_DRAFT', 'PRIVATE_TASK_ONE', 'PRIVATE_TASK_TWO', 'PRIVATE_ASSISTANT', 'PRIVATE_LIBRARIAN'])
      assert.equal(report.includes(secret), false);
    assert.match(report, /管理员模型用量/);
    assert.ok(report.includes('| 阶段一 | 审核 | 1 | 1 | 7 | 2 | 1 | 30 | 0.0 |'));
    assert.ok(report.includes('| 阶段二 | 助手 | 1 | 1 | 4 | 1 | 2 | 80 | 未知 |'));
    assert.doesNotMatch(report, /阶段二 \| 审核/);
    assert.match(report, /推进窗口累计游戏秒为 40\.0/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('keeps missing billing unknown and refuses output under doc', async () => {
  const root = await mkdtemp(join(tmpdir(), 'oni-longrun-index-'));
  try {
    await mkdir(join(root, '.bin', 'longrun'), { recursive: true });
    await mkdir(join(root, '.bin', 'oni_helper'), { recursive: true });
    await writeTask(root, 'draft.out', `${LONGRUN_START_TASK} model`, 2000);
    await writeTask(root, 'missing.out', `TASK ${TASK_ONE} model`, 3000);
    await writeFile(join(root, '.bin', 'oni_helper', `${TASK_ONE}.jsonl`), JSON.stringify({
      taskId: TASK_ONE, kind: 'assistant', usage: { input: 12, calls: 1 },
    }), 'utf8');
    const result = await buildLongrunIndex({ rootDir: root, outputPath: '.bin/longrun/report.md' });
    assert.match(result.markdown, /未知/);
    await assert.rejects(buildLongrunIndex({ rootDir: root, outputPath: 'doc/report.md' }), /不能位于 doc/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

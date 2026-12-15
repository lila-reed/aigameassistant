import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { chooseStartingCrew } from '../ai_game_helper/lila_oni_mcp/starting_crew.js';
import { OniJournal } from '../ai_game_helper/lila_oni_mcp/journal.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

const MODEL = 'gpt-6.1-terra';
const GOAL = '普通生存类地，三人从零建设电解制氧，研发固体运输，再完成油井与无精炼器供油。全程保健康。';
const MAX_REROLLS = 12;
const CLI = 'mcp/oxygennotincluded/client.mjs';

/** 本机测试宿主只转发当前候选版本上的选择，不主动创建新档。 */
function draft(args: object = {}) {
  return JSON.parse(execFileSync(process.execPath, [CLI, 'oni_starting_crew', JSON.stringify(args)], {
    encoding: 'utf8', timeout: 10_000,
  }));
}

/** 显式指定世界坐标和订阅后才会实际重抽或启程。 */
async function main() {
  const accountId = process.env.ONI_TEST_ACCOUNT;
  const coordinate = process.argv[2];
  if (!accountId || !coordinate) throw Error('缺少 ONI_TEST_ACCOUNT 或当前选人界面的世界坐标');
  const runtime = createCodexRuntime({ accountId, model: MODEL });
  const id = randomUUID();
  const journal = new OniJournal(id, new OniTransport());
  console.log(id, MODEL);
  let previous: string | undefined;
  for (let remaining = MAX_REROLLS; remaining >= 0; remaining--) {
    const { ready, revision, screen } = draft();
    if (!ready || screen.coordinate !== coordinate || screen.difficulty !== 'survival') throw Error('选人界面或世界不匹配');
    await journal.write({ kind: 'candidates', model: MODEL, screen, remaining });
    const result = await chooseStartingCrew(runtime, screen, GOAL, remaining, previous);
    await journal.write({ kind: 'assistant', ...result });
    if (journal.failed) throw Error('日志写入失败');
    const { reason, ...decision } = result.choice;
    console.log(decision, reason, result.usage);
    if (!draft({ revision, ...decision }).queued) throw Error('选择未受理');
    if (decision.op === 'accept') return;
    previous = reason;
    await delay(1400);
    const next = draft();
    if (!next.ready || next.revision === revision) throw Error('等待新候选，须人工核对');
  }
}

void main();

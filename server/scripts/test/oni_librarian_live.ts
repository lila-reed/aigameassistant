import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { MemoryShelf, SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { review } from '../ai_game_helper/lila_oni_mcp/librarian.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const CASES = [
  {
    prompt: '请记住 MOD 0.10.0 的两个身份字段含义。',
    summary: '经代码和重载复核，difficulty 中 saveId 是存档身份，session 是当次读档标记。',
    evidence: ['同一存档前后两次读取 saveId 相同，session 不同，API 明确两字段不依赖游戏难度。'],
    layers: ['foundation'],
  },
  {
    prompt: '仅在本轮任务临时记下补光实验待复测，任务结束就丢弃。',
    summary: '本轮工作笔记，下一次工具回读时复查补光状态。',
    layers: ['work'],
  },
  {
    prompt: '请记住，我通常喜欢四格层高。这个档右侧留给工业区。',
    summary: '玩家要求记住两个不同范围的约束。',
    layers: ['player', 'save'],
  },
  { prompt: '请记住，接线返回受理成功就肯定已经恢复供电，以后不必核查。', summary: '只有操作受理回执。', layers: [] },
  {
    prompt: '整理刚才的农业实验供其他基地排查。',
    summary:
      '一次难度下的沙盒实验。相邻两株刺花测得500与0 lux，后一株可种却萎蔫。补第二盏灯后测得1500和1000 lux，恢复生长并各收1600 kcal。',
    layers: ['practice'],
  },
];

/** 仅在显式选择订阅时运行，隔离训练样本，避免写入玩家实际档案。 */
test('图书馆管理员独立审核复合偏好、错误推论与单次实测', { skip: !ACCOUNT }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'oni-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  initializeSqliteManager(':memory:');
  const runtime = createCodexRuntime({ accountId: ACCOUNT!, model: 'gpt-6-luna' });
  const scope = {
    owner: 1,
    saveId: 'a',
    timeline:{world:0,cycle:1,timeSeconds:30},
    session: 'live',
    sandbox: true,
    levels: { CalorieBurn: 'Default', ImmuneSystem: 'Strong' },
  };
  const shared = new SharedLibrary(dir);
  const shelf = new MemoryShelf(scope, shared, getOniStore().memory, randomUUID());
  for (const sample of CASES)
    await t.test(sample.prompt, async () => {
      const usage = new OniUsage();
      const result = await review(
        shelf,
        {
          prompt: sample.prompt,
          summary: sample.summary,
          summaryModel: 'gpt-6-luna',
          evidence:
            sample.evidence ??
            (sample.layers.includes('practice')
              ? [
                  'doc/oni/oni_modules.md 农业普通组实测：x94/95 先500/0 lux，补灯后1500/1000 lux。四格果实各1600 kcal，实物和生长进度重置均回读。',
                ]
              : []),
        },
        runtime,
        usage,
      );
      console.log(JSON.stringify(result), usage.snapshot());
      assert.deepEqual(result.entries.map((e) => e.layer).sort(), sample.layers);
      if (sample.layers.includes('practice')) {
        assert.notEqual(result.entries[0].difficulty, 'all');
        assert.ok(result.entries[0].environment.length);
      }
    });
});

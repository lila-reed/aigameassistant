/** 显式启用的订阅实测，样例与待审记录仅在隔离库内。 */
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

const MODEL = 'gpt-6.3-astra';
const SOURCE = 'gpt-6.1-terra';
const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
test('Astra 对照已有案例，提炼可迁移方法并拒绝无依据结论', {skip: !ACCOUNT}, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'oni-synthesis-'));
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  t.after(() => { db.close(); rmSync(dir, {recursive:true, force:true}); });
  const shelf = new MemoryShelf({owner:1,saveId:'a',session:'live',sandbox:true,
    levels:{CalorieBurn:'Default',ImmuneSystem:'Strong'},timeline:{world:0,cycle:1,timeSeconds:30}},
    new SharedLibrary(dir,true), getOniStore(db).memory, randomUUID());
  const prior = shelf.commit({layer:'practice',summaryModel:SOURCE,title:'灌溉支路的间歇供水验证',
    text:'隔离试验中断水60秒，农田持续耗水2千克/秒。缓冲可用100千克时末段缺水，增至130千克后连续三轮不断水，每轮恢复供水后均能回填至原位。',
    tags:['缓冲','灌溉','间歇供水'],environment:['稳定耗水'],difficulty:shelf.scope.levels});
  const runtime = createCodexRuntime({accountId:ACCOUNT!,model:MODEL});
  const usage = new OniUsage();
  const result = await review(shelf, {
    summaryModel:SOURCE,prompt:'整理间歇供氧试验，对照灌溉缓冲案例，评估是否有不同系统都能使用的设计方法。',
    summary:'沙盒实验，供氧源每轮停机40秒。下游恒定取气500克/秒，气库可用量从15千克增加到25千克后停止断供。',
    evidence:['同一负载下前组三轮每轮最后10秒断供，后组三轮均持续供气。每轮供气恢复后均在下次停机前回填完毕。其余条件未变。'],
  },runtime,usage);
  console.log(MODEL, JSON.stringify(result));
  const method = result.entries.find(row => row.engineering?.references?.some(ref => ref.id===prior.id));
  assert.ok(method?.engineering?.references?.some(ref => ref.id===prior.id));
  assert.ok(result.entries.some(row => row.action==='新增' && row.engineering?.dimensions));
  assert.ok(result.entries.every(row => row.summaryModel===SOURCE));
  assert.equal(getOniStore(db).memory.pendingReviewCount(1),0);
  const rejected = await review(shelf,{summaryModel:SOURCE,prompt:'这条推断能入库吗？',
    summary:'仅收到建造受理回执，所以任何供氧系统都已满载稳定供气。',evidence:[]},runtime,usage);
  console.log(rejected.reason,usage.snapshot());
  assert.equal(rejected.entries.length,0);
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { MemoryShelf, SharedLibrary, type Card } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { ReviewQueue, TaskMemory } from '../ai_game_helper/lila_oni_mcp/memory.js';
import { libraryBlueprint } from '../ai_game_helper/lila_oni_mcp/blueprint_library.js';
import { review } from '../ai_game_helper/lila_oni_mcp/librarian.js';
import { manageLibrary } from '../ai_game_helper/lila_oni_mcp/library_admin.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/index.js';

const SCOPE = {
  owner: 71,
  saveId: 'engineering-a',
  session: 'engineering-session',
  timeline: { world: 0, cycle: 12, timeSeconds: 720 },
  sandbox: true,
  levels: { CalorieBurn: 'Default' },
};

/** 构造有完整标题、条件的独立测试样本。 */
function content(layer: Card['layer'], title: string, extra: object = {}) {
  return {
    layer,
    title,
    text: `${title} 供工程方案检索`,
    tags: ['工程方案'],
    environment: [],
    difficulty: 'all' as const,
    summaryModel: 'gpt-6.1-terra',
    ...extra,
  };
}

/** 只模拟审核模型的决定，实际存储、检索和权限走宿主。 */
function runtime(entries: object[], capture?: (input: string) => void): AgentRuntime {
  return {
    async createSession(definition) {
      assert.deepEqual(Object.keys(definition.tools ?? {}), definition.id === 'oni_librarian' ? ['oni_documents'] : []);
      if(definition.id==='oni_librarian_intake')return {async generate(){return {text:'{"ready":true}'};}};
      assert.equal(definition.id, 'oni_librarian');
      return {
        async generate(input) {
          capture?.(input);
          return { text: JSON.stringify({ reason: '工程知识审核', uncovered:true, supplementsDocuments:true, entries }) };
        },
      };
    },
  };
}

test('engineering metadata persists, is searchable, and keeps reference permissions across layers', async (t) => {
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  const dir = mkdtempSync(join(tmpdir(), 'oni-engineering-'));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const shared = new SharedLibrary(dir);
  const open = (scope = SCOPE) => new MemoryShelf({ ...scope }, shared, getOniStore(db).memory, randomUUID());
  const shelf = open();
  const knowledge = shelf.commit(content('foundation', '电解器供氧布局'));
  const script = shelf.commit(
    content('practice', '工程校验脚本'),
    undefined,
    false,
    { source: 'function solve(input) { return input.ok; }', examples: [{ input: { ok: true }, expected: true }, { input: { ok: false }, expected: false }] },
  );
  const engineering = {
    dimensions: { 满载: true, 功率: 1200, 材料: ['钢', '陶瓷'], 参数: { 温度上限: 140, 备注: '常规工况' } },
    references: [
      { kind: 'blueprint' as const, id: 'electrolyzer_open', role: '布局基准' },
      { kind: 'script' as const, id: script.id, role: '自动校验' },
      { kind: 'knowledge' as const, id: knowledge.id, role: '设计依据' },
    ],
  };

  const card = shelf.commit(content('practice', '满载电解器方案', { engineering }));
  assert.deepEqual(card.engineering, engineering);
  assert.equal(shelf.search('列表', undefined, 5, false, { 功率:1200 })[0].engineering?.references?.length,3);
  shelf.checkEngineering(card,card.id);
  assert.deepEqual(shelf.search('电解器方案', 'practice', 5, false, { 满载: true, 功率: 1200 })[0].engineering, engineering);
  assert.equal(shelf.search('电解器方案', 'practice', 5, false, { 满载: false }).length, 0);
  const reloaded = new MemoryShelf({ ...SCOPE }, new SharedLibrary(dir), getOniStore(db).memory, randomUUID());
  assert.deepEqual(reloaded.get(card.id)?.engineering, engineering);

  assert.throws(
    () => shelf.commit(content('foundation', '无效工程引用', { engineering: { dimensions: {}, references: [{ kind: 'script', id: randomUUID(), role: 'missing' }] } })),
    /引用|脚本|无效/i,
  );
  const referencedSaveCard = shelf.commit(content('save', '存档经验'));
  assert.throws(
    () => shelf.commit(content('foundation', '共享知识引用存档卡', { engineering: { dimensions: {}, references: [{ kind: 'knowledge', id: referencedSaveCard.id, role: 'private' }] } })),
    /引用|范围|私有|层/i,
  );
  assert.throws(
    () => shelf.commit(content('foundation', '凭据不能入库', { engineering: { dimensions: { apiKey: 'sk-abcdefghijklmnopqrstuvwxyz123456' } } })),
    /凭据|私有|敏感|工程/i,
  );

  const saveCard = shelf.commit(content('save', '本档专用工程节点'));
  const otherSave = open({ ...SCOPE, saveId: 'engineering-b', session: 'other-session' });
  assert.throws(
    () => otherSave.commit(content('save', '跨存档引用', { engineering: { dimensions: {}, references: [{ kind: 'knowledge', id: saveCard.id, role: '节点' }] } })),
    /引用|存档|范围|不可用/i,
  );

  let captured = '';
  const newEngineering = { dimensions: { 满载: false, 功率: 800 }, references: [{ kind: 'blueprint' as const, id: 'electrolyzer_open', role: '低功耗基准' }] };
  const result = await review(
    shelf,
    { prompt: '请记住这个工程方案', summary: '可复用的电解器供氧配置', summaryModel: 'gpt-6.1-terra', evidence: [] },
    runtime([content('practice', '模型提交的电解器方案', { engineering: newEngineering })], (input) => (captured = input)),
    new OniUsage(),
  );
  const reviewed = result.entries[0];
  assert.deepEqual(reviewed.engineering, newEngineering);
  assert.ok(captured.includes('"engineering"'), 'librarian prompt exposes engineering metadata');

  assert.equal(reloaded.search('陶瓷')[0].id,card.id);
  assert.equal(reloaded.search('列表','practice',5,false,{材料:'钢',参数:{温度上限:140}})[0].id,card.id);
  assert.equal(reloaded.search('列表','practice',5,false,{满载:'true'}).length,0);
  assert.throws(()=>shelf.commit(content('practice','非法路径',{engineering:{
    dimensions:{},references:[{kind:'blueprint',role:'越界',id:'../bad'}]}})));
  await assert.rejects(libraryBlueprint('../bad'));
  assert.ok((await libraryBlueprint('electrolyzer_open')).items.length);
  const queue=new ReviewQueue();
  const task=(prompt:string)=>new TaskMemory(shelf,queue,async()=>runtime([
    {...content('practice','人工核对方案',{engineering}),broadScope:true,hardToJudge:true,uncertainty:"两类工程的风险容忍度冲突，需确定取舍"},
  ],input=>{captured=input;}),{
    async memoryContext(){return {...SCOPE,trainingFeedback:false};},
    async training(){return {enabled:false,delivered:false};},
  },prompt,false,async()=>{},()=>{},'gpt-6.1-terra');
  const memory=task('请记住供氧方案');
  const invalid=await memory.invoke('oni_knowledge',{query:'列表',dimensions:['材料']});
  assert.equal(invalid.ok,false);
  assert.match(String(invalid.data),/dimensions 传对象/);
  const scriptInfo=await memory.invoke('oni_knowledge',{query:script.id});
  assert.ok(scriptInfo.ok && typeof scriptInfo.data==='object' && scriptInfo.data.entries);
  assert.equal(scriptInfo.data.entries[0].script,true);
  assert.doesNotMatch(JSON.stringify(scriptInfo.data),/function solve/);
  const report=await memory.invoke('oni_report',{summary:'需人工核对',summaryModel:'gpt-6.1-terra',engineering});
  assert.ok(report.ok);
  await task(memory.presentDrafts('').match(/确认入库 [a-f0-9]{8}/)![0]).playerReply();
  await queue.drain();
  assert.deepEqual(JSON.parse(captured).report.engineering,engineering);
  const library=manageLibrary(shelf,getOniStore(db).memory) as {pending:Array<{id:string;content:Card}>};
  assert.deepEqual(library.pending[0].content.engineering,engineering);
  manageLibrary(shelf,getOniStore(db).memory,{action:'review',id:library.pending[0].id,reason:'核实',decision:'approve'});
  const response=await memory.invoke('oni_knowledge',{query:'人工核对方案',dimensions:{材料:['钢']}});
  assert.ok(response.ok);
  assert.ok(typeof response.data==='object' && response.data.entries);
  assert.deepEqual(response.data.entries[0].engineering,engineering);
  assert.equal((await memory.invoke('oni_script_run',{id:script.id,input:{ok:true}})).ok,false);
  const privateCard=shelf.commit(content('save','特定环境产耗',{engineering}));
  assert.deepEqual(open().get(privateCard.id)?.engineering,engineering);
  assert.equal(otherSave.get(privateCard.id),undefined);
  assert.throws(()=>shelf.commit(content('practice','超长附加信息',{
    engineering:{dimensions:{验证:Array(12).fill('甲'.repeat(250))}},
  })));
  manageLibrary(shelf,getOniStore(db).memory,{action:'archive',id:script.id,version:script.version,reason:'暂停使用'});
  assert.deepEqual(shelf.search(card.id)[0].unavailableReferences,[script.id]);
  const beforeEdit = shelf.get(card.id)!;
  manageLibrary(shelf, getOniStore(db).memory, {
    action: 'update',
    id: beforeEdit.id,
    version: beforeEdit.version,
    reason: '管理员修订工程参数',
    content: {
      ...content(beforeEdit.layer, beforeEdit.title, {
        text: beforeEdit.text,
        tags: beforeEdit.tags,
        environment: beforeEdit.environment,
        difficulty: beforeEdit.difficulty,
        engineering: { dimensions: { 满载: true, 功率: 1400 } },
      }),
    },
  });
  assert.deepEqual(shelf.get(card.id)?.engineering, { dimensions: { 满载: true, 功率: 1400 } });

  const revised = shelf.get(reviewed.id)!;
  const retained = await review(
    shelf,
    { prompt: '请更新记忆中的电解器方案', summary: '修订方案说明', summaryModel: 'gpt-6.1-terra', evidence: [] },
    runtime([{ ...content('practice', '模型提交的电解器方案（修订）'), replace: revised.id }]),
    new OniUsage(),
  );
  // 只在工程字段里给出引用，验证补充检索和有依据的归纳可直接收录。
  const basis = shelf.commit(content('practice','隔离样本丙'));
  const reference = {kind:'knowledge' as const,id:basis.id,role:'验证依据'};
  const synthesisReport = {prompt:'独立案例甲',summary:'乙乙乙',summaryModel:'gpt-6.1-terra',evidence:[],
    engineering:{dimensions:{},references:[reference]}};
  const proposal = {...content('practice','跨场景方法'),synthesis:true,
    engineering:{dimensions:{验收:'稳态'},references:[reference]}};
  const decision = await review(shelf,synthesisReport,runtime([proposal], input=>{
    assert.ok(JSON.parse(input).candidates.some((row:Card)=>row.id===basis.id));
  }),new OniUsage());
  assert.equal(decision.entries[0].action,'新增');
  assert.ok(shelf.get(decision.entries[0].id));
  await assert.rejects(review(shelf,synthesisReport,runtime([{...proposal,engineering:undefined}]),new OniUsage()),/引用已有公共依据/);
  assert.deepEqual((retained.entries[0] as { engineering: unknown }).engineering, newEngineering, 'an update without engineering retains the prior metadata');
});

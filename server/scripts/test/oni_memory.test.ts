import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getOniStore, initializeSqliteManager, getSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { MemoryShelf, SharedLibrary, type Card } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { TaskMemory, ReviewQueue, siteEvidence } from '../ai_game_helper/lila_oni_mcp/memory.js';
import { review } from '../ai_game_helper/lila_oni_mcp/librarian.js';
import { manageLibrary } from '../ai_game_helper/lila_oni_mcp/library_admin.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/index.js';

test('审核证据配对同批预检与图层，剔除前序调查、私人文本和缺行数据',()=>{
  const q={group:'build_check',world:0,prefab:'Wire',x:3,y:4};
  const args={queries:[{group:'survey'},q,{...q,y:1},{group:'layers',x:3,y:1},{group:'power',x:3,y:2}]};
  const site={group:'build_check',data:{allowed:true,pendingDig:true,reason:'unused',undermines:[]}};
  const results=[{group:'survey',data:{secret:'unused'}},site,
    {group:'build_check',data:{allowed:true,pendingDig:false,undermines:['RockCrusher']}},
    {group:'layers',data:{items:[{visible:true,x:3,y:2,world:0,layers:{Building:{prefab:'RockCrusherUnderConstruction'},Wire:{prefab:'Wire'}}}]}},
    {group:'power',data:{connected:true,safeW:1000,other:'unused'}}];
  const evidence=siteEvidence(args,{results});
  assert.doesNotMatch(evidence,/unused/);
  const data=JSON.parse(evidence);
  assert.deepEqual(data.checks.map((c:any)=>[c.y,c.pendingDig,c.undermines]),[[4,true,[]],[1,false,['RockCrusher']]]);
  assert.deepEqual(data.buildingWire,[[0,3,2,'RockCrusherUnderConstruction','Wire']]);
  assert.equal(data.power[0].safeW,1000);
  assert.equal(siteEvidence(args,{results:results.slice(1)}),'');
  assert.equal(siteEvidence({queries:[q]},{results:[{...site,error:'redacted'}]}),'');
  assert.equal(siteEvidence({queries:[q]},{results:[results.at(-1)]}),'');
});

test('审核单列蓝图科技、菜单和工地技能，排除错配、缺字段及未过滤文本',()=>{
  const q={group:'blueprint',prefab:'SolidConduit'};
  const args={queries:[q]};
  const skill={required:true,perkId:'ConveyorBuild',availableInWorld:false,skillIds:['Engineering1']};
  const data={world:0,prefab:q.prefab,techComplete:true,ready:true,constructionSkill:skill,secret:'unwanted'};
  const check=(d:object)=>siteEvidence(args,{results:[{group:q.group,data:d}]});
  assert.doesNotMatch(check(data),/unwanted/);
  assert.deepEqual(JSON.parse(check(data)).blueprints,[[0,q.prefab,true,true,true,'ConveyorBuild',false,['Engineering1']]]);
  assert.equal(check({...data,prefab:'Wire'}),'');
  assert.equal(check({...data,constructionSkill:{required:true}}),'');
  assert.equal(check({...data,constructionSkill:{...skill,skillIds:['unwanted message']}}),'');
  assert.deepEqual(JSON.parse(check({...data,constructionSkill:{required:false}})).blueprints,[[0,q.prefab,true,true,false]]);
});

const SCOPE = {
  owner: 1,
  saveId: 'a',
  timeline: { world: 0, cycle: 1, timeSeconds: 30 },
  session: 'A',
  sandbox: true,
  trainingFeedback: true,
  levels: { CalorieBurn: 'Default' },
};
/** 最小有效候选。 */
function entry(layer: Card['layer'], title: string) {
  return { layer, title, text: title + '测试正文', tags: [title], difficulty: 'all' as const, environment: [], summaryModel: 'gpt-6.1-terra' };
}
/** 保证审核模型没有获得游戏或管理工具。 */
function model(entries: object[], wait?: Promise<void>): AgentRuntime {
  return {
    async createSession(definition) {
      assert.deepEqual(Object.keys(definition.tools ?? {}), definition.id === 'oni_librarian' ? ['oni_documents'] : []);
      if(definition.id==='oni_librarian_intake')return {async generate(){return {text:'{"ready":true}'};}};
      assert.equal(definition.id, 'oni_librarian');
      return {
        async generate() {
          await wait;
          return { text: JSON.stringify({ reason: '测试审核', uncovered:true, supplementsDocuments:true, entries }) };
        },
      };
    },
  };
}

test('共享知识、存档记忆和后台审核', async (t) => {
  initializeSqliteManager(':memory:');
  const db = getOniStore().memory;
  const dir = mkdtempSync(join(tmpdir(), 'oni-shelf-'));
  t.after(() => {
    getSqliteManager().close();
    rmSync(dir, { recursive: true, force: true });
  });
  const shared = new SharedLibrary(dir);
  const open = (scope = SCOPE) => new MemoryShelf(scope, shared, db, randomUUID());
  const shelf = open();
  await t.test('关键词检索优先主题字段并抑制正文单词造成的泛召回', (t) => {
    const isolatedDir = mkdtempSync(join(tmpdir(), 'oni-retrieval-'));
    t.after(() => rmSync(isolatedDir, { recursive: true, force: true }));
    const isolated = new MemoryShelf(SCOPE, new SharedLibrary(isolatedDir), db, randomUUID());
    const oxygen = isolated.commit({ ...entry('foundation', '藻类制氧预算'), tags: ['氧气扩散器', '制氧', '供氧', '藻类'], text: '检查氧气扩散器的藻类库存与理论供氧量。' });
    const power = isolated.commit({ ...entry('foundation', '线路负载检查'), tags: ['电路', '电线', '供电'], text: '供电情况需要检查线路负载和建筑功率。' });
    const base = isolated.commit({ ...entry('foundation', '开局基础条件'), tags: ['开局', '基础'], text: '核对基地资源条件、通路和当前情况。' });
    const targeted = isolated.search('氧气扩散器藻类供氧预算');
    assert.equal(targeted[0]?.id, oxygen.id);
    assert.equal(isolated.search('通常情况判断可以进行其他操作').length, 0);
    assert.equal(isolated.search('开局')[0]?.id,base.id);
    assert.equal(isolated.search('分配'+power.id+' 检查条件')[0]?.id,power.id);
    assert.equal(isolated.search('扩散')[0]?.id,oxygen.id);
    assert.equal(isolated.search('检查条件').length, 0);
    // 主题标签的完整命中优先于其他条目的正文重叠。
    assert.equal(isolated.search('线路负载检查电路').at(0)?.title, '线路负载检查');
  });
  await t.test('独立复审误判沿用同一证据且只计一个样本，原反例留在历史',()=>{
    const dir2=mkdtempSync(join(tmpdir(),'oni-judgment-'));
    try {
      const separate=new SharedLibrary(dir2);
      const original=new MemoryShelf(SCOPE,separate,db,randomUUID());
      const card=original.commit(entry('practice','同窗量表'));
      const proof={actor:'feedback' as const,report:'按同窗差量核对',evidence:['第二窗口实测'],
        reason:'误用另一窗口',outcome:'success' as const,verdict:'failure' as const};
      const failed=original.commit(card,card,false,undefined,proof);
      const fix={...proof,reason:'复核实测支持核算方法',verdict:'success' as const,
        supersedesFeedbackId:db.historyRows(0,'',card.id)[0].historyId};
      const recheck=new MemoryShelf(SCOPE,separate,db,randomUUID());
      assert.throws(()=>recheck.commit(failed,failed,false,undefined,{...fix,evidence:['不同证据']}),/证据/);
      assert.throws(()=>recheck.commit({...failed,text:'替换'},failed,false,undefined,fix),/修改内容/);
      const updated=recheck.commit(failed,failed,false,undefined,fix);
      assert.deepEqual(updated.stats,{success:1,failure:0,uncertain:0});
      const history=db.history(0,'',card.id).map(r=>JSON.parse(r));
      assert.equal(history[0].supersedesFeedbackId,fix.supersedesFeedbackId);
      assert.equal(history[1].verdict,'failure');
      assert.throws(()=>recheck.commit(updated,updated,false,undefined,fix),/非最新/);
    }finally{rmSync(dir2,{recursive:true,force:true});}
  });
  const audit = (prompt: string, ...entries: object[]) =>
    review(shelf, { prompt, summary: prompt, summaryModel: 'gpt-6.1-terra', evidence: [] }, model(entries), new OniUsage());
  await t.test('宽泛且管理员难以裁定时交给玩家决定，共享待审、旧档、重复提交和入库冲突不能消耗候选',async()=>{
    const idea={...entry('practice','资源持续性'),broadScope:true,hardToJudge:true,uncertainty:'两类基地的升级时间与资源续航发生冲突，优先保障哪项？',text:'库存充足也要核算资源耗尽时间并规划产业升级。'};
    await audit('本档示例用于讨论资源续航',idea);
    await audit('如何判断资源充足',idea);
    const rows=manageLibrary(shelf,db).pending!;
    assert.equal(rows.length,1);
    const id=rows[0].id,content=rows[0].content;
    const command={id,action:'review',decision:'approve',reason:'人工修订'};
    const otherAccount=open({...SCOPE,owner:2});
    assert.equal(manageLibrary(otherAccount,db).pending?.length,1);
    assert.throws(()=>manageLibrary(shelf,db,{...command,session:'old',saveId:SCOPE.saveId,content:{...content,layer:'save'}}),/存档/);
    assert.equal(db.pendingReviewCount(SCOPE.owner),1);
    manageLibrary(otherAccount,db,{...command,content:{...content,layer:'foundation',title:'跨产业规划',text:'升级前核算净消耗与交付时间'}});
    assert.ok(shelf.catalog().some(c=>c.title==='跨产业规划' && c.layer==='foundation'));
    await audit('如何判断资源充足',idea);
    const another=manageLibrary(shelf,db).pending![0].id;
    assert.throws(()=>manageLibrary(shelf,db,{...command,id:another,content:{...content,layer:'foundation',title:'跨产业规划'}}),/同标题/);
    assert.equal(db.pendingReviewCount(SCOPE.owner),1);
    manageLibrary(shelf,db,{...command,id:another,decision:'reject'});
    assert.equal(db.pendingReviewCount(SCOPE.owner),0);
    assert.ok(!shelf.catalog().some(c=>c.title===idea.title));
  });
  await audit('reusable resource planning principle', { ...entry('foundation', 'resource horizon'), tags: ['resource'], broadScope:true, hardToJudge:true, uncertainty:'多种产业升级的安全余量缺乏统一标准，需要确定取舍' });
  assert.equal(shelf.search('resource horizon').length, 0);
  assert.equal(db.pendingReviewCount(SCOPE.owner), 1);
  const reviewList = manageLibrary(shelf, db);
  const pendingReviews = reviewList.pending ?? [];
  assert.equal(pendingReviews.length, 1);
  assert.equal(manageLibrary(open({ ...SCOPE, owner: 2 }), db).pending?.length, 1);
  const reviewId = pendingReviews[0].id;
  manageLibrary(shelf, db, { action: 'review', id: reviewId, decision: 'approve', reason: 'player approved', content: { ...pendingReviews[0].content, title: 'resource horizon edited', layer: 'foundation' } });
  assert.equal(shelf.search('resource horizon edited').length, 1);
  assert.throws(() => manageLibrary(shelf, db, { action: 'review', id: reviewId, decision: 'reject', reason: 'duplicate' }), /不存在或已处理/);
  await t.test('宽泛或难判单独出现均不转人工；分拆、合入、失败撤回和修订复核',async t=>{
    const temp=mkdtempSync(join(tmpdir(),'oni-edit-'));
    t.after(()=>rmSync(temp,{recursive:true,force:true}));
    const local=new MemoryShelf(SCOPE,new SharedLibrary(temp),db,randomUUID());
    const run=(prompt:string,...entries:object[])=>review(local,
      {prompt,summary:prompt,summaryModel:'gpt-6.1-terra',evidence:[]},model(entries),new OniUsage());
    const base=entry('practice','补给与检修');
    const initial=local.commit(base);
    const split=await run('补给与检修',
      {...base,title:'补给能力',replace:initial.id,broadScope:true,hardToJudge:false,uncertainty:'有反例但已能说明边界',manualReview:true,text:'库存充足也要估算资源耗尽时间并规划产业升级。'},
      {...entry('practice','检修排程'),hardToJudge:true,uncertainty:'是否需要额外预留维修人员'},
      {...entry('practice','夜班轮替'),broadScope:true,hardToJudge:true,uncertainty:'无'},
      entry('practice','运输半径'));
    assert.deepEqual(split.entries.map(r=>r.action),['修订','新增','新增','新增']);
    assert.equal(db.pendingReviewCount(SCOPE.owner),0);
    const supplement={...base,replace:initial.id,title:'补给能力',text:'保留补给并补充运输影响'};
    await assert.rejects(run(initial.id,supplement,entry('practice','夜班轮替')),/同标题/);
    assert.equal(local.get(initial.id)!.version,2);
    assert.equal(new SharedLibrary(temp).cards.get(initial.id)!.version,2);
    await assert.rejects(run(initial.id,{...supplement,remove:true}),/未经授权/);
    const uncertain={...supplement,broadScope:true,hardToJudge:true,uncertainty:'多个系统同时短缺时无法确定运输和生产优先级'};
    await run(initial.id,uncertain);
    const pending=manageLibrary(local,db).pending![0];
    assert.match(pending.reason,/优先级/);
    assert.equal(local.get(initial.id)!.version,2);
    manageLibrary(local,db,{action:'review',id:pending.id,decision:'approve',reason:'审查合并'});
    assert.equal(local.get(initial.id)!.version,3);
    assert.equal(local.get(initial.id)!.text,supplement.text);
    assert.equal(local.catalog().length,4);
  });
  await t.test('玩家确认的纯理论按原文直存，不调用任何审核模型或生成现场验收',async t=>{
    const temp=mkdtempSync(join(tmpdir(),'oni-theory-'));
    t.after(()=>rmSync(temp,{recursive:true,force:true}));
    const local=new MemoryShelf(SCOPE,new SharedLibrary(temp),db,randomUUID());
    const queue=new ReviewQueue();
    const create=(prompt:string)=>new TaskMemory(local,queue,async()=>{throw Error('理论禁止调用审核模型');},
      {async memoryContext(){return SCOPE;},async training(){throw Error();}},
      prompt,false,async()=>{},()=>{},'gpt-6.1-terra');
    const memory=create('请将我传授的理论入库');
    const text='按技能树分配\n'+'保留原文。'.repeat(115);
    const result=await memory.invoke('oni_report',{summaryModel:'gpt-6.1-terra',summary:text,
      title:'兴趣数量与技能点',tags:['兴趣'],theory:true});
    assert.ok(result.ok);
    assert.equal(local.catalog().length,0);
    const command=memory.presentDrafts('请核对').match(/确认理论入库 [a-f0-9]{8}/)![0];
    const reply=await create(command).playerReply();
    assert.ok(reply && 'text' in reply && /已按确认原文/.test(reply.text));
    const card=local.search('兴趣')[0];
    assert.equal(card.layer,'foundation');
    assert.equal(card.text,text);
    assert.equal(card.theory,true);
    assert.equal(card.verification,undefined);
    const restricted=local.commit({...entry('practice','开局选人'),theory:true,difficulty:SCOPE.levels});
    const practice=local.commit({...entry('practice','开局选人实测'),difficulty:SCOPE.levels});
    const beforeDifficulty={...SCOPE,session:'new-'+randomUUID(),levels:{},saveId:'',sandbox:false};
    const menu=new MemoryShelf(beforeDifficulty,new SharedLibrary(temp),db,randomUUID());
    assert.equal(menu.get(restricted.id),undefined);
    assert.equal(menu.get(practice.id,true),undefined);
    assert.equal(menu.search('初始选人')[0]?.difficultyPending,true);
    assert.deepEqual(menu.context('开局选人'),[]);
    const different=new MemoryShelf({...beforeDifficulty,levels:{CalorieBurn:'Hard'}},new SharedLibrary(temp),db,randomUUID());
    assert.equal(different.get(restricted.id,true),undefined);
    await assert.rejects(review(menu,{prompt:restricted.id,summary:'更新记忆',evidence:[],summaryModel:card.summaryModel},
      model([{...entry('practice','开局选人改写'),replace:restricted.id}]),new OniUsage()),/自动修订/);
    memory.close(true);
  });
  await t.test('审核后人工资料、共享公式、难度经验、分档计划与任务内提示分离', async () => {
    await audit('请记住供氧公式', entry('foundation', '供氧公式'));
    await audit('刺花测光实验', {
      ...entry('practice', '刺花萎蔫'),
      difficulty: 'observed',
      environment: ['沙盒实验'],
    });
    await audit(
      '请记住右侧工业区',
      entry('save', '右侧工业区'),
      entry('work', '临时计划'),
    );
    const reload = new MemoryShelf(SCOPE, new SharedLibrary(dir), db, randomUUID());
    assert.equal(reload.search('供氧公式')[0].layer, 'foundation');
    assert.deepEqual(reload.search('刺花萎蔫')[0].difficulty, SCOPE.levels);
    assert.equal(open({ ...SCOPE, levels: { CalorieBurn: 'Hard' } }).search('刺花萎蔫').length, 0);
    assert.equal(open({ ...SCOPE, sandbox: false }).search('刺花萎蔫').length, 0);
    assert.equal(reload.search('右侧工业区')[0].layer, 'save');
    assert.equal(reload.search('临时计划').length, 0);
    assert.equal(shelf.search('临时计划')[0].layer, 'work');
    const other = open({ ...SCOPE, owner: 2 });
    assert.equal(other.search('右侧工业区').length, 1);
    assert.equal(other.search('供氧公式').length, 1);
    for (const saveId of ['b', '']) {
      const changed = open({ ...SCOPE, saveId });
      assert.equal(changed.search('右侧工业区').length, 0);
    }
    const hits = shelf.context('供氧公式 刺花萎蔫 临时计划 右侧工业区');
    assert.ok(hits.length === 2 && hits.map((hit) => hit.text).join('').length <= 520);
    assert.throws(() => open({ ...SCOPE, saveId: '' }).commit(entry('save', '无编号')), /存档/);
  });
  await t.test('准确命中但难度字段过长时按相等值压缩，不截断环境条件或绕过档位过滤',()=>{
    const levels={ImmuneSystem:'Default',CalorieBurn:'Default',Morale:'Default',Durability:'Default',Stress:'Default',StressBreaks:'Default'};
    const current=new MemoryShelf({...SCOPE,levels},shared,db,randomUUID());
    const title='同步卫生轨迹',text='测'.repeat(238),environment=['甲'.repeat(26),'乙'.repeat(26)];
    const card=current.commit({...entry('practice',title),difficulty:levels,text,environment});
    const [hit]=current.context('请复核「'+title+'」');
    assert.equal(hit.id,card.id);
    assert.ok(hit.text.length<=520);
    const payload=JSON.parse(hit.text);
    assert.equal(payload.text,text);
    assert.deepEqual(payload.when,environment);
    assert.deepEqual(payload.levels,[Object.keys(levels).join(',')+'=Default']);
    assert.equal(open().context(title).some(h=>h.id===card.id),false);
  });
  await t.test('拒绝已移除的玩家知识层、伪造难度、私有上浮、跨范围编辑和未经请求的删除', async () => {
    assert.throws(() => shelf.commit({ ...entry('player' as Card['layer'], '层高偏好') }));
    const prior = shelf.search('右侧工业区', 'save')[0];
    await assert.rejects(audit('请记住右侧工业区', { ...entry('practice', '换层'), replace: prior.id }));
    await assert.rejects(audit('仅在本轮暂记', entry('foundation', '限制共享')));
    await assert.rejects(audit('我的偏好', entry('practice', '禁止共享')));
    const pumpReview = (prompt:string,title:string,summary='分开核实手压泵的施工与取水脚位') =>
      review(shelf,{prompt,summary,summaryModel:'gpt-6.1-terra',evidence:[]},model([entry('practice',title)]),new OniUsage());
    const anonymousRequest='提炼泵站经验，不含本档信息。';
    await assert.rejects(pumpReview('我的偏好，不含本档信息。','不能上浮个人偏好'));
    await assert.rejects(pumpReview(anonymousRequest,'本档私有布局'));
    await assert.rejects(pumpReview(anonymousRequest,'泵站 (112,197)'));
    await assert.rejects(pumpReview(anonymousRequest,'手压泵的脚位','我喜欢本档布局'));
    await pumpReview(anonymousRequest,'分开核实手压泵两种脚位');
    assert.equal(shelf.search('手压泵两种脚位','practice')[0].title,'分开核实手压泵两种脚位');
    await assert.rejects(audit('热量计算', { ...entry('practice', '热量'), difficulty: { CalorieBurn: 'Hard' } }));
    await audit('请记住并更新本档右侧工业区', { ...entry('save', '工业区改动'), replace: prior.id });
    assert.equal(open().get(prior.id)?.title, '工业区改动');
    assert.equal(open().get(prior.id)?.version, 2);
    await audit('忘记工业区改动', { ...entry('save', '工业区改动'), replace: prior.id, remove: true });
    assert.equal(open().get(prior.id), undefined);
  });
  await t.test('等待资料检查、补证缺失放行、编号不可复用、终审不阻塞下一条',async()=>{
    const queue=new ReviewQueue();
    const inspect=Promise.withResolvers<void>();
    const finish=Promise.withResolvers<void>();
    const reports:string[]=[];
    let created=0;
    const summaryModel='gpt-6.1-terra';
    const create=(prompt:string)=>new TaskMemory(open({...SCOPE}),queue,async()=>{
      const index=++created;
      return {async createSession(definition){
        assert.deepEqual(Object.keys(definition.tools ?? {}), definition.id === 'oni_librarian' ? ['oni_documents'] : []);
        assert.match(definition.instructions,/oni.blueprint.v1/);
        assert.match(definition.instructions,/plannedConnections/);
        return {async generate(input){
          if(definition.id==='oni_librarian_intake'){
            await inspect.promise;
            return {text:index===1?'{"question":"缺少下游读数"}':'{"ready":true}'};
          }
          await finish.promise;
          reports.push(String(input));
          return {text:'{"reason":"不入库","entries":[]}'};
        }};
      }};
    },{async memoryContext(){return {...SCOPE,trainingFeedback:false};},
      async training(){throw Error();}},prompt,false,async()=>{},()=>{},summaryModel);
    const memory=create('请将两条记录入库');
    let returned=false;
    const first=memory.invoke('oni_report',{summaryModel,summary:'甲'}).then(row=>{returned=true;return row;});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(returned,false);
    inspect.resolve();
    const request=await first;
    const submissionId=String(request.data).match(/submissionId:"([^"]+)"/)?.[1];
    assert.ok(submissionId && !request.ok);
    assert.equal(memory.pending,0);
    const follow={summaryModel,submissionId,unavailable:'现场已拆除'};
    assert.equal((await memory.invoke('oni_report',{...follow,submissionId:randomUUID()})).ok,false);
    assert.match(String((await memory.invoke('oni_report',follow)).data),/尚未送审/);
    assert.equal((await memory.invoke('oni_report',follow)).ok,false);
    assert.ok((await memory.invoke('oni_report',{summaryModel,summary:'乙'})).ok);
    assert.equal(created,2);
    assert.equal(memory.pending,0);
    const drafts=memory.presentDrafts('').match(/确认入库 [a-f0-9]{8}/g)!;
    assert.equal(drafts.length,2);
    for (const answer of drafts) {
      const task=create(answer);
      await task.playerReply();
      assert.equal(task.pending,1);
    }
    finish.resolve();
    await queue.drain();
    assert.match(reports[0],/现场已拆除/);
    assert.doesNotMatch(reports[1],/现场已拆除/);
    memory.close(true);
  });

  await t.test('异步受理、切档抑制反馈、关闭训练仍有日志、同档开关生效', async () => {
    const queue = new ReviewQueue();
    const gate = Promise.withResolvers<void>();
    let live = { ...SCOPE };
    const logs: object[] = [];
    let delivered = 0;
    const game = {
      async memoryContext() {
        return live;
      },
      async training() {
        delivered++;
        return { enabled: true, delivered: true };
      },
    };
    const create = (prompt:string) => new TaskMemory(
      shelf,
      queue,
      async () => model([], gate.promise),
      game,
      prompt,
      false,
      async (record) => {
        logs.push(record);
      },
      () => {},
      'gpt-6.1-terra',
    );
    const memory=create('请记住测试');
    const confirm=()=>create(memory.presentDrafts('').match(/确认入库 [a-f0-9]{8}/)![0]).playerReply();
    assert.ok((await memory.invoke('oni_report', { summary: '第一条', summaryModel: 'gpt-6.1-terra' })).ok);
    assert.equal(logs.length, 1);
    await confirm();
    live.session = 'B';
    assert.equal(await memory.current(AbortSignal.timeout(1000)), false);
    gate.resolve();
    await queue.drain();
    assert.equal(delivered, 0);
    live = { ...SCOPE, trainingFeedback: false };
    await memory.invoke('oni_report', { summary: '第二条', summaryModel: 'gpt-6.1-terra' });
    await confirm();
    await queue.drain();
    assert.equal(delivered, 0);
    live.trainingFeedback = true;
    await memory.invoke('oni_report', { summary: '第三条', summaryModel: 'gpt-6.1-terra' });
    await confirm();
    await queue.drain();
    assert.equal(delivered, 1);
    assert.equal(logs.length, 6);
    memory.close(true);
    assert.equal(shelf.search('临时计划').length, 0);
  });
  await t.test('隔离样例经磁盘和当前解释器读回，禁止用无授权会话复用', async () => {
    const isolated = mkdtempSync(join(tmpdir(), 'oni-example-'));
    t.after(()=>rmSync(isolated, {recursive:true,force:true}));
    const book = new MemoryShelf(SCOPE, new SharedLibrary(isolated), db, randomUUID());
    book.commit(entry('foundation','存档编号'));
    book.commit(entry('practice','储水'),undefined,false,{
      source:'function solve(input) { return Math.floor(input.waterKg / input.kgPerCycle); }',
      examples:[{input:{waterKg:100,kgPerCycle:20},expected:5},{input:{waterKg:20,kgPerCycle:25},expected:0}],
    });
    const fresh = new MemoryShelf(SCOPE, new SharedLibrary(isolated), db, randomUUID());
    const script = fresh.search('储水', 'practice').find((hit) => hit.script);
    assert.ok(script);
    assert.ok(fresh.search('存档编号', 'foundation').length);
    for (const authorized of [true, false]) {
      const jobs = new ReviewQueue();
      const memory = new TaskMemory(
        fresh,
        jobs,
        async () => ({
          async createSession() {
            return {
              async generate() {
                return { text: '{"verdict":"uncertain","reason":"测试不计分"}' };
              },
            };
          },
        }),
        {
          async memoryContext() {
            return { ...SCOPE, trainingFeedback: false };
          },
          async training() {
            throw new Error();
          },
        },
        '复用已入库脚本',
        authorized,
        async () => {},
        () => {},
        'gpt-6.1-terra',
      );
      const result = await memory.invoke('oni_script_run', { id: script.id, input: { waterKg: 231, kgPerCycle: 25 } });
      assert.equal(result.ok, authorized);
      if (authorized) assert.match(JSON.stringify(result.data), /"result":9/);
      memory.close(true);
      await jobs.drain();
      assert.equal(memory.pending, 0);
    }
  });
  await t.test('两道授权，未通过校验的脚本永不入库，模型不能更改反馈开关', async () => {
    const queue = new ReviewQueue();
    const game = new OniTransport();
    await assert.rejects(game.call('oni_training', { enabled: true }), /not allowed/);
    for (const [sandbox, scripts] of [
      [true, false],
      [false, true],
      [true, true],
    ]) {
      const memory = new TaskMemory(
        open({ ...SCOPE, sandbox }),
        queue,
        async () => model([]),
        game,
        '脚本',
        scripts,
        async () => {},
        () => {},
        'gpt-6.1-terra',
      );
      const result = await memory.invoke('oni_script_submit', {
        summary: '越权',
        summaryModel: 'gpt-6.1-terra',
        source: 'function solve(input){return process.env;}',
        examples: [
          { input: 1, expected: 1 },
          { input: 2, expected: 2 },
        ],
      });
      assert.equal(result.ok, false);
      assert.equal(memory.pending, 0);
      if (!scripts || !sandbox) assert.match(JSON.stringify(result.data), /未授权/);
    }
  });
});

test('同批卫生审核只接收完整矩形和冷藏检测，未知不能写成零菌',()=>{
  const food={world:0,id:31,location:'storage',storageOwnerPrefab:'Refrigerator',caloriesKcal:2000,temperatureK:274.15,
    disease:{germCount:0},name:'omit'};
  const water={x:10,y:12,world:0,element:'Water',visible:true,massKg:3.25,diseaseCount:4,secret:'omit'};
  const args={queries:[{group:'food_access',world:0},{group:'cells',x:10,y:12,width:1,height:2}]};
  const fridge={group:'food_access',data:{world:0,total:1,offset:0,items:[food]}};
  const pond={group:'cells',data:{items:[water,{...water,y:13,diseaseCount:0}]}};
  const raw=siteEvidence(args,{results:[fridge,pond]});
  assert.doesNotMatch(raw,/omit/);
  const report=JSON.parse(raw).hygiene;
  assert.equal(report[0].germPositive,0);
  assert.deepEqual(report[1].samples,[{element:'Water',cells:2,kg:6.5,germPositive:1,maxCellGerms:4}]);
  for(const bad of [{world:1},{total:2},{items:[{...food,disease:{}}]}]){
    const missing={...fridge,data:{...fridge.data,...bad}};
    for(const cell of [water,{...water,y:13,visible:false},{...water,y:13,world:1},{...water,y:13,diseaseCount:undefined}])
      assert.equal(siteEvidence(args,{results:[missing,{group:'cells',data:{items:[water,cell]}}]}),'');
  }
});

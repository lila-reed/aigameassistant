import assert from 'node:assert/strict';
import { test } from 'node:test';
import { knowledgeResult } from '../ai_game_helper/lila_oni_mcp/knowledge.js';
import { estimate, budgetSnapshot, researchPlan, outhousePlan } from '../ai_game_helper/lila_oni_mcp/colony.js';

/** 构造与 MOD 同形状的分组结果。 */
function reply(...data: unknown[]) {
  return { ok:true, results:data.map(item=>({data:item})) };
}

test('手动检索不接受路径和额外参数', () => {
  assert.equal(knowledgeResult({query:'x'.repeat(101)}).ok,false);
  assert.equal(knowledgeResult({query:'手压泵',path:'xyz'}).ok,false);
  assert.equal(knowledgeResult({path:'../../private.txt'}).ok,false);
});

test('按人口计算供氧和种植的理论需求，库存未知不折算为零', async () => {
  const actual = estimate(3,1485.58,2);
  assert.deepEqual(actual.rawMealwood,{plants:15,dirtKgPerCycle:150,missingSeeds:13});
  assert.equal(actual.diffuser.demandGramsPerSecond,300);
  assert.equal(actual.diffuser.fullLoadCycles,4.5);
  assert.equal(estimate(4,0,22).rawMealwood.missingSeeds,0);
  assert.equal(estimate(4).rawMealwood.missingSeeds,null);
  assert.equal(estimate(4).diffuser.fullLoadCycles,null);
  const sample = await budgetSnapshot(async (method,args)=>{
    assert.equal(method,'oni_query');
    const [q] = args.queries as {group:string}[];
    if (q.group==='survey') return reply({origin:{x:5,y:5},world:0});
    if (q.group==='build_check') return reply({allowed:false,choices:[['Cuprite']],massKg:[200]});
    return reply({duplicants:3},{levels:{CalorieBurn:'Easy'}},{items:[{prefab:'Minion'},{prefab:'BionicMinion'},{prefab:'Minion'}]},{present:false},{present:true,amount:2},{present:false},{present:true,amount:126.974});
  },true);
  assert.equal(sample.build?.cupriteShortfallKg,73.03);
  assert.deepEqual(sample.rawMealwood,{plants:5,dirtKgPerCycle:50,missingSeeds:3});
  assert.equal(sample.diners,2);
  assert.equal(sample.diffuser.fullLoadCycles,null);
});

const TECH = {items:[
  {techId:'FarmingTech',unlocks:['PlanterBox'],prerequisites:[],complete:false},
  {techId:'FineDining',unlocks:['FarmTile'],prerequisites:['FarmingTech'],complete:false},
]};
const EMPTY = {total:0,items:[]};
const ACTIVE = {total:1,items:[{techId:'FarmingTech',status:'active'}]};

test('阻止未授权科研覆盖、错误科技及决策期间的队列变化',async ()=>{
  const decide = async ()=>({techId:'FineDining',reason:'土培砖'});
  const existing = await researchPlan('只有空队列才设置',async ()=>assert.fail(),async method=>{
    assert.equal(method,'oni_query');
    return reply(TECH,ACTIVE);
  });
  assert.match(existing,/保留原队列/);
  const wrong = await researchPlan('解锁种植箱',decide,async method=>{
    assert.equal(method,'oni_query');
    return reply(TECH,EMPTY);
  });
  assert.match(wrong,/没有直接解锁/);
  const changed = await researchPlan('解锁土培砖',decide,async (method,args)=>{
    assert.equal(method,'oni_query');
    return (args.queries as object[]).length===2 ? reply(TECH,EMPTY) : reply(ACTIVE);
  });
  assert.match(changed,/队列已经变化/);
});

test('允许替换时设置最终科技，回读前置和目标，拒绝把排队当作完成',async ()=>{
  let executed = false;
  const result = await researchPlan('允许替换为能解锁土培砖的研究',async ()=>({techId:'FineDining',reason:'直接解锁'}),async (method,args)=>{
    if (method==='oni_execute') {
      assert.deepEqual(args.actions,[{action:'research_target',args:{techId:'FineDining'}}]);
      executed = true;
      return {};
    }
    if (executed) return reply({items:[...ACTIVE.items,{techId:'FineDining',status:'queued'}]});
    return (args.queries as object[]).length===2 ? reply(TECH,ACTIVE) : reply(ACTIVE);
  });
  assert.match(result,/FarmingTech.*FineDining.*尚未完成/);
});

test('户外厕所下单前检查占地，不获授权不开动模拟，零储量不宣称可用',async ()=>{
  const map = {world:0,origin:{x:4,y:3},buildings:{'2,3':'WashBasin'},leftX:0,rightX:4,
    rows:['5 ..BBB','4 ..BBB','3 ..BBB','2 RRRRR']};
  const result = await outhousePlan('建造一座户外厕所',async ()=>({index:0,reason:'出口经过洗手盆'}),async(method,args)=>{
    if (method==='oni_execute') {
      assert.deepEqual(args.actions,[{action:'build',args:{world:0,x:0,y:3,prefab:'Outhouse',materials:['SandStone']}}]);
      return {};
    }
    assert.equal(method,'oni_query');
    const [q] = args.queries as {group:string}[];
    if (q.group==='survey') return reply(map,{present:true,amount:250});
    if (q.group==='build_check') return reply({ready:true,allowed:true,massKg:[200],available:[[{tag:'SandStone',amount:240}]]});
    return reply({prefab:'Outhouse',complete:true,operational:true},{items:[{prefab:'Outhouse',world:0,x:0,y:3,storedKg:0}]});
  });
  assert.match(result,/仍需确认泥土补给/);
  assert.doesNotMatch(result,/可运行/);
});

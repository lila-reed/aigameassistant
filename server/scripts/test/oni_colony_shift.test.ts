import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/common/runtime.js';
import { chooseStartingCrew } from '../ai_game_helper/lila_oni_mcp/starting_crew.js';
import { compactShiftData, expandShiftOrders, mapRanges, narrowPassages, runColonyShift, separateConstruction, SHIFT_CHOICE, SHIFT_VIEW, techTree } from '../ai_game_helper/lila_oni_mcp/colony_shift.js';
import type { DecisionPort } from '../ai_game_helper/lila_oni_mcp/decision.js';
import { readbackQueries } from '../ai_game_helper/lila_oni_mcp/decision.js';
import { lostPassages } from '../ai_game_helper/lila_oni_mcp/egress.js';

const VIEW = SHIFT_VIEW.parse({x:10,y:20});
const TEST_TILE = {action:'build',args:{x:2,y:4,prefab:'Tile'}};
const ORDER = {action:'dig_area',args:{x:2,y:4,width:6,height:2}};
const SCENE = {paused:true,inventoryReady:true,sandboxEnabled:false,activeWorld:0,width:636,height:404};
const SITE = {ready:true,inventoryReady:true,allowed:true,orientation:'Neutral',missingSupport:[],available:[[{tag:'SandStone',amount:200}]],massKg:[200],choices:[['SandStone']]};

test('个人饮食许可必须是布尔值，限定当前世界，并按品种合并回读',()=>{
  const diet={action:'diet',args:{id:48,prefab:'BasicPlantFood',permitted:false}};
  const orders=expandShiftOrders([diet,{...diet,args:{...diet.args,id:49}}],1);
  assert.equal(orders[0].args.world,1);
  assert.deepEqual(readbackQueries(orders).slice(1),[{group:'consumable_rules',world:1,prefab:'BasicPlantFood'}]);
  for(const invalid of [{id:-2},{permitted:'false'},{prefab:''},{world:0},{x:1}])
    assert.throws(()=>expandShiftOrders([{...diet,args:{...diet.args,...invalid}}],1));
});

test('堆肥必须指定正整数实例且回读原生食物和所在格',()=>{
  const target={action:'compost_food',args:{x:115,y:203,id:48}};
  assert.throws(()=>expandShiftOrders([{...target,args:{...target.args,id:0}}],0));
  assert.throws(()=>expandShiftOrders([{...target,args:{...target.args,world:1}}],0));
  assert.throws(()=>expandShiftOrders([{...target,args:{...target.args,storageId:0}}],0));
  const orders=expandShiftOrders([target],0);
  assert.deepEqual(readbackQueries(orders).slice(1),[{group:'food_access',world:0,limit:200},{group:'layers',x:115,y:203}]);
});

test('拔除需要实例号，复查同一设施，空盆核验前不得在同一批重种',()=>{
  const plant={action:'plant',args:{x:3,y:5,seed:'BasicSingleHarvestPlantSeed',originalOnly:true}};
  const uproot={action:'uproot',args:{x:3,y:5,plantId:19}};
  const {ready,deferred}=separateConstruction(expandShiftOrders([plant,uproot],0));
  assert.deepEqual(ready,[{action:'uproot',args:{...uproot.args,world:0}}]);
  assert.deepEqual(deferred,[{action:'plant',args:{...plant.args,world:0}}]);
  assert.deepEqual(readbackQueries(ready).at(-1),{group:'farm',world:0,x:3,y:5});
  assert.throws(()=>expandShiftOrders([{action:'uproot',args:{x:3,y:5}}],0));
  assert.throws(()=>expandShiftOrders([{action:'plant',args:{...plant.args,originalOnly:'false'}}],0));
});

test('多个建筑预检的坐标和预制件必须与各自结果配对并说明脚位语义',async()=>{
  const {port}=portFor([],{...SITE,reachable:false});
  const queries=[126,131].map(x=>({group:'build_check',x,y:195,prefab:'LiquidPumpingStation'}));
  port.decide=async(_,text)=>{
    const scene=JSON.parse(text).scene.slice(-2);
    for(const [i,q] of queries.entries()){
      assert.deepEqual(scene[i][0],q);
      assert.equal(scene[i][1].reachable,false);
      assert.match(scene[i][1].reachableMeaning,/相邻施工站位/);
    }
    return JSON.stringify({text:'已确认相邻脚位'});
  };
  assert.equal((await runColonyShift(port,{...VIEW,queries},'预检',[],false)).blocked,false);
});

test('空查询允许下单，查询与施工仍须分开且不得省略合法性检查',()=>{
  const submit={text:'补齐梯路',queries:[],routes:[],actions:[TEST_TILE]};
  const result=SHIFT_CHOICE.parse(submit);
  assert.deepEqual(result.actions,[TEST_TILE]);
  assert.equal(result.queries,undefined);
  assert.equal(result.routes,undefined);
  assert.throws(()=>SHIFT_CHOICE.parse({...submit,queries:[{group:'crew'}]}));
  assert.throws(()=>SHIFT_CHOICE.parse({...submit,actions:[{action:'save',args:{}}]}));
  assert.throws(()=>SHIFT_CHOICE.parse({...submit,queries:null}));
});

test('拖地工具逐格预检、原生标记回读，跳过不合条件或重复格',async()=>{
  const {port,writes}=portFor([{action:'mop',args:{x:3,y:5,endX:5}},{action:'mop',args:{x:3,y:5}}]);
  const call=port.call;
  const checked:number[]=[];
  port.call=async(name,args)=>{
    const rows=await call(name,args);
    if(name==='oni_query') for(const [i,q] of (args.queries as Record<string,unknown>[]).entries()){
      if(q.group==='mop_status'){
        checked.push(Number(q.x));
        rows.results[i].data={...q,nativeCanMark:q.x===3,isMopMarked:q.x===4};
      }
    }
    return rows;
  };
  const result=await runColonyShift(port,VIEW,'清理浅水',[],true);
  assert.equal(result.blocked,false);
  assert.deepEqual(writes,[[{action:'mop',args:{x:3,y:5,world:0}}]]);
  assert.deepEqual(checked,[3,4,5,3,3]);
});

test('允许超过三次模型决策后通过补查与下单',async()=>{
  const {port,writes}=portFor([TEST_TILE]);
  const evidenceSizes:number[]=[];
  port.decide=async(_,text)=>{
    const evidence=JSON.parse(text);
    evidenceSizes.push(evidence.more.length);
    const turn=evidenceSizes.length;
    if(turn<=4)return JSON.stringify({text:'继续核对',queries:[{group:'crew',batch:turn}]});
    return JSON.stringify({text:'已核对',actions:[TEST_TILE]});
  };
  assert.equal((await runColonyShift(port,VIEW,'预算',[],true)).blocked,false);
  assert.deepEqual(evidenceSizes,[0,1,2,3,4]);
  assert.equal(writes.length,1);
});

test('拒绝蓝图偏移的伪造对象，不限制重新决策次数',async()=>{
  const {port,writes}=portFor([TEST_TILE],{...SITE,wouldDig:true},SCENE,1,
    {orientation:'Neutral',permittedOrientations:['Neutral'],offsets:[[0,0]]});
  let calls=0;
  port.decide=async()=>{
    calls++;
    return JSON.stringify(calls===1?{text:'伪造的偏移',actions:[TEST_TILE]}:{text:'退出',stop:'unsafe'});
  };
  const result=await runColonyShift(port,VIEW,'施工',[],true);
  assert.equal(result.blocked,true);
  assert.equal(calls,2);
  assert.equal(writes.length,0);
});

test('预检拒绝整批，模型误认部分已发单时拦截误报和经验，允许重提安全子集',async()=>{
  for(const retry of [false,true]){
    const {port,writes}=portFor([],{...SITE,undermines:['WaterPurifier']});
    let count=0;
    port.decide=async(_,text)=>{
      if(!count++)return JSON.stringify({text:'药品与管道',actions:[ORDER,TEST_TILE]});
      assert.match(JSON.parse(text).submission,/所有订单.*未下达/);
      return JSON.stringify(retry?{text:'仅开挖',actions:[ORDER]}:{text:'药品已经下达',stop:'complete'});
    };
    const result=await runColonyShift(port,VIEW,'预检',[],true);
    assert.equal(result.blocked,!retry);
    assert.equal(writes.length,Number(retry));
    if(!retry)assert.doesNotMatch(result.text,/药品已经下达/);
  }
});

test('卫生间墙壁封死三格落差通路时预警，门、已完成退路和水平地板仍可施工',()=>{
  const view={leftX:97,rows:['212 ........','211 ........','210 ...=====','209 S...BB.B',
    '208 #...BB.B','207 ####BB.B','206 ########']};
  const seal=expandShiftOrders([{action:'build',args:{prefab:'Tile',x:100,y:208,endY:209}}],0);
  const warning=lostPassages(view,seal);
  assert.deepEqual(warning,[{x:100,y:208,start:{x:99,y:208},end:{x:101,y:207}}]);
  assert.deepEqual(lostPassages(view,[{args:{prefab:'Door',x:100,y:208}}]),[]);
  assert.deepEqual(lostPassages(view,[seal[0]]),[]);
  const open={...view,rows:view.rows.map(row=>row.replace('...=====','..H.H===').replace('S...BB.B','S.H.HB.B').replace('#...BB.B','#.H.HB.B'))};
  assert.deepEqual(lostPassages(open,seal),[]);
});

test('广域管网只省略同对象同连接位的辅助层，双层管道保留疾病与原量',()=>{
  const pipe={prefab:'GasConduit',id:53,connections:9};
  const layers={GasConduit:pipe,GasConduitTile:pipe,WireTile:{prefab:'Wire',id:80,connections:3}};
  const items=Array.from({length:17},(_,x)=>({visible:true,x,y:2,layers}));
  const map=compactShiftData('layers',{items});
  assert.deepEqual(map[1],[0,2,['GasConduit','GasConduit',53,9],['WireTile','Wire',80,3]]);
  assert.equal(compactShiftData('layers',{items:items.slice(0,2)})[1].length,5);
  const oxygen={element:'Oxygen',massKg:0.0008,temperatureK:300,diseaseIdx:2,diseaseCount:12};
  const report=compactShiftData('pipes',{items:[{visible:true,x:2,y:3,pipes:{gas:oxygen,liquid:{...oxygen,element:'Water'}}}]});
  assert.equal(report.segments.length,2);
  assert.deepEqual(report.segments[0],[2,3,'gas','Oxygen',0.0008,300,2,12]);
});

test('收集井勘察区分实心、人工地基及未揭示格',()=>{
  const data=compactShiftData('cells',{items:[
    {x:94,y:200,visible:true,element:'OxyRock',massKg:178.179,temperatureK:300,diseaseCount:0,solid:true,foundation:false},
    {x:95,y:197,visible:true,element:'SandStone',massKg:200,temperatureK:298,diseaseCount:0,solid:true,foundation:true},
    {x:94,y:196,visible:false}]});
  assert.deepEqual(data.slice(1),[[94,200,'OxyRock',178.18,300,0,true,false],[95,197,'SandStone',200,298,0,true,true],[94,196,'?']]);
});

test('食物可用性保留分页、生产占用线索、未知可达性和保鲜病菌原值',()=>{
  const report=compactShiftData('food_access',{world:1,total:3,offset:2,items:[{
    id:6,prefab:'MushBar',x:3,y:5,caloriesKcal:800,location:'storage',storageOwnerPrefab:'CookingStation',
    productionStorage:true,nativeEatChoreAllowed:false,canNavigateToByAnyDuplicantCached:null,reservedAmount:0.5,
    nativeNonRotting:false,permittedDuplicantIds:[],storageOwnerId:33,temperatureK:275.15,massKg:1.37,freshness:{state:'stale',remainingRotFraction:0.23},disease:{germId:'FoodPoisoning',germCount:7}
  }]});
  assert.equal(report.partial,true);
  assert.deepEqual(report.rows[0],[6,'MushBar',3,5,800,'storage','CookingStation',true,false,null,0.5,'stale',0.23,'FoodPoisoning',7,false,[],33,275.15,1.37]);
});

test('精简配方保留未解锁、数量和阻塞，计量保留端点、代次、流向和单位',()=>{
  const recipe=compactShiftData('recipe_orders',{recipes:[{
    id:'r',seconds:40,requiredTech:'Food',ingredients:[{id:'Dirt',amountKg:75}],outputs:[{id:'MushBar',amountKg:1}],
    count:3,remainingCount:2,inProgress:false,canQueue:false,blockedBy:['tech']
  }]});
  assert.deepEqual(recipe.recipes[0],['r',40,'Food',[['Dirt',75]],[['MushBar',1]],3,2,false,false,['tech']]);
  const sample={world:0,buildingId:123,x:5,y:10,prefab:'GasVent',element:'Oxygen',actualSinceResetKg:8.75};
  const meter=compactShiftData('conduit_meter',{generation:'a',counters:[{...sample,output:'actual_vent_output',secondsSinceLastOutput:3}]});
  assert.equal(meter.generation,'a');
  assert.deepEqual(meter.kg[0],[0,123,5,10,'GasVent','actual_vent_output','Oxygen',8.75,3]);
  const region={coverage:100};
  assert.equal(compactShiftData('production_meter',region),region);
});

/** 离线构造模型提议、普通查询、工单和回读，不接触实际游戏。 */
function portFor(actions:unknown[],site:object|((query:Record<string,unknown>)=>object)=SITE,state:object=SCENE,accepted=1,
  blueprint:object={orientation:'Neutral',permittedOrientations:['Neutral'],offsets:[{x:0,y:0}]}) {
  const writes: unknown[]=[];
  const queriesSeen: Record<string,unknown>[]=[];
  const port: DecisionPort = {
    async call(method,args){
      if(method==='oni_query'){
        const queries=args.queries as Record<string,any>[];
        queriesSeen.push(...queries);
        return {results:queries.map(query=>{
          const {group,x,y,width,height}=query;
          const data=group==='status'?state:group==='build_check'?
            (typeof site==='function'?site(query):site):group==='blueprint'?blueprint:
          group==='production_meter'?{cells:Array.from({length:width*height},(_,i)=>({
            x:x+i%width,y:y+Math.floor(i/width),world:0,visible:true,element:'SandStone',state:'Solid'
          }))}:{};
          return {group,data};
        })};
      }
      assert.equal(method,'oni_execute');
      writes.push(args.actions);
      const commands=args.actions as {action:string}[];
      return {ok:true,results:commands.map(({action})=>({action,result:{accepted}}))};
    },
    decide:async()=>JSON.stringify({text:'确认退路',actions}),
    record:()=>{},
  };
  return {port,writes,queriesSeen};
}

test('首次烹饪与未发现的冷藏标签同批时整批拒绝，重新决策只写一份配方',async()=>{
  const recipe={action:'recipe_order',args:{x:2,y:4,recipeId:'test',count:1}};
  const fridge={action:'stock_setting',args:{x:5,y:4,id:9,addTags:['CookedMeat']}};
  const {port,writes}=portFor([]);
  const call=port.call;
  let cooked=false,rounds=0;
  port.call=async(method,args)=>{
    const result=await call(method,args);
    if(method==='oni_query')for(const item of result.results)if(item.group==='stock_settings')
      item.data={x:5,y:4,id:9,world:0,availableTags:cooked?['CookedMeat']:['Meat']};
    return result;
  };
  port.decide=async(_,info)=>{
    if(rounds++===0)return JSON.stringify({text:'烹饪和存放',actions:[recipe,fridge]});
    assert.match(JSON.parse(info).more[0].notSubmitted[0],/CookedMeat/);
    assert.equal(writes.length,0);
    return JSON.stringify({text:'等待出炉',actions:[recipe]});
  };
  assert.equal((await runColonyShift(port,VIEW,'制餐',[],true)).blocked,false);
  assert.deepEqual(writes,[expandShiftOrders([recipe],0)]);
  cooked=true;
  port.decide=async()=>JSON.stringify({text:'收纳',actions:[fridge]});
  assert.equal((await runColonyShift(port,VIEW,'收餐',[],true)).blocked,false);
  assert.deepEqual(writes[1],expandShiftOrders([fridge],0));
});

test('长线工作区只展开指定方向和世界的普通命令',()=>{
  const items=expandShiftOrders([{...TEST_TILE,args:{...TEST_TILE.args,endX:0}}],1);
  assert.deepEqual(items.map(i=>i.args.x),[2,1,0]);
  assert.ok(items.every(i=>i.args.world===1));
  const line={action:'connect',args:{x:124,y:207,x2:124,y2:203,connected:true,layer:'Wire'}};
  assert.deepEqual(expandShiftOrders([line],0).map(i=>[i.args.y,i.args.y2]),[[207,206],[206,205],[205,204],[204,203]]);
  assert.throws(()=>expandShiftOrders([{...line,args:{...line.args,x2:125}}],0));
  assert.throws(()=>expandShiftOrders([{...TEST_TILE,args:{...TEST_TILE.args,world:1}}],0));
  assert.throws(()=>expandShiftOrders([{...TEST_TILE,args:{...TEST_TILE.args,endY:90}}],0));
  assert.throws(()=>expandShiftOrders([{action:'resume',args:{}}],0));
  assert.throws(()=>expandShiftOrders([{action:'sandbox_build',args:{}}],0));
});

test('建筑朝向仅接受 U60 原生枚举，蓝图和预检紧凑结果保留朝向及端口',()=>{
  const rotated=expandShiftOrders([{action:'build',args:{x:10,y:20,prefab:'GasConduitBridge',orientation:'R90'}}],0);
  assert.equal(rotated[0].args.orientation,'R90');
  assert.equal(expandShiftOrders([TEST_TILE],0)[0].args.orientation,'Neutral');
  for(const orientation of ['r90','NumRotations','1','R0',1,null])
    assert.throws(()=>expandShiftOrders([{action:'build',args:{x:1,y:1,prefab:'Wire',orientation}}],0));
  assert.deepEqual(compactShiftData('blueprint',{prefab:'GasConduitBridge',ready:true,layer:'Building',rule:'Anywhere',
    offsets:[{x:0,y:0},{x:0,y:-1}],massKg:[1],available:[],consumeW:0,produceW:0,powerIn:{x:0,y:1},powerOut:{x:0,y:0},
    utilityIn:{x:0,y:0},utilityOut:{x:0,y:-1},orientation:'R90',permittedOrientations:['Neutral','R90'],
    logicPortsReliable:true,logicInputPorts:[{x:1,y:0}],logicOutputPorts:[],logicControlPorts:[]}),{
    prefab:'GasConduitBridge',ready:true,layer:'Building',rule:'Anywhere',offsets:[[0,0],[0,-1]],massKg:[1],available:[],
    consumeW:0,produceW:0,powerIn:{x:0,y:1},powerOut:{x:0,y:0},utilityIn:{x:0,y:0},utilityOut:{x:0,y:-1},
    orientation:'R90',permittedOrientations:['Neutral','R90'],logicPortsReliable:true,logicInputPorts:[{x:1,y:0}],
    logicOutputPorts:[],logicControlPorts:[],requiredSkillPerkId:undefined,skillAvailableInWorld:undefined,
    constructionSkill:undefined,techComplete:undefined
  });
  assert.deepEqual(compactShiftData('build_check',{inventoryReady:true,ready:true,allowed:true,wouldDig:true,
    orientation:'R90',offsets:[{x:0,y:0}],missingSupport:[{x:10,y:19}],undermines:[]}),{
    inventoryReady:true,ready:true,techComplete:undefined,constructionSkill:undefined,allowed:true,reason:undefined,wouldDig:true,reachable:undefined,requirements:undefined,
    massKg:undefined,undermines:[],orientation:'R90',offsets:[[0,0]],missingSupport:[[10,19]],
    reachableMeaning:'当前锚点脚位可达。空中锚点为false时另查相邻施工站位的navigation，不能据此判断施工或完工后的操作可达性。'
  });
});

test('只读科技调查只转交相关前置，分叉去重，标记缺失，拒绝循环、重复及写入',async()=>{
  const node=(techId:string,prerequisites:string[]=[])=>({techId,name:'<link>'+techId+'</link>',complete:techId!=='C',
    prerequisites,costs:{basic:5},unlocks:[techId+'Item']});
  const items=[node('A',['B','C']),node('B',['D']),node('C',['D']),node('D'),node('Unrelated')];
  const info=techTree({items},'A');
  assert.equal(info.chain.length,4);
  assert.deepEqual(info.missing,[]);
  assert.deepEqual(techTree({items:items.slice(0,3)},'A').missing,['D']);
  assert.throws(()=>techTree({items:[node('A',['B']),node('B',['A'])]},'A'),/循环/);
  assert.throws(()=>techTree({items:[node('A'),node('A')]},'A'),/重复/);
  const {port,writes,queriesSeen}=portFor([]);
  const call=port.call;
  port.call=async(method,args)=>{
    const response=await call(method,args);
    for(const item of response.results)if(item.group==='technologies')item.data={items};
    return response;
  };
  const view=SHIFT_VIEW.parse({...VIEW,queries:[{group:'tech_tree',techId:'A'}]});
  port.decide=async(rules,text)=>{
    assert.doesNotMatch(rules,/dig_area/);
    const spec=JSON.parse(text).scene.at(-1)[1];
    assert.deepEqual(spec.chain.map((i:any)=>i.techId),['A','B','D','C']);
    assert.equal(spec.chain[3].complete,false);
    assert.deepEqual(spec.chain[0].unlocks,['AItem']);
    assert.deepEqual(spec.chain[1].unlocks,['BItem']);
    assert.doesNotMatch(text,/Unrelated/);
    return JSON.stringify({text:'前置未完成'});
  };
  await runColonyShift(port,view,'核对科技',[],false);
  assert.equal(queriesSeen.filter(q=>q.group==='technologies').length,1);
  assert.ok(!queriesSeen.some(q=>q.group==='tech_tree'));
  port.decide=async()=>JSON.stringify({text:'试图写入',actions:[TEST_TILE]});
  await assert.rejects(runColonyShift(port,view,'核对科技',[],false),/只读/);
  assert.equal(writes.length,0);
});

test('科技可建与工地技能分别回读，缺施工者时不提交原生订单',async()=>{
  const order={action:'build',args:{x:10,y:10,prefab:'SolidConduit',connections:0}};
  const constructionSkill={required:true,perkId:'ConveyorBuild',availableInWorld:false,skillIds:['Engineering1']};
  const site={...SITE,techComplete:true,constructionSkill};
  const blueprint=compactShiftData('blueprint',{...site,prefab:'SolidConduit',offsets:[{x:0,y:0}]}) as any;
  assert.equal(blueprint.techComplete,true);
  assert.deepEqual(blueprint.constructionSkill,constructionSkill);
  assert.deepEqual((compactShiftData('build_check',site) as any).constructionSkill,constructionSkill);
  const blocked=portFor([order],site);
  assert.equal((await runColonyShift(blocked.port,VIEW,'验证运输轨道',[],true)).blocked,true);
  assert.equal(blocked.writes.length,0);
  const qualified=portFor([order],{...site,constructionSkill:{...constructionSkill,availableInWorld:true}});
  assert.equal((await runColonyShift(qualified.port,VIEW,'验证有技能工地',[],true)).blocked,false);
  assert.equal(qualified.writes.length,1);
});

test('指定建筑朝向必须由 build_check 和同朝向蓝图分别回读确认',async()=>{
  const oriented={action:'build',args:{x:10,y:10,prefab:'GasConduitBridge',orientation:'R90'}};
  const blueprint={orientation:'R90',permittedOrientations:['Neutral','R90'],offsets:[{x:0,y:0},{x:0,y:-1},{x:0,y:-2}]};
  const valid=portFor([oriented],{...SITE,orientation:'R90',wouldDig:true},SCENE,1,blueprint);
  const result=await runColonyShift(valid.port,VIEW,'朝向检查',[],true);
  assert.equal(result.blocked,false);
  assert.ok(valid.queriesSeen.some(q=>q.group==='build_check'&&q.orientation==='R90'));
  assert.ok(valid.queriesSeen.some(q=>q.group==='blueprint'&&q.orientation==='R90'));
  assert.equal((valid.writes[0] as any[])[0].args.orientation,'R90');

  const mismatch=portFor([oriented],{...SITE,orientation:'Neutral',wouldDig:true},SCENE,1,blueprint);
  assert.equal((await runColonyShift(mismatch.port,VIEW,'朝向必须回读',[],true)).blocked,true);
  assert.equal(mismatch.writes.length,0);
});

test('缺支撑坐标必须由同批更早的 Tile 工单覆盖',async()=>{
  const missing=[{x:10,y:9}];
  const build={action:'build',args:{x:10,y:10,prefab:'PlanterBox'}};
  const checked=(query:Record<string,unknown>)=>({...SITE,massKg:[200],available:[[{tag:'SandStone',amount:1000}]],
    missingSupport:query.prefab==='Tile'?[]:missing});
  const laterTile=portFor([build,{action:'build',args:{x:10,y:9,prefab:'Tile'}}],checked);
  assert.equal((await runColonyShift(laterTile.port,VIEW,'支撑不能后补',[],true)).blocked,true);
  assert.equal(laterTile.writes.length,0);

  const earlierTile=portFor([{action:'build',args:{x:10,y:9,prefab:'Tile'}},build],checked);
  const accepted=await runColonyShift(earlierTile.port,VIEW,'先铺地砖',[],true);
  assert.equal(accepted.blocked,false,accepted.text);
  assert.equal(earlierTile.writes.length,1);
});

test('地图报告实际阻挡坐标，回读含全部开挖范围以及技能和设备',()=>{
  assert.equal(mapRanges('205 +...SSS++',132),'y205 132+ 133-135. 136-138S 139-140+');
  const gaps=narrowPassages(['206 =======','205 .......','204 ++SSS++'],134);
  assert.equal(gaps.length,1);
  assert.match(gaps[0],/x136\.\.138.*y204=SSS.*y206/);
  assert.deepEqual(narrowPassages(['206 =======','205 .......','204 +++++++'],134),[]);
  const queries=readbackQueries([ORDER,{action:'learn_skill',args:{id:1}},{action:'device_setting',args:{world:0,x:2,y:3}}]);
  assert.deepEqual(queries[1],{group:'layers',...ORDER.args});
  assert.deepEqual(queries[2],{group:'crew_skills',id:1});
  assert.equal(queries[3].group,'device_settings');
});

test('工地可当批连接，未建成种植箱仍延后播种',()=>{
  const {ready,deferred}=separateConstruction(expandShiftOrders([
    {action:'build',args:{prefab:'Wire',x:119,y:203}},
    {action:'build',args:{prefab:'PlanterBox',x:132,y:207}},
    {action:'connect',args:{x:119,y:203,x2:120,y2:203,layer:'Wire',connected:true}},
    {action:'plant',args:{x:132,y:207,seed:'BasicSingleHarvestPlantSeed'}},
    {action:'connect',args:{x:121,y:203,x2:122,y2:203,layer:'Wire',connected:true}},
  ],0));
  assert.deepEqual(ready.map(i=>i.action),['build','build','connect','connect']);
  assert.deepEqual(deferred.map(i=>i.action),['plant']);
  assert.ok(readbackQueries(ready).some(q=>q.group==='layers'&&q.x===122));
  assert.throws(()=>expandShiftOrders([{action:'deconstruct_layer',args:{layer:'Wire',x:112,y:203}}],0));
});

test('同轮开挖覆盖种植箱上方时延后播种，包括单格和矩形边界，邻盆可播',()=>{
  const {ready,deferred}=separateConstruction(expandShiftOrders([
    ...[130,132,137,138,140].map(x=>({action:'plant' as const,args:{x,y:214,seed:'BasicSingleHarvestPlantSeed'}})),
    {action:'dig_area',args:{x:131,y:216,width:7,height:1}},
    {action:'dig',args:{x:140,y:215}},
  ],0));
  assert.deepEqual(deferred.map(i=>i.args.x),[132,137,140]);
  assert.deepEqual(ready.filter(i=>i.action==='plant').map(i=>i.args.x),[130,138]);
});

test('危及地基、缺料、只读、沙盒、未暂停或库存预热时不送单',async()=>{
  for(const site of [{...SITE,undermines:['ManualGenerator']},{...SITE,available:[[]]}]){
    const {port,writes}=portFor([TEST_TILE],site);
    const result=await runColonyShift(port,VIEW,'测试',[],true);
    assert.ok(result.blocked);
    assert.equal(writes.length,0);
  }
  for(const changes of [{},{paused:false},{inventoryReady:false},{sandboxEnabled:true}]){
    const {port,writes}=portFor([TEST_TILE],SITE,{...SCENE,...changes});
    await assert.rejects(runColonyShift(port,VIEW,'测试',[],Object.keys(changes).length>0));
    assert.equal(writes.length,0);
  }
});

test('原生挖掘无新增不能算成已经下单，建造材料来自预检',async()=>{
  const {port}=portFor([ORDER],SITE,SCENE,0);
  const result=await runColonyShift(port,VIEW,'测试',[],true);
  assert.ok(result.blocked);
  assert.match(result.text,/挖掘无新增/);
  const tile=portFor([TEST_TILE]);
  assert.equal((await runColonyShift(tile.port,VIEW,'测试',[],true)).blocked,false);
  assert.deepEqual(tile.writes,[[{action:'build',args:{...TEST_TILE.args,world:0,orientation:'Neutral',materials:['SandStone']}}]]);
});

test('原生候选的槽位、重抽额度和只读输入约束',async()=>{
  const candidates=[0,1,2].map(slot=>({slot,name:'复制人'+slot,traits:[]}));
  const screen={difficulty:'survival',candidates};
  const runtime={createSession:async()=>({generate:async()=>({text:JSON.stringify({op:'reroll',slots:[1],reason:'技能互补'})})})} as unknown as AgentRuntime;
  assert.equal((await chooseStartingCrew(runtime,screen,'实验',1)).choice.op,'reroll');
  await assert.rejects(chooseStartingCrew(runtime,screen,'实验',0),/上限/);
  await assert.rejects(chooseStartingCrew(runtime,{...screen,candidates:[...candidates].reverse()},'实验',1));
});

test('授权任务首轮未决只提醒一次，可选择主动补查或因风险明确停止',async()=>{
  for(const stop of ['unsafe','missing','wait','complete',undefined]){
    const {port,writes}=portFor([]);
    let count=0;
    port.decide=async(_,raw)=>{
      const evidence=JSON.parse(raw);
      if(!count++)return JSON.stringify({text:'补查后再决定',stop:stop==='missing'?stop:undefined});
      assert.match(evidence.more[0].tip,/queries/);
      if(stop)return JSON.stringify({text:'检查后暂停',stop});
      return JSON.stringify(count===2?{text:'查相邻格',queries:[{group:'navigation',x:4,y:5}]}:{text:'小步施工',actions:[TEST_TILE]});
    };
    const result=await runColonyShift(port,VIEW,'工业布局',[],true);
    assert.equal(result.blocked,stop==='unsafe'||stop==='missing');
    assert.equal(writes.length,stop?0:1);
    assert.equal(count,stop?2:3);
  }
  assert.equal(SHIFT_CHOICE.safeParse({text:'冲突',stop:'unsafe',actions:[TEST_TILE]}).success,false);
  assert.equal(SHIFT_CHOICE.safeParse({text:'冲突',stop:'wait',queries:[{group:'crew'}]}).success,false);
});

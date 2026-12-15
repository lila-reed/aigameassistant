import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareStock, crewTrail, foodPoint, siteProbes, pathProbe, meterTrace } from './oni_longrun_trends.js';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCOPE={saveId:'formal',session:'first',world:0};
const STAMP={...SCOPE,gameTimeSeconds:99};
const STATE={paused:true,sandboxEnabled:false,inventoryReady:true,activeWorld:0,timeSeconds:99,duplicants:3};
const FOOD={truncated:false,kcalByWorld:{0:5934.6,1:502}};

test('同代计量区分水输入、氧输出与呼吸，拒绝回退、跨会话、缺行和缺结束记录',async()=>{
  const root=await mkdtemp(join(tmpdir(),'oni-meter-'));
  try {
    const trace={window:'a21',elements:['Oxygen','Water']};
    const sample=(gameTimeSeconds:number,n:number,generation='first')=>({...SCOPE,gameTimeSeconds,
      queries:[{query:{group:'production_meter'},data:{generation,installed:true,actualCounters:[
        {world:0,buildingId:7,prefab:'Electrolyzer',flow:'actual_input',element:'Water',actualSinceResetKg:n},
        {world:0,buildingId:7,prefab:'Electrolyzer',flow:'actual_output',element:'Oxygen',actualSinceResetKg:n*0.888},
        {world:1,buildingId:8,prefab:'Electrolyzer',flow:'actual_output',element:'Oxygen',actualSinceResetKg:n},
        ...(gameTimeSeconds>90?[{world:0,buildingId:1,prefab:'Minion',flow:'actual_breathing_consumption',
          element:'Oxygen',actualSinceResetKg:n*0.1}]:[]),
      ]}}]});
    const end={...STAMP,kind:'end',samples:2,ok:true,paused:true,restoredSpeed:true};
    const run=async(...rows:object[])=>{
      await writeFile(join(root,'a21.jsonl'),rows.map(v=>JSON.stringify(v)).join('\n'));
      return meterTrace(root,SCOPE,99,trace);
    };
    const a=sample(90,10),b=sample(95,13),c=sample(99,15);
    const result=await run(a,b,c,end);
    assert.deepEqual(result.kg,{'Electrolyzer/actual_input/Water':5,'Electrolyzer/actual_output/Oxygen':4.44,
      'Minion/actual_breathing_consumption/Oxygen':0.2});
    assert.deepEqual(result.partial,['Minion/actual_breathing_consumption/Oxygen']);
    await assert.rejects(run(a,sample(95,9),c,end),/回退/);
    await assert.rejects(run(a,sample(95,12,'second'),c,end),/代际/);
    await assert.rejects(run(a,{...b,session:'other'},c,end),/时间线/);
    await assert.rejects(run(a,c,end),/终点/);
    await assert.rejects(run(a,b,c),/完整/);
    await assert.rejects(run(sample(70,2),b,c,end),/间隔/);
    await assert.rejects(meterTrace(root,SCOPE,99,{...trace,window:'../a21'}));
  } finally {await rm(root,{recursive:true,force:true});}
});

test('预检结果和请求逐个配对，只留选区内、下单前、同世界的原生站位与施工数据',()=>{
  const box={x:127,y:194,width:7,height:7};
  const queries=[{group:'navigation',world:0,x:130,y:196},
    {group:'build_check',world:0,x:131,y:195,prefab:'LiquidPumpingStation'}];
  const results=[{group:'navigation',data:{world:0,x:130,y:196,total:1,items:[{id:11,reachable:true,name:'ignored'}]}},
    {group:'build_check',data:{allowed:true,reachable:false,wouldDig:false,reason:'ignored'}}];
  const call={kind:'tool-call',method:'oni_query',arguments:{queries}};
  const answer={kind:'tool-result',method:'oni_query',ok:true,result:{results}};
  const data=siteProbes([call,answer],0,box);
  assert.deepEqual(data.paths,[{x:130,y:196,reachableCount:1,total:1}]);
  assert.equal(data.sites[0].reachable,false);
  assert.doesNotMatch(JSON.stringify(data),/ignored/);
  assert.deepEqual(siteProbes([call,answer],1,box),{sites:[],paths:[]});
  assert.deepEqual(siteProbes([call,answer],0,{...box,x:1}),{sites:[],paths:[]});
  assert.deepEqual(siteProbes([call,{...answer,result:{results:results.toReversed()}}],0,box),{sites:[],paths:[]});
  assert.deepEqual(siteProbes([{kind:'tool-call',method:'oni_execute'},call,answer],0,box),{sites:[],paths:[]});
  assert.equal(pathProbe({...results[0].data,total:2},0,130,196),undefined);
});

/** 最后两行模拟宿主原始采样及独立的停机确认。 */
function sample(changes:object={},state:object={},food:object={},end:object={}) {
  return ['incomplete leading line',JSON.stringify({...STAMP,...changes,queries:[
    {query:{group:'status'},data:{...STATE,...state}},
    {query:{group:'food'},data:{...FOOD,...food}}]}),
  JSON.stringify({...STAMP,kind:'end',ok:true,paused:true,restoredSpeed:true,...end})].join('\r\n')+'\n';
}

test('供粮趋势只取当前世界可见热量，舍去小数并剔除自由文本',()=>{
  assert.deepEqual(foodPoint(sample({message:'ignored'}),SCOPE,100),[99,3,5934]);
  assert.deepEqual(foodPoint(sample({},{},{kcalByWorld:{0:0}}),SCOPE,100),[99,3,0]);
});

test('物资轨迹须逐条同号、同档、无漏页，只返回原生持有者类别和质量病菌数',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'oni-item-trail-'));
  try{
    const file=join(folder,'a80.jsonl'),request={window:'a80',itemId:12,since:90,until:95};
    const rows=[90,93,95].map((gameTimeSeconds,i)=>({...SCOPE,gameTimeSeconds,kind:i?undefined:'start',queries:[
      {query:{group:'status'},data:{...STATE,timeSeconds:gameTimeSeconds,paused:false}},
      {query:{group:'pickup_stacks'},data:{offset:0,total:1,world:0,items:[{world:0,x:20-i,y:21,id:12,prefab:'Water',
        location:i===2?'storage':'carried',storageOwner:i===2?'MicrobeMusher':'Minion',massKg:50,disease:{germCount:0},name:'ignore'}]}}
    ]}));
    const end={...SCOPE,gameTimeSeconds:95,kind:'end',paused:true,restoredSpeed:true,ok:true};
    const write=()=>writeFile(file,[...rows,end].map(v=>JSON.stringify(v)).join('\n'));
    await write();
    const trace=await crewTrail(folder,SCOPE,98,request);
    assert.deepEqual(trace.path[2],[95,18,21,'storage','MicrobeMusher',50,0]);
    assert.doesNotMatch(JSON.stringify(trace),/ignore/);
    await assert.rejects(crewTrail(folder,SCOPE,98,{...request,itemId:13}));
    await assert.rejects(crewTrail(folder,SCOPE,98,{...request,duplicantId:1}));
    Object.assign(rows[1].queries[1].data,{total:2});
    await write();
    await assert.rejects(crewTrail(folder,SCOPE,98,request));
  }finally{await rm(folder,{recursive:true,force:true});}
});

test('人员轨迹校验范围和同会话停机记录，移除所有自由文本，禁止插值及跨档',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'oni-trail-'));
  try{
    const rows=[90,93,95].map((gameTimeSeconds,index)=>({...SCOPE,gameTimeSeconds,kind:index?undefined:'start',queries:[
      {query:{group:'status'},data:{...STATE,timeSeconds:gameTimeSeconds,paused:false}},
      {query:{group:'duplicants'},data:{items:[{id:1,world:0,x:index===1?101:104,y:207,breath:95.5,health:100,name:'ignore'}]}}
    ]}));
    const end={...SCOPE,gameTimeSeconds:95,kind:'end',paused:true,restoredSpeed:true,ok:true};
    const request={window:'a54',duplicantId:1,since:90,until:95};
    const write=async(ending:object)=>writeFile(join(folder,'a54.jsonl'),[...rows,ending].map(i=>JSON.stringify(i)).join('\n'));
    await write(end);
    const trail=await crewTrail(folder,SCOPE,99,request);
    assert.deepEqual(trail.path,[[90,104,207,100,95],[93,101,207,100,95],[95,104,207,100,95]]);
    assert.doesNotMatch(JSON.stringify(trail),/ignore/);
    for(const change of [{window:'../a54'},{until:102},{since:87},{duplicantId:2}])
      await assert.rejects(crewTrail(folder,SCOPE,99,{...request,...change}));
    for(const change of [{saveId:'other'},{session:'old'},{world:1},{ok:false},{paused:false},{gameTimeSeconds:98}]){
      await write({...end,...change});
      await assert.rejects(crewTrail(folder,SCOPE,99,request));
    }
  }finally{await rm(folder,{recursive:true,force:true});}
});

test('供粮趋势拒绝回退、异档、异会话、未完成监测、库存预热、缺测和截断',()=>{
  for(const tail of [sample({session:'old'}),sample({world:1}),sample({saveId:'old'}),
    sample({},{paused:false}),sample({},{inventoryReady:false}),sample({},{sandboxEnabled:true}),
    sample({},{},{truncated:true}),sample({},{},{kcalByWorld:{1:20}}),sample({},{},{},{world:2}),
    sample({},{},{},{ok:false}),sample({},{},{},{gameTimeSeconds:100}),sample().slice(0,-3)])
    assert.equal(foodPoint(tail,SCOPE,100),undefined);
  assert.equal(foodPoint(sample(),SCOPE,90),undefined);
});

test('储存选项比较只取同档同设备原生读数与对应写回执',()=>{
  const request={before:'e36f15cb-9e28-43b6-9252-50b5bd3a1f98',after:'fb6475b7-a365-42a4-a352-21af2a428e5c',tag:'NewFood',storageId:8};
  const log=(taskId:string,timeSeconds:number,found:boolean)=>{
    const site={id:8,x:10,y:3,world:0,prefab:'Fridge',availableTags:found?['NewFood']:[],acceptedTags:found?['NewFood']:[]};
    return [{taskId,kind:'baseline',start:{...SCOPE,sandbox:false,timeline:{world:0,timeSeconds}}},
      {taskId,kind:'tool-result',method:'oni_query',ok:true,result:{results:[{group:'stock_settings',data:site}]}},
      {taskId,kind:'tool-result',method:'oni_execute',ok:found,result:{actions:[{action:'stock_setting',args:{world:0,x:10,y:3,addTags:['NewFood']}}],
        results:[found?{action:'stock_setting',result:site}:{error:"Tag is not a discovered option in this storage's native filter: NewFood"}]}},
      {taskId,kind:'end',same:true,paused:true}];
  };
  const sources:[any[],any[]]=[log(request.before,1,false),log(request.after,2,true)];
  const value=compareStock(sources,SCOPE,3,request);
  assert.deepEqual(value.before.attempts,['undiscovered']);
  assert.deepEqual(value.after.attempts,['accepted']);
  assert.deepEqual(value.after.last,[true,true]);
  assert.throws(()=>compareStock(sources,SCOPE,1,request));
  assert.throws(()=>compareStock(sources,{...SCOPE,session:'wrong'},3,request));
  assert.throws(()=>compareStock(sources,SCOPE,3,{...request,storageId:7}));
  assert.throws(()=>compareStock(sources,SCOPE,3,{...request,tag:'undeclared name'}));
});

test('人员轨迹只附同世界、同格唯一盆内的同步卫生读数，缺项不补零',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'oni-hygiene-'));
  try{
    const basin={x:5,y:7},request={window:'a01',duplicantId:1,since:80,until:82,basin};
    const machine={query:{group:'machine'},data:{...basin,world:0,found:true,prefabId:'WashBasin',
      inventory:[{prefab:'Water',massKg:123.33333,diseaseCount:0},{prefab:'DirtyWater',massKg:20,diseaseCount:150}]}};
    const write=async(germ:number|undefined,count=1)=>{
      const rows=[80,82].map((gameTimeSeconds,index)=>({...SCOPE,gameTimeSeconds,kind:index?undefined:'start',queries:[
        {query:{group:'status'},data:{...STATE,timeSeconds:gameTimeSeconds,paused:false}},
        {query:{group:'duplicants'},data:{items:[{id:1,world:0,x:5,y:7,breath:95.6,health:100,surfaceGermCount:index?0:germ}]}},
        ...Array(count).fill(machine)
      ]}));
      const end={...SCOPE,gameTimeSeconds:82,kind:'end',paused:true,restoredSpeed:true,ok:true};
      await writeFile(join(folder,'a01.jsonl'),[...rows,end].map(i=>JSON.stringify(i)).join('\n'));
    };
    await write(47);
    const trail=await crewTrail(folder,SCOPE,89,request);
    assert.deepEqual(trail.path[0],[80,5,7,100,95,47,123.333,20,150]);
    assert.equal(trail.path[1][5],0);
    await assert.rejects(crewTrail(folder,SCOPE,89,{...request,basin:{x:6,y:7}}));
    await write(undefined);
    await assert.rejects(crewTrail(folder,SCOPE,89,request));
    await write(47,2);
    await assert.rejects(crewTrail(folder,SCOPE,89,request));
  }finally{await rm(folder,{recursive:true,force:true});}
});

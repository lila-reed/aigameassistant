import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const COLONY = '20261213-MODTEST';
const WORLD = 0;
const MAX_SECONDS = 1500;
const SAMPLE_MS = 1200;
const PAUSE_WAIT_MS = 900;
const TOKEN_FILE = process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt';
const ENDPOINT = new URL('http://127.0.0.1:18741/mcp/');
const RUN = randomUUID();
const DIRECTORY = new URL('../../../.bin/oni_modules/'+RUN+'/',import.meta.url);
const OUTPUT = new URL('observations.jsonl',DIRECTORY);
const PHASE = process.argv[2];
const SECONDS = Number(process.argv[3] ?? 0);
const ROOM_SITES = [[82,121,'Barracks',28],[82,126,'Latrine',24],[106,121,'GreatHall',40],[109,126,'GreatHall',32]];
const MACHINES = [[83,105,'LiquidPump'],[83,110,'LiquidPump'],[92,121,'MineralDeoxidizer'],[102,116,'MineralDeoxidizer'],
  [95,121,'AlgaeHabitat'],[98,116,'AlgaeHabitat'],[105,116,'Compost'],[109,116,'Compost'],[93,126,'FloorLamp']];
const PLOTS = [[98,121],[98,126],[102,125],[104,125],[88,126],[89,126],[94,126],[95,126]];
const FRUIT = 'PrickleFruit';
const WATCH = 'harvest-'+RUN;
const client = new Client({name:'oni-modules-test',version:'0.9.1'});
assert.ok(process.argv.length===2 || (PHASE==='--fruit' && process.argv.length===4 && Number.isInteger(SECONDS)
  && SECONDS>0 && SECONDS<=MAX_SECONDS),'默认只验收布局。--fruit 1..1500 表示获准运行并保存开发档');

/** 本机测试不接受外部 MCP 地址或模型传入动作。 */
async function call(name,args={}) {
  const result=await client.callTool({name,arguments:args});
  if (result.isError) throw Error(JSON.stringify(result.structuredContent ?? result.content));
  return result.structuredContent;
}
/** 每批上限 16 组。单个分组失败也不以缺失值代替。 */
async function query(...queries) {
  const result=await call('oni_query',{queries:queries.map(q=>typeof q==='string'?{group:q}:q)});
  assert.equal(result.ok,true,JSON.stringify(result.results.filter(row=>row.error)));
  return result.results.map(r=>r.data);
}
/** 使用世界全局坐标。 */
function at(group,[x,y]) { return {group,world:WORLD,x,y}; }
/** 固定目标档和活动世界，防止把其他存档当成试验台。 */
function validate(status,settings) {
  assert.equal(settings.colony,COLONY);
  assert.equal(settings.sandbox,true);
  assert.equal(status.activeWorld,WORLD);
  assert.equal(status.duplicants,3);
}
/** 独立检查房间缓存、机器实体和两种农作物，不把设备存在等同于工作。 */
async function checkLayout() {
  const [status,game,...data]=await query('status','difficulty',...ROOM_SITES.map(p=>at('room',p)),...MACHINES.map(p=>at('machine',p)));
  validate(status,game);
  assert.ok(status.paused,'需要先暂停开发档');
  ROOM_SITES.forEach(([, ,type,area],i)=>{
    assert.equal(data[i].roomTypeId,type,JSON.stringify(data[i]));
    assert.equal(data[i].area,area);
  });
  MACHINES.forEach(([, ,name],i)=>assert.equal(data[ROOM_SITES.length+i].prefabId,name));
  const plots=await query(...PLOTS.map(p=>at('farm',p)));
  plots.forEach((plot,i)=>assert.equal(plot.crop,i<4?'BasicPlantFood':FRUIT));
  console.log({cycle:status.cycle,paused:status.paused,rooms:data.slice(0,ROOM_SITES.length).map(r=>[r.roomTypeId,r.area]),
    machines:MACHINES.length,growth:plots.map(p=>p.growthPercent)});
  return status;
}
/** 已确认存档身份后才能运行。 */
async function execute(...actions) {
  const response=await call('oni_execute',{requestId:randomUUID(),actions});
  assert.ok(response.ok);
}
/** 同步采样成熟前后的作物、对应地面产物、设备状态以及暂停条件。 */
async function observe() {
  const [status,game,people,food,algae,dirt,lamp,...plants]=await query('status','difficulty','duplicants',
    {group:'food',limit:200},{group:'world_resources',tag:'Algae'},{group:'world_resources',tag:'Dirt'},
    at('machine',[93,126]),...PLOTS.slice(4).map(p=>at('farm',p)));
  validate(status,game);
  const fruit=food.items.filter(item=>item.prefab===FRUIT && item.world===WORLD && plants.some(p=>p.x===item.x && p.y===item.y));
  const samples=people.items.map(({x,y,chore,health,calories,stress,breath})=>({x,y,chore,health,calories,stress,breath}));
  const result={status,samples,fruit,algae,dirt,lamp:lamp.details,plants};
  await appendFile(OUTPUT,JSON.stringify(result)+'\n');
  return result;
}
/** 给游戏自身也安装截止暂停，失联不依赖测试进程继续轮询。 */
async function verifyHarvest(start) {
  await mkdir(DIRECTORY,{recursive:true});
  console.log('observations',OUTPUT.href);
  const initial=await observe();
  const original=new Set(initial.fruit.map(item=>item.id));
  const grown=new Set(initial.plants.filter(p=>p.grown).map(p=>p.x));
  const harvested=new Set();
  const deadline=start.timeSeconds+SECONDS;
  let watching=false;
  let resumed=false;
  try {
    await call('oni_watch',{id:WATCH,query:{group:'status'},path:'timeSeconds',op:'gte',value:deadline,once:true,action:'pause'});
    watching=true;
    assert.equal(initial.status.paused,true);
    resumed=true;
    await execute({action:'speed',args:{level:3}},{action:'resume'});
    for (let i=0;i<SECONDS+5;i++) {
      await wait(SAMPLE_MS);
      const row=await observe();
      if (row.samples.some(d=>d.health<90 || d.breath<15 || d.stress>55 || d.calories<150000)) throw Error('复制人状态触发提前暂停');
      for (const plant of row.plants) if (plant.grown) grown.add(plant.x);
      for (const item of row.fruit) {
        const plant=row.plants.find(p=>p.x===item.x);
        if (grown.has(item.x) && !original.has(item.id) && item.kcal>0 && plant.growthPercent<1 && !harvested.has(item.x)) {
          harvested.add(item.x);
          console.log('harvest',{x:item.x,y:item.y,kcal:item.kcal,seconds:row.status.timeSeconds});
        }
      }
      if (i%20===0) console.log(Math.round(row.status.timeSeconds),row.plants.map(p=>p.growthPercent),row.algae.amount,row.dirt.amount);
      if (row.status.paused || row.status.timeSeconds>=deadline || harvested.size===row.plants.length) break;
    }
    assert.ok([...harvested].some(x=>x<90) && [...harvested].some(x=>x>93),'需要两组各有同格新果实及收获后生长回落证据');
  } finally {
    await call('oni_pause');
    await wait(PAUSE_WAIT_MS);
    const [end,game]=await query('status','difficulty');
    validate(end,game);
    assert.ok(end.paused);
    if (watching) await call('oni_unwatch',{id:WATCH});
    if (resumed) await execute({action:'speed',args:{level:start.speed}},{action:'save'});
  }
}

await client.connect(new StreamableHTTPClientTransport(ENDPOINT,{
  requestInit:{headers:{'X-ONI-Control':(await readFile(TOKEN_FILE,'utf8')).trim()},redirect:'error'},
}));
try {
  const start=await checkLayout();
  if (PHASE) {
    await verifyHarvest(start);
    await checkLayout();
  }
} finally { await client.close(); }

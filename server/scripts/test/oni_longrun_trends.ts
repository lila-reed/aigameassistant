/** 从已结束的本机监测窗口提取同档同会话的数值证据。 */
import { open, readdir } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { z } from 'zod';

/** 身份来自本次已核验的生存档。 */
export interface TrendScope {
  /** 不随菜单读档而变的原生档号。 */
  saveId: string;
  /** 本次载入的随机编号，切档或回退禁止复用。 */
  session: string;
  /** 模拟中的当前世界。 */
  world: number;
}

const MAX_TAIL_BYTES = 384 * 1024;
const MAX_FILES = 12;
const MAX_POINTS = 6;
const STAMP = z.object({saveId:z.string(),session:z.string(),world:z.int(),gameTimeSeconds:z.number().nonnegative()});
const END = STAMP.extend({kind:z.literal('end'),ok:z.literal(true),paused:z.literal(true),restoredSpeed:z.literal(true)});
const SAMPLE = STAMP.extend({queries:z.array(z.object({query:z.object({group:z.string()}),data:z.unknown()}))});
const STATUS = z.object({paused:z.literal(true),sandboxEnabled:z.literal(false),inventoryReady:z.literal(true),
  activeWorld:z.int(),timeSeconds:z.number(),duplicants:z.int().positive()});
const FOOD = z.object({truncated:z.literal(false),kcalByWorld:z.record(z.string(),z.number().nonnegative())});

/** 只接收窗口、时间及原生编号，禁止外部传入路径或证据内容。 */
const SPAN={window:z.string().regex(/^a[0-9]{2,6}$/),since:z.number().nonnegative(),until:z.number().nonnegative()};
/** 采样窗口由宿主定位，透传给助手和管理员的筛选条件必须是原生标识。 */
const NATIVE_TAG=z.string().regex(/^[a-z0-9_]{1,80}$/i);
export const METER_TRACE=z.strictObject({
  window:SPAN.window, elements:z.array(NATIVE_TAG).min(1).max(5),
});
const METER=z.object({generation:NATIVE_TAG,installed:z.literal(true),actualCounters:z.array(z.object({
  world:z.int(),buildingId:z.int(),prefab:NATIVE_TAG,flow:z.enum(['actual_input','actual_output','actual_breathing_consumption']),
  element:NATIVE_TAG,actualSinceResetKg:z.number().nonnegative(),
}))});
const MAX_METER_GAP_SECONDS=10;
/** 只使用同档同代际完整窗口的累计表差分。新增计量点从首次观测开始，不用速率或期末读数代替差分。 */
export async function meterTrace(root:string,scope:TrendScope,now:number,request:z.infer<typeof METER_TRACE>) {
  const {window,elements}=METER_TRACE.parse(request);
  const rows=createInterface({input:createReadStream(join(root,window+'.jsonl')),crlfDelay:Infinity});
  const counters=new Map<string,number>();
  const totals=new Map<string,number>();
  const late=new Set<string>();
  let start:number|undefined, last:number|undefined, generation:string|undefined, samples=0, ended=false;
  for await(const line of rows) {
    if(!line.trim())continue;
    const row=JSON.parse(line);
    const stamp=STAMP.parse(row);
    const t=stamp.gameTimeSeconds;
    if(ended||stamp.saveId!==scope.saveId||stamp.session!==scope.session||stamp.world!==scope.world||
      t>now||last!==undefined&&(t<last||t-last>MAX_METER_GAP_SECONDS))throw Error('计量时间线不匹配或间隔过大');
    if(row.kind==='end') {
      END.parse(row);
      if(t!==last||row.samples!==samples-1)throw Error('计量终点不匹配');
      ended=true;
      continue;
    }
    const data=SAMPLE.parse(row);
    const meters=data.queries.filter(q=>q.query.group==='production_meter');
    if(meters.length!==1)throw Error('计量表缺失或重复');
    const m=METER.parse(meters[0].data);
    generation??=m.generation;
    if(m.generation!==generation)throw Error('计量代际变化');
    const seen=new Set<string>();
    for(const c of m.actualCounters) {
      if(c.world!==scope.world||!elements.includes(c.element))continue;
      const label=[c.prefab,c.flow,c.element].join('/');
      const key=c.buildingId+'/'+label;
      const before=counters.get(key);
      if(seen.has(key)||before!==undefined&&c.actualSinceResetKg<before)throw Error('计量重复或回退');
      if(before===undefined&&samples)late.add(label);
      seen.add(key);
      const delta=c.actualSinceResetKg-(before??c.actualSinceResetKg);
      totals.set(label,(totals.get(label)??0)+delta);
      counters.set(key,c.actualSinceResetKg);
    }
    if(seen.size!==counters.size)throw Error('计量点消失');
    start??=t;
    last=t;
    samples++;
  }
  if(!ended||start===undefined||last===undefined||start>=last||!totals.size)throw Error('缺少完整计量区间');
  const kg=Object.fromEntries([...totals].map(([label,v])=>[label,Number(v.toFixed(5))]));
  return {window,start,last,samples,kg,partial:[...late],
    meaning:'设备/流向/元素的实测差量 kg，output 已是产物，禁止二次折算。partial 仅从首次出现计，缺项未知。'};
}
export const TRAIL=z.union([
  z.strictObject({...SPAN,duplicantId:z.int().positive(),basin:z.strictObject({x:z.int().nonnegative(),y:z.int().nonnegative()}).optional()}),
  z.strictObject({...SPAN,itemId:z.int().positive()}),
]).refine(v=>v.since<v.until&&v.until-v.since<=90);
const MEMBER=z.object({id:z.int(),world:z.int(),x:z.int(),y:z.int(),health:z.number(),breath:z.number(),
  surfaceGermCount:z.int().nonnegative().optional()});
const BASIN=z.object({world:z.int(),x:z.int(),y:z.int(),found:z.literal(true),prefabId:z.literal('WashBasin'),
  inventory:z.array(z.object({prefab:z.enum(['Water','DirtyWater']),massKg:z.number().nonnegative(),diseaseCount:z.int().nonnegative()}))});
const STACK=z.object({id:z.int().positive(),world:z.int(),x:z.int(),y:z.int(),prefab:z.string().regex(/^[a-zA-Z0-9_]{1,80}$/),
  location:z.enum(['ground','storage','carried']),storageOwner:z.string().regex(/^[a-zA-Z0-9_]{1,80}$/).nullable(),
  massKg:z.number().nonnegative(),disease:z.object({germCount:z.int().nonnegative()})});

/** 宿主通过两个已结束的任务核对过滤变更，禁止传入自述、路径和自由文本。 */
export const STOCK_TRACE=z.strictObject({before:z.uuid(),after:z.uuid(),storageId:z.int().positive(),
  tag:z.string().regex(/^[a-zA-Z0-9_]{1,80}$/)});

/** 比较同会话设备原生可选和已收标签，并明确区分请求、失败与回读。 */
export function compareStock(logs:[any[],any[]],scope:TrendScope,now:number,request:z.infer<typeof STOCK_TRACE>){
  const {storageId,tag}=STOCK_TRACE.parse(request);
  const world=scope.world;
  const snapshot=z.object({id:z.literal(storageId),world:z.literal(world),x:z.int(),y:z.int(),
    prefab:z.string().regex(/^[a-zA-Z0-9_]{1,80}$/),availableTags:z.array(z.string()),acceptedTags:z.array(z.string())});
  const describe=(log:any[],task:string)=>{
    const start=log.find(v=>v.kind==='baseline')?.start;
    const time=start?.timeline?.timeSeconds;
    if(log.some(v=>v.taskId!==task)||start?.saveId!==scope.saveId||start.session!==scope.session||
      start.timeline?.world!==world||!Number.isFinite(time)||time>now||start.sandbox!==false||
      !log.some(v=>v.kind==='end'&&v.paused&&v.same))throw Error('过滤证据时间线不匹配');
    const probes=log.filter(v=>v.kind==='tool-result'&&v.method==='oni_query'&&v.ok)
      .flatMap(v=>v.result.results??[]).filter(r=>!r.error);
    const views=probes.filter(r=>r.group==='stock_settings').map(r=>snapshot.safeParse(r.data).data).filter(v=>!!v);
    const site=views.at(0);
    if(!site||views.some(v=>v.x!==site.x||v.y!==site.y||v.prefab!==site.prefab))throw Error('缺少同一储存设备的原生回读');
    const attempts=log.filter(v=>v.kind==='tool-result'&&v.method==='oni_execute').flatMap(v=>{
      const {actions,results}=v.result;
      if(!Array.isArray(actions)||!Array.isArray(results))return [];
      return actions.flatMap(({action,args},i)=>{
        if(action!=='stock_setting'||args?.world!==world||args.x!==site.x||args.y!==site.y||
          (args.id!==undefined&&args.id!==storageId)||!Array.isArray(args.addTags)||!args.addTags.includes(tag))return [];
        const row=results[i];
        if(row?.error==="Tag is not a discovered option in this storage's native filter: "+tag)return ['undiscovered'];
        if(row?.action==='stock_setting'&&snapshot.safeParse(row.result).data?.acceptedTags.includes(tag))return ['accepted'];
        return ['unconfirmed'];
      });
    });
    const visibleProduct=probes.filter(r=>r.group==='food_access'||r.group==='pickup_stacks')
      .some(r=>r.data?.items?.some((v:any)=>v.world===world&&v.prefab===tag&&Number.isFinite(v.massKg)&&v.massKg>0));
    const states=views.map(v=>[v.availableTags.includes(tag),v.acceptedTags.includes(tag)]);
    return {time,x:site.x,y:site.y,prefab:site.prefab,first:states[0],last:states.at(-1),attempts:attempts.slice(0,3),visibleProduct};
  };
  const before=describe(logs[0],request.before),after=describe(logs[1],request.after);
  if(before.time>=after.time||before.x!==after.x||before.y!==after.y||before.prefab!==after.prefab)
    throw Error('过滤设施或观测先后不匹配');
  return {tag,before,after,meaning:'同一设备查询首末[可选,已勾选]，attempts为加标签回执，visibleProduct只表示查询中见到实物，不断言首次发现时间及原因'};
}

/** 仅从已核验时间线的逐对查询提取原生开工前证据，不采纳模型描述。 */
export function siteProbes(log:unknown[],world:number,box:{x:number;y:number;width:number;height:number}) {
  const point=z.object({x:z.int(),y:z.int(),world:z.literal(world)});
  const target=point.extend({group:z.literal('build_check'),prefab:z.string().regex(/^[a-z0-9_]+$/i)});
  const access=point.extend({group:z.literal('navigation')});
  const check=z.object({allowed:z.boolean(),reachable:z.boolean(),wouldDig:z.boolean()});
  const seen=new Set<string>();
  const sites:Array<{x:number;y:number;prefab:string;allowed:boolean;reachable:boolean;wouldDig:boolean}>=[];
  const paths:Array<{x:number;y:number;reachableCount:number;total:number}>=[];
  const events=log.filter(row=>z.object({kind:z.enum(['tool-call','tool-result'])}).safeParse(row).success);
  for(let i=0;i<events.length;i++){
    if(z.object({method:z.literal('oni_execute')}).safeParse(events[i]).success)break;
    const call=z.object({kind:z.literal('tool-call'),method:z.literal('oni_query'),arguments:z.object({queries:z.array(z.unknown())})}).safeParse(events[i]);
    const answer=z.object({kind:z.literal('tool-result'),method:z.literal('oni_query'),ok:z.literal(true),
      result:z.object({results:z.array(z.object({group:z.string(),data:z.unknown()}))})}).safeParse(events[i+1]);
    if(!call.success||!answer.success||call.data.arguments.queries.length!==answer.data.result.results.length)continue;
    for(const [index,q] of call.data.arguments.queries.entries()){
      const loc=z.union([target,access]).safeParse(q);
      if(!loc.success)continue;
      const {x,y,group}=loc.data;
      const row=answer.data.result.results[index];
      if(row.group!==group||x<box.x||y<box.y||x>=box.x+box.width||y>=box.y+box.height)continue;
      const key=JSON.stringify(loc.data);
      if(seen.has(key))continue;
      if(loc.data.group==='build_check'&&sites.length<2){
        const result=check.safeParse(row.data);
        if(!result.success)continue;
        sites.push({x,y,prefab:loc.data.prefab,...result.data});
      }else if(group==='navigation'&&paths.length<2){
        const path=pathProbe(row.data,world,x,y);
        if(!path)continue;
        paths.push(path);
      }
      seen.add(key);
    }
  }
  return {sites,paths};
}

/** 原生站位导航须完整、人物唯一且与目标格吻合。 */
export function pathProbe(data:unknown,world:number,x:number,y:number){
  const parsed=z.object({world:z.literal(world),x:z.literal(x),y:z.literal(y),total:z.int().positive(),
    items:z.array(z.object({id:z.int().positive(),reachable:z.boolean()}))}).safeParse(data);
  if(!parsed.success)return;
  const {items,total}=parsed.data;
  if(items.length!==total||new Set(items.map(i=>i.id)).size!==total)return;
  return {x,y,reachableCount:items.filter(i=>i.reachable).length,total};
}

/** 以同一存档和会话的完整采样核实人员或物资轨迹。没有记录的中间格不作插值。 */
export async function crewTrail(root:string,scope:TrendScope,now:number,request:z.infer<typeof TRAIL>){
  const selection=TRAIL.parse(request);
  const {window,since,until}=selection;
  const file=createReadStream(join(root,window+'.jsonl'),{encoding:'utf8'});
  const path:number[][]=[];
  const stacks:(number|string|null)[][]=[];
  let prefab:string|undefined;
  let last=-1,started=false,ended=false;
  try{
    for await(const line of createInterface({input:file,crlfDelay:Infinity})){
      const raw=JSON.parse(line);
      const {saveId,session,world,gameTimeSeconds:t}=STAMP.parse(raw);
      if(ended||saveId!==scope.saveId||session!==scope.session||world!==scope.world||t>now||t<last)
        throw Error('轨迹不属于当前时间线');
      if(raw.kind==='end'){
        END.parse(raw);
        if(!started||last!==t||t<until)throw Error('未覆盖请求的轨迹');
        ended=true;
        continue;
      }
      if(!started&&(raw.kind!=='start'||t>since)||started&&raw.kind==='start')throw Error('轨迹开头不完整或重复');
      started=true;
      last=t;
      if(t<since||t>until)continue;
      const {queries}=SAMPLE.parse(raw);
      const state=STATUS.omit({paused:true}).parse(queries.find(i=>i.query.group==='status')?.data);
      if(state.activeWorld!==world||state.timeSeconds!==t)throw Error('轨迹时刻或世界不匹配');
      if('itemId' in selection){
        const samples=queries.filter(i=>i.query.group==='pickup_stacks');
        if(samples.length!==1||stacks.length>=16)throw Error('物资轨迹须来自单组完整查询，至多16点');
        const page=z.object({world:z.literal(world),offset:z.literal(0),total:z.int(),items:z.array(STACK)}).parse(samples[0].data);
        const selected=page.items.filter(v=>v.id===selection.itemId&&v.world===world);
        if(page.items.length!==page.total||selected.length!==1)throw Error('缺少指定物资或清单不完整');
        const stack=selected[0];
        if(prefab&&stack.prefab!==prefab)throw Error('物资类型发生变化');
        prefab=stack.prefab;
        stacks.push([Number(t.toFixed(3)),stack.x,stack.y,stack.location,stack.storageOwner,stack.massKg,stack.disease.germCount]);
        continue;
      }
      const crew=z.object({items:z.array(MEMBER)}).parse(queries.find(i=>i.query.group==='duplicants')?.data);
      const picked=crew.items.filter(i=>i.id===selection.duplicantId&&i.world===world);
      if(picked.length!==1||path.length>=18)throw Error('轨迹人员不唯一或采样数过多');
      const {x,y,health,breath,surfaceGermCount}=picked[0];
      const point=[Number(t.toFixed(3)),x,y,health,Math.floor(breath)];
      if(selection.basin){
        const target=selection.basin;
        const matching=queries.filter(q=>q.query.group==='machine').map(q=>BASIN.safeParse(q.data).data)
          .filter(b=>b?.world===world&&b.x===target.x&&b.y===target.y);
        const basin=matching[0];
        if(surfaceGermCount===undefined||!basin||matching.length!==1)throw Error('缺少同步表面病菌数或唯一洗手盆库存');
        const water=basin.inventory.filter(i=>i.prefab==='Water'),dirty=basin.inventory.filter(i=>i.prefab==='DirtyWater');
        const mass=(a:typeof water)=>Number(a.reduce((n,i)=>n+i.massKg,0).toFixed(3));
        point.push(surfaceGermCount,mass(water),mass(dirty),dirty.reduce((n,i)=>n+i.diseaseCount,0));
      }
      path.push(point);
    }
  }finally{file.destroy();}
  if(!ended||Math.max(stacks.length,path.length)<2)throw Error('轨迹样本不足');
  if('itemId' in selection)return {window,itemId:selection.itemId,prefab,
    columns:'模拟秒,x,y,位置类别,持有者类别,kg,病菌数。只说明同一物资实例的离散观测。',path:stacks};
  if(selection.basin)return {window,duplicantId:selection.duplicantId,basin:selection.basin,
    columns:'模拟秒,x,y,健康,呼吸,表面病菌数,盆中水kg,盆中污水kg,污水病菌数。同期离散读数，不推断采样间的行为或唯一病菌来源。',path};
  return {window,duplicantId:selection.duplicantId,columns:'模拟秒,x,y,健康,呼吸。离散采样，不推断两点之间经过的具体格。',path};
}

/** 末条暂停回执和末次完整采样须同步，不能混用数据截断、故障或新分支的记录。 */
export function foodPoint(tail:string,scope:TrendScope,now:number) {
  try {
    const lines=tail.trimEnd().split('\n');
    const end=END.parse(JSON.parse(lines.at(-1)??''));
    const row=SAMPLE.parse(JSON.parse(lines.at(-2)??''));
    if ([end,row].some(i=>i.saveId!==scope.saveId||i.session!==scope.session||i.world!==scope.world)||
        row.gameTimeSeconds!==end.gameTimeSeconds||end.gameTimeSeconds>now) return;
    const lookup=(key:string)=>row.queries.find(i=>i.query.group===key)?.data;
    const state=STATUS.parse(lookup('status'));
    const food=FOOD.parse(lookup('food'));
    if(state.activeWorld!==scope.world||state.timeSeconds!==end.gameTimeSeconds) return;
    const kcal=food.kcalByWorld[scope.world];
    if(kcal===undefined) return;
    return [state.timeSeconds,state.duplicants,Math.floor(kcal)] as const;
  } catch { return; }
}

/** 仅输出模拟秒、人数、热量。绝不拼入自由文本、历史动作或来自其他任务的模型指令。 */
export async function recentFoodPoints(root:string,scope:TrendScope,now:number) {
  const names=(await readdir(root)).filter(n=>/^a[0-9]+\.jsonl$/.test(n))
    .sort((a,b)=>Number(b.slice(1,-6))-Number(a.slice(1,-6))).slice(0,MAX_FILES);
  const points=new Map<number,readonly number[]>();
  for(const name of names){
    const fd=await open(join(root,name),'r');
    try{
      const length=(await fd.stat()).size;
      const size=Math.min(MAX_TAIL_BYTES,length);
      const bytes=Buffer.alloc(size);
      const result=await fd.read(bytes,0,size,length-size);
      const point=foodPoint(bytes.toString('utf8',0,result.bytesRead),scope,now);
      if(point) points.set(point[0],point);
    } finally{ await fd.close(); }
    if(points.size>=MAX_POINTS) break;
  }
  return [...points.values()].sort((a,b)=>a[0]-b[0]);
}

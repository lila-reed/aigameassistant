import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectedMasks, repairSpan, repairWire } from '../ai_game_helper/lila_oni_mcp/wire_repair.js';

const PROMPT='世界0，请修复(4,5)至(4,4)的电线断线';
const SPAN={world:0,x:4,y:5,x2:4,y2:4};
const ACCEPT=async()=>({repair:true,reason:'相向断开'});

/** 快速规划的前提是授权和坐标范围均明确。 */
test('单段接线排除咨询、禁止、多段、斜线及未指定世界',()=>{
  assert.deepEqual(repairSpan(PROMPT),SPAN);
  for (const text of [PROMPT+'，如何操作',PROMPT.replace('请','不要'),PROMPT+'，(5,5)到(5,4)',
    PROMPT.replace('世界0',''),PROMPT.replace('(4,4)','(5,4)'),PROMPT+'，世界1也要'])
    assert.equal(repairSpan(text),undefined,text);
});

test('相向位与当前掩码合并，正反方向都保留第三条支路',()=>{
  assert.deepEqual(connectedMasks(SPAN,3,10),[11,14]);
  assert.deepEqual(connectedMasks({...SPAN,x2:3,y2:5},12,8),[13,10]);
  assert.throws(()=>connectedMasks({...SPAN,y2:2},0,0));
});

/** 模拟暂停时的双端 Wire 和电路，保留不属于本次修理的分支。 */
function fixture(change=false,stale=false) {
  let reads=0,writes=0;
  /** 每个提交只能修复指定的一条线路。 */
  async function call(method:string,args:Record<string,unknown>) {
    if (method==='oni_execute') {
      assert.deepEqual(args.actions,[{action:'connect',args:{...SPAN,layer:'Wire',connected:true}}]);
      writes++;
      return {ok:true};
    }
    assert.equal(method,'oni_query');
    reads++;
    const connected=writes && !stale;
    const layers=[5,4].map((y,index)=>({items:[{world:0,x:4,y,visible:true,layers:{
      Wire:{prefab:'Wire',id:index+(change?reads:0),connections:(index?2:1)|(connected?(index?4:8):0)},
    }}]}));
    const data=[{paused:true},{colony:'demo'},...layers,...reads===1?[{joules:1},{found:false},{joules:0},{found:true}]:[]];
    return {ok:true,results:data.map(value=>({data:value}))};
  }
  return {call,count:()=>writes};
}

test('模型确认后仅接通原有线路并回读双端，未验证运行不报供电恢复',async()=>{
  const f=fixture();
  assert.match(await repairWire(SPAN,ACCEPT,f.call),/1\/2 → 9\/6.*仍暂停/);
  assert.equal(f.count(),1);
  const stale=fixture(false,true);
  assert.match(await repairWire(SPAN,ACCEPT,stale.call),/回读受阻/);
  assert.equal(stale.count(),1);
});

test('决策期间实体变化、模型拒绝或越权添加参数均不写入',async()=>{
  const changed=fixture(true);
  assert.match(await repairWire(SPAN,ACCEPT,changed.call),/已变化/);
  assert.equal(changed.count(),0);
  const f=fixture();
  assert.match(await repairWire(SPAN,async()=>({repair:false,reason:'不确定'}),f.call),/未执行/);
  await assert.rejects(repairWire(SPAN,async()=>({repair:true,reason:'执行',x:3}),f.call));
  assert.equal(f.count(),0);
});

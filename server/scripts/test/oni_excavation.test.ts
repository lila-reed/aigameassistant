import assert from 'node:assert/strict';
import {test} from 'node:test';
import {excavationFootprintKey,excavationPoints,excavationQueries,excavationRisks} from '../ai_game_helper/lila_oni_mcp/excavation.js';

const LADDER={action:'build',args:{prefab:'Ladder',x:110,y:228}};
const NATURAL={data:{wouldDig:true}};
test('直接开挖也应保护悬挂设备和落地设备的外部支撑',()=>{
  const points=excavationPoints([{action:'dig_area',args:{x:134,y:219,width:3,height:1}}],[],new Map());
  const rows=[tile(219,'Cuprite',134),{...tile(219,'Cuprite',135),supportsBuilding:'CeilingLight'},
    {...tile(219,'Cuprite',136),supportsBuilding:'WaterPurifier'}];
  assert.deepEqual(excavationRisks(points,rows,0).map(r=>r.x),[135,136]);
});
const OFFSETS=new Map([[excavationFootprintKey('Ladder','Neutral'),[{x:0,y:0}]]]);
/** 复现正式档北侧水库，仅模拟已见地形。 */
function tile(y:number,element:string,x=110) {
  return {world:0,visible:true,x,y,element,state:element==='Water'?'Liquid':'Solid',massKg:1000};
}
test('梯子自动开挖不能抽走水库下方落沙的唯一支撑，保留一层砂岩可绕行',()=>{
  const points=excavationPoints([LADDER],[NATURAL],OFFSETS);
  const cells=[tile(227,'Algae'),tile(228,'SandStone'),tile(229,'Sand'),tile(230,'Water')];
  assert.match(excavationRisks(points,cells,0)[0].reason,/Water.*110,230/);
  assert.equal(excavationRisks(points,cells.map(c=>({...c,state:c.element==='Water'?'6':'7'})),0).length,1);
  assert.deepEqual(excavationRisks([{x:110,y:227}],cells,0),[]);
  assert.equal(excavationRisks([{x:110,y:227},...points],cells,0).length,2);
  assert.equal(excavationPoints([LADDER],[{data:{wouldDig:false}}],OFFSETS).length,0);
});
test('批量开挖和跨格设备要检查侧向水口及视野，不把其他世界的物质算在本世界',()=>{
  const cells=[tile(228,'SandStone'),tile(228,'Water',111)];
  assert.equal(excavationRisks([{x:110,y:228}],cells,0).length,1);
  assert.deepEqual(excavationRisks([{x:110,y:228}],[cells[0],{...cells[1],world:1}],0),[]);
  assert.equal(excavationRisks([{x:110,y:228}],[{...cells[0],visible:false}],0).length,1);
  const points=excavationPoints([{action:'dig_area',args:{x:90,y:227,width:24,height:2}},LADDER],
    [NATURAL],new Map([[excavationFootprintKey('Ladder','Neutral'),[{x:0,y:0},{x:0,y:1}]]]));
  assert.equal(points.length,49);
  const queries=excavationQueries(points,0,636,404);
  assert.ok(queries.every(q=>q.width*q.height<=256));
  assert.ok(queries.some(q=>q.x<=110&&q.x+q.width>110&&q.y<=227&&q.y+q.height>230));
  assert.throws(()=>excavationPoints([LADDER],[NATURAL],new Map()));
  assert.throws(()=>excavationPoints([{action:'dig_area',args:{x:1,y:2,width:10000000}}],[],OFFSETS));
});

test('自动开挖占地按原生朝向键读取，旋转 footprint 不会误用默认偏移',()=>{
  const oriented={action:'build',args:{prefab:'GasConduitBridge',x:20,y:30,orientation:'R90'}};
  const offsets=new Map([[excavationFootprintKey('GasConduitBridge','R90'),[{x:0,y:0},{x:0,y:-1},{x:0,y:-2}]]]);
  assert.deepEqual(excavationPoints([oriented],[NATURAL],offsets),[{x:20,y:30},{x:20,y:29},{x:20,y:28}]);
  assert.throws(()=>excavationPoints([oriented],[NATURAL],new Map([
    [excavationFootprintKey('GasConduitBridge','Neutral'),[{x:0,y:0},{x:1,y:0},{x:2,y:0}]]
  ])));
});

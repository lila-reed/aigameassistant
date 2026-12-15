import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProject, candidates } from '../ai_game_helper/lila_oni_mcp/project.js';

/** 小型地形，左侧三格铜矿，右侧两格可建设。 */
function terrain() {
  return { world: 0, origin: {x:5,y:5}, leftX:0, buildings:{'5,5':'Headquarters'},
    rows: ['7 ##C..B..#','6 ##R..B..#','5 ##R..B..#','4 RRRR====R'] };
}

test('只推荐能在真实地形打通的矿层，不把迷雾当作通路', () => {
  const map = terrain();
  const sites = candidates(map,false,true);
  assert.ok(sites.some(item => item.x === 6 && item.y === 5));
  assert.deepEqual(sites[0].excavation,[2,5,1,3]);
  map.rows[0] = '7 ##?..B..#';
  assert.deepEqual(candidates(map,false,true),[]);
});

test('拒绝编号越界的方案，无法从候选外下单', async () => {
  const result = await buildProject('建造研究站',false,async () => ({ choice:999, reason:'不施工' }),async (method,args) => {
    assert.equal(method,'oni_query');
    return {results:(args.queries as {group:string}[]).map(q => ({
      data:q.group === 'survey' ? terrain() : q.group === 'world_resources' ? {amount:0} : {allowed:true,choices:[['Cuprite']]},
    }))};
  });
  assert.match(result,/未新增/);
});

test('泵先完工时从实测坐标找到漏建的梯子，只等待未完工格，再核查取水量', async () => {
  const map = { ...terrain(), buildings: {'8,2':'LiquidPumpingStation','6,2':'Ladder','6,3':'Ladder*','6,4':'Ladder'} };
  let completed = false;
  const result = await buildProject('继续完成手压泵，允许推进模拟',true,async () => ({choice:0,reason:'接通'}),async (method,args) => {
    if (method === 'oni_work') {
      assert.equal(completed,false);
      assert.deepEqual([args.x,args.y,args.prefab],[6,3,'Ladder']);
      completed = true;
      map.buildings['6,3'] = 'Ladder';
      return {paused:true};
    }
    assert.equal(method,'oni_query');
    return {results:(args.queries as {group:string}[]).map(q => ({
      data:q.group === 'survey' ? map : q.group === 'world_resources' ? {amount:0} :
        {prefab:'LiquidPumpingStation',complete:true,waterKg:10,reachable:true},
    }))};
  });
  assert.equal(completed,true);
  assert.match(result,/可取水 10 kg.*整列梯子已完工/);
});

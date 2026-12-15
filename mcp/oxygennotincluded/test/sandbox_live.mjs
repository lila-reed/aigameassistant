import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const TARGET = process.env.ONI_SANDBOX_PAIR;
const ENDPOINT = new URL('http://127.0.0.1:18741/mcp/');
const TOKEN = process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt';
const DELAY_MS = 300;
const OXYGEN = {element:'Oxygen',massKg:1.8,temperatureK:296};

/** 显式指定开发档内两个相邻测试空格。脚本不会启动游戏、切换模式或清空已有设施。 */
test('沙盒实机工具、会话保护与普通施工隔离', {skip:!TARGET}, async () => {
  assert.match(TARGET,/^\d+,\d+,\d+$/);
  const [world,x,y] = TARGET.split(',').map(Number);
  const client = new Client({name:'oni-sandbox-test',version:'0.8.0'});
  await client.connect(new StreamableHTTPClientTransport(ENDPOINT,{
    requestInit:{headers:{'X-ONI-Control':(await readFile(TOKEN,'utf8')).trim()},redirect:'error'},
  }));

  /** 原始工具回执，拒绝静默吞掉错误。 */
  async function call(name,args={}) {
    const reply = await client.callTool({name,arguments:args});
    if (reply.isError) throw new Error(JSON.stringify(reply.structuredContent));
    return reply.structuredContent;
  }
  /** 读取分组。 */
  async function read(group,args={}) {
    const response = await call('oni_query',{queries:[{group,...args}]});
    return response.results[0].data;
  }
  /** 从对象层核对已生成的实际对象。 */
  async function layers() {
    return (await read('layers',{x,y,width:2})).items.map(row=>row.layers);
  }
  const point = {world,x,y};
  try {
    const {writable,session,world:active} = await read('sandbox');
    assert.equal(writable,true);
    assert.equal(world,active);
    assert.match(session,/^[a-f0-9]{32}$/);
    assert.deepEqual(await layers(),[{},{}]);
    const initial = (await read('cells',{x,y,width:2})).items;
    assert.ok(initial.every(c=>c.world===world && c.visible && c.element==='Oxygen' && !c.diseaseCount));
    /** 每次动作独立发送，给模拟和对象销毁留出渲染帧。 */
    async function act(action,args={}) {
      const data = await call('oni_execute',{requestId:randomUUID(),actions:[{
        action,args:{...point,...(action.startsWith('sandbox_') ? {session} : {}),...args},
      }]});
      await wait(DELAY_MS);
      return data.results[0].result;
    }

    await assert.rejects(act('sandbox_heat',{session:'expired',deltaK:1}),/session changed/);
    await assert.rejects(act('sandbox_story',{storyId:'FossilHunt'}),/allowSimulation/);
    await assert.rejects(act('sandbox_spawn_entity',{prefab:'Headquarters'}),/allowlist/);
    await assert.rejects(act('sandbox_paint',{...OXYGEN,width:257}),/width/);
    await assert.rejects(act('sandbox_enable'),/Unknown/);
    assert.equal((await act('sandbox_paint',{...OXYGEN,width:2})).accepted,2);
    assert.equal((await act('sandbox_flood',{...OXYGEN,width:2,massKg:1.7})).accepted,2);
    assert.equal((await act('sandbox_sprinkle',{...OXYGEN,width:2,density:1,seed:9})).accepted,2);
    await act('sandbox_heat',{deltaK:2});
    assert.equal((await read('sandbox_sample',point)).temperatureK,298);
    await act('sandbox_debris',{element:'Cuprite',massKg:10});
    assert.equal((await layers())[0].Pickupables.prefab,'Cuprite');
    await act('sandbox_clear');
    assert.deepEqual(await layers(),[{},{}]);
    const choices = await read('sandbox_entities',{search:'Hatch'});
    assert.ok(choices.items.some(row=>row.prefab==='Hatch'));
    await act('sandbox_spawn_entity',{prefab:'Hatch'});
    assert.equal((await layers())[0].Pickupables.prefab,'Hatch');
    assert.equal((await act('sandbox_remove_critter')).affected,1);
    await act('sandbox_destroy');
    assert.equal((await read('sandbox_sample',point)).element,'Vacuum');
    for (const cell of initial) await act('sandbox_paint',{...OXYGEN,x:cell.x,massKg:cell.massKg,temperatureK:cell.temperatureK});
    for (const pos of [x,x+1]) await act('sandbox_build',{x:pos,prefab:'Wire',materials:['Cuprite']});
    for (const connected of [true,false]) {
      await act('sandbox_connect',{x2:x+1,y2:y,layer:'Wire',connected});
      assert.deepEqual((await layers()).map(c=>c.Wire.connections),connected?[2,1]:[0,0]);
    }
    for (const pos of [x,x+1]) await act('sandbox_remove',{x:pos,layer:'Wire'});
    const ladder = {prefab:'Ladder',materials:['SandStone']};
    await act('sandbox_build',ladder);
    assert.equal((await read('facility',point)).complete,true);
    await act('sandbox_remove');
    if ((await read('world_resources',{tag:'SandStone'})).amount >= 100) {
      await act('build',ladder);
      assert.equal((await layers())[0].Building.prefab,'LadderUnderConstruction');
      await act('cancel_build',{layer:'Building'});
    }
    assert.deepEqual(await layers(),[{},{}]);
  } finally {
    try {
      await call('oni_pause');
      await wait(DELAY_MS*3);
      assert.equal((await read('status')).paused,true);
    } finally { await client.close(); }
  }
});

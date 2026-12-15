import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const ENABLE = process.env.ONI_REPAIR_COLONY;
const MODEL = 'gpt-6-luna';
const TARGET = {x:93,y:126,world:0};
const LEFT = {...TARGET,x:92};
const TIMEOUT_MS = 105_000;

/** 仅在已准备的测试存档断电场景运行。模型只能修复一对已建普通电线，不能自行制造故障。 */
test('普通 Agent 诊断种植灯断电并修复，仅检查接线回读', {skip:!ACCOUNT || !ENABLE}, async()=>{
  const client = new OniTransport();
  const usage = new OniUsage();
  const directory = join('.bin','oni_modules',randomUUID());
  await mkdir(directory,{recursive:true});
  console.log(directory);
  /** 依靠连接位核实电路是否已接通，连接位和实际运行分别验收。 */
  async function inspect() {
    const result = await client.call('oni_query',{queries:[
      {group:'difficulty'}, {group:'layers',x:LEFT.x,y:LEFT.y,width:2}, {group:'machine',...TARGET},
    ]});
    assert.ok(result.ok);
    const [game,wires,lamp] = (result.data as {results:{data:any}[]}).results.map(row=>row.data);
    assert.equal(game.colony,ENABLE);
    assert.equal(lamp.prefabId,'FloorLamp');
    return {powered:lamp.details.powered,bits:wires.items.map((r:any)=>r.layers.Wire.connections)};
  }
  let writes=0;
  assert.equal((await client.status()).paused,true);
  try {
    const before = await inspect();
    assert.equal(before.powered,false);
    assert.equal(before.bits[0]&2,0);
    assert.equal(before.bits[1]&1,0);
    const answer=await runOniTask({
      control:true,signal:AbortSignal.timeout(TIMEOUT_MS),usage,
      prompt:'世界0的刺花种植灯(93,126)不亮。检查灯、电源和(92,126)到(93,126)间的电线，若相邻两段已经建好但连接断开，仅修复这处断线。保持暂停，复查两端连接位，说明还需运行验证什么。不要操作其他设施。',
      runtime:async()=>createCodexRuntime({accountId:ACCOUNT!,model:MODEL}),
      transport:{
        status: signal=>client.status(signal),
        async call(method,args,signal) {
          if (method==='oni_execute') {
            const items=args.actions;
            assert.ok(Array.isArray(items) && items.length===1 && writes===0);
            const [{action,args:pair}]=items;
            assert.equal(action,'connect');
            assert.equal(pair.world,0);
            assert.equal(pair.layer,'Wire');
            assert.equal(pair.connected,true);
            assert.equal(pair.y,TARGET.y);
            assert.equal(pair.y2,TARGET.y);
            assert.deepEqual([pair.x,pair.x2].sort(),[LEFT.x,TARGET.x]);
            writes++;
          } else assert.ok(['oni_query','oni_catalog','oni_get_status'].includes(method));
          return client.call(method,args,signal);
        },
      },
      emit:e=>{if(e.kind==='call'||e.kind==='error')console.log(e.title,e.detail?.slice(0,320));},
      record:entry=>appendFile(join(directory,'agent.jsonl'),JSON.stringify(entry)+'\n'),
    });
    console.log(answer,usage.snapshot());
    await appendFile(join(directory,'agent.jsonl'),JSON.stringify({answer,usage:usage.snapshot()})+'\n');
    assert.equal(answer.blocked,false);
    assert.equal(writes,1);
    const after = await inspect();
    assert.ok((after.bits[0]&2) && (after.bits[1]&1));
  } finally {
    await client.call('oni_execute',{requestId:randomUUID(),actions:[{action:'pause'}]});
    assert.equal((await client.status()).paused,true);
  }
});

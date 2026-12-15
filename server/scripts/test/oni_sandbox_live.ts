import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { appendFile, mkdir, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { runOniExperiment } from '../ai_game_helper/lila_oni_mcp/sandbox.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const MODEL = 'gpt-6-luna';
const AREA = process.env.ONI_SANDBOX_AREA;
const LIMIT_MS = 150_000;

/** 需明确指定授权区域左下角，以免自动化测试改动非测试存档。不会自动清空或重复覆盖。 */
test('实验助手在已启用沙盒的存档布置独立房间、回读并看图验收', {skip: !ACCOUNT || !AREA}, async () => {
  assert.match(AREA!, /^\d+,\d+,\d+$/);
  const [world,x,y] = AREA!.split(',').map(Number);
  const transport = new OniTransport();
  const directory = join('.bin','oni_sandbox',randomUUID());
  await mkdir(directory,{recursive:true});
  console.log(directory);
  try {
    const result = await runOniExperiment({
      area:{world,x,y,width:8,height:4}, control:true, signal:AbortSignal.timeout(LIMIT_MS), transport,
      runtime: async () => createCodexRuntime({accountId:ACCOUNT!,model:MODEL}),
      setup:'仅搭建测试环境。已知区域下方有地面。给全部 8×4 格填充每格 1.8 kg、296 K 的氧气，左侧底部并排放两个储物箱，最右侧放一列连续四节梯子。其他位置留空，不做策略测试。',
      visualCheck:'核对中央房间。是否左下方并排两个储物箱，最右侧有一列从地板一直通到天花板的连续梯子，中间没有其他可见设施？',
      async record(data) {
        console.log(JSON.stringify(data));
        await appendFile(join(directory,'session.jsonl'), JSON.stringify(data)+'\n');
        if ('kind' in data && data.kind === 'capture' && 'path' in data && typeof data.path === 'string')
          await copyFile(data.path,join(directory,'room.png'));
      },
    });
    assert.ok(result.verdict.verified);
    assert.equal(result.actions.length,7);
    const response = await transport.call('oni_query',{queries:[
      {group:'cells',x,y,width:8,height:4}, {group:'layers',x,y,width:8,height:4},
    ]});
    assert.ok(response.ok);
    const [env,objects] = (response.data as {results:{data:{items:Record<string,unknown>[]}}[]}).results;
    assert.equal(env.data.items.length,32);
    assert.ok(env.data.items.every(c=>c.element==='Oxygen' && Number(c.massKg)===1.8 && Number(c.temperatureK)===296));
    const visible = objects.data.items.flatMap(c=>{
      const item = (c.layers as Record<string,{prefab:string,id:number}>).Building;
      return item ? [{...item,x:c.x,y:c.y}] : [];
    });
    assert.equal(new Set(visible.filter(b=>b.prefab==='StorageLocker').map(b=>b.id)).size,2);
    assert.deepEqual(visible.filter(b=>b.prefab==='Ladder' && b.x===x+7).map(b=>b.y),[y,y+1,y+2,y+3]);
  } finally {
    if ((await transport.status()).state==='playing') {
      await transport.call('oni_execute',{requestId:randomUUID(),actions:[{action:'pause'}]});
      assert.equal((await transport.status()).paused,true);
    }
  }
});

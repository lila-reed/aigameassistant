/** 仅由本机显式选择已布置好的暂停沙盒。打开编辑器并测试，不在基地落单。 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const COLONY = process.env.ONI_BLUEPRINT_COLONY;
const POINT = process.env.ONI_BLUEPRINT_CELL;
const LAYERS = ['building','wall','pipe','wire','matter'];

test('暂停沙盒 · 叠层采集、编辑、共享与取消、保存和定位导入', { skip: !COLONY || !POINT }, async () => {
  const [world,x,y] = POINT.split(',').map(Number);
  const client = new Client({ name: 'oni-blueprint-test', version: '1.0.0' });
  const token = (await readFile(process.env.LOCALAPPDATA + '/Lila.OniMcp/control.txt','utf8')).trim();
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18741/mcp/'), {
    requestInit: { headers: { 'X-ONI-Control': token }, redirect: 'error' },
  }));
  /** 不将令牌或完整蓝图写入日志。 */
  async function call(name, args = {}, fails = false) {
    const reply = await client.callTool({name, arguments:args});
    assert.equal(!!reply.isError, fails, name + ' ' + JSON.stringify(reply.content).slice(0,240));
    return reply.structuredContent;
  }
  try {
    const queries = [{group:'difficulty'}, {group:'status'}, {group:'layers',x,y,width:1,height:1}];
    const read = async () => (await call('oni_query',{queries})).results.map(row => row.data);
    const [d,s,grid] = await read();
    assert.equal(d.colony,COLONY);
    assert.ok(d.sandbox && s.paused && s.activeWorld===world && !(await call('oni_assist')).online);
    const cell = grid.items[0].layers;
    for (const layer of ['Building','Backwall','GasConduit','Wire','Pickupables']) assert.ok(cell[layer],layer);
    const command = (op,args={},fails=false) => call('oni_test_blueprint',{session:d.session,op,...args},fails);
    const click = key => command('click',{key});
    const text = (text,key) => command('text',{text,key});
    const drag = (x2=x,y2=y) => command('drag',{x,y,x2,y2});
    const shared = () => call('oni_blueprint');
    const initial = await command('open');
    assert.ok(!initial.count && !initial.markers && !initial.shared && initial.layers.length===5,'需要无内容的全选草稿');
    try {
      await call('oni_blueprint',{},true);
      await command('click',{key:'paste'},true);
      assert.equal((await drag()).count,5);
      assert.equal((await drag()).count,5);
      assert.equal((await drag(x+1)).cells,2);
      await click('undo');
      for (const layer of LAYERS) {
        for (const k of LAYERS) if (k!==layer) await click(k);
        await click('erase');
        assert.equal((await drag()).count,4);
        await click('share');
        assert.ok(!(await shared()).items.some(i=>i.kind===layer));
        await click('add');
        assert.equal((await drag()).count,5);
        await call('oni_blueprint',{},true);
        for (const k of LAYERS) if (k!==layer) await click(k);
      }
      await click('mark');
      assert.equal((await drag()).markers,1);
      assert.equal((await drag()).markers,1);
      await text('同格不占层');
      assert.equal((await drag(x+1)).markers,2);
      assert.equal((await click('drop')).markers,1);
      await text('叠层回归','title');
      for(const key of ['function','construction','startup','remarks']) {
        await click(key); await text(key+' 测试');
      }
      await click('share');
      const bp=await shared();
      assert.deepEqual(bp.size,[1,1]);
      assert.deepEqual(bp.items.map(i=>i.kind).sort(),[...LAYERS].sort());
      assert.deepEqual(bp.items.filter(i=>i.prefab).map(i=>i.prefab).sort(),
        ['Building','Backwall','GasConduit','Wire'].map(k=>cell[k].prefab).sort());
      assert.equal(bp.notes.title,'叠层回归');
      for (const key of ['function','construction','startup','remarks']) assert.equal(bp.notes[key],key+' 测试');
      assert.deepEqual(bp.markers,[{number:1,x:0,y:0,note:'同格不占层'}]);
      for(const key of ['library','save','importText','locate','instant','build']) {
        await command('click',{key},true);
      }
      const moved=await command('roundtrip',{x:x+1,y});
      assert.ok(!moved.shared && moved.mode==='add' && moved.message.includes('已导入'), moved.message);
      await click('share');
      assert.deepEqual(await shared(),bp);
      await command('import',{text:'{}',x,y},true);
      assert.deepEqual(await shared(),bp);
      assert.equal((await click('clear')).count,0);
      await command('import',{text:JSON.stringify(bp),x:x+1,y});
      await click('share');
      assert.deepEqual(await shared(),bp);
      assert.deepEqual((await read())[2],grid);
      await delay(350);
      console.log('已验证移动导入与私库隔离',(await call('oni_screenshot')).path);
    } finally {
      await click('clear');
      await click('close');
      await call('oni_ui',{open:false});
      await call('oni_pause');
      await delay(250);
      assert.equal((await read())[1].paused,true);
    }
  } finally {
    await client.close();
  }
});

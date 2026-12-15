/** 只在选定沙盒上触发三次真实游戏提问。不会启用模型。 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const SAVE = process.env.ONI_RANGE_SAVE;
const COLONY = process.env.ONI_RANGE_COLONY;
const BOXES = [[131,214,137,217],[126,207,129,209],[104,213,115,221]];

test('暂停沙盒 · 地图拖选、发送提问、回复定位、粘贴与跨档保护', {skip:!SAVE || !COLONY}, async t=>{
  const client=new Client({name:'range-ui',version:'1'});
  const token=(await readFile(process.env.LOCALAPPDATA+'/Lila.OniMcp/control.txt','utf8')).trim();
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18741/mcp/'),{
    requestInit:{headers:{'X-ONI-Control':token},redirect:'error'},
  }));
  t.after(()=>client.close());
  /** 只接受有效的开发会话。 */
  async function call(name,args={}) {
    const response=await client.callTool({name,arguments:args});
    assert.ok(!response.isError,name+' '+JSON.stringify(response.content).slice(0,160));
    return response.structuredContent;
  }
  const read=async()=> (await call('oni_query',{queries:['difficulty','status','view'].map(group=>({group}))})).results.map(r=>r.data);
  const [d,s,view]=await read();
  assert.ok(d.colony===COLONY && d.saveId===SAVE && d.sandbox && s.paused && s.activeWorld===0);
  assert.ok(!(await call('oni_assist')).online);
  const ui=await call('oni_ui');
  assert.ok(!ui.open && ui.messages<95);
  const command=(op,args={})=>call('oni_test_blueprint',{session:d.session,op:'range'+op,...args});
  try {
    const samples=[];
    for (const [x,y,x2,y2] of BOXES) {
      await command('Open');
      await delay(250);
      const box=await command('Drag',{x:x2,y:y2,x2:x,y2:y});
      const code='ONI1['+SAVE+'/0/'+x+','+y+':'+x2+','+y2+']';
      assert.equal(box.code,code);
      assert.deepEqual([box.width,box.height],[x2-x+1,y2-y+1]);
      const reuse=process.env.ONI_RANGE_REUSE==='1';
      assert.ok(!(await command(reuse?'Close':'Ask')).open);
      const message=(await call('oni_messages')).messages.findLast(m=>m.source===(reuse?'external':'game') && m.text.endsWith(code));
      assert.ok(message);
      samples.push({id:message.id,code});
      await delay(150);
    }
    console.log('区域消息',samples.map(s=>s.id));
    const {code,id}=samples[2];
    assert.equal((await command('Link',{key:id+'/0'})).code,code);
    await delay(900);
    const camera=(await read())[2];
    assert.ok(Math.abs(camera.x-110)<6 && Math.abs(camera.y-217.5)<1 && camera.zoom<view.zoom);
    for(const text of [code.replace(SAVE,'f'.repeat(32)),code.replace('/0/','/1/'),code.replace(':115',':180'),code.replace(':115',':101'),'错误格式']) {
      assert.equal((await command('Input',{text})).code,null);
    }
    assert.equal((await command('Input',{text:'讨论 '+samples[0].code})).code,samples[0].code);
    await command('Close');
  } finally {
    const [after,status]=await read();
    assert.ok(after.session===d.session && status.paused);
    await call('oni_ui',{open:false});
    await command('Restore',{text:[view.x,view.y,view.zoom].join(',')});
    await delay(1600);
    // 游戏在缩放期间会按鼠标位置平移。等缩放结束后再精确对齐一次。
    await command('Restore',{text:[view.x,view.y,view.zoom].join(',')});
    await delay(1000);
    const current=(await read())[2];
    for(const key of ['x','y','zoom']) assert.ok(Math.abs(current[key]-view[key])<0.1,'restore '+key);
    await call('oni_pause');
    assert.ok((await read())[1].paused);
  }
});

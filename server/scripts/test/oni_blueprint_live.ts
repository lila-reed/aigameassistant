/** 显式启用才消耗订阅额度。使用电解样例及本机同一份共享蓝图，检查真实助手的检索和推理。 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { loadCodexAccounts } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { parseBlueprint } from '../ai_game_helper/lila_oni_mcp/blueprint.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const SAVE = process.env.ONI_BLUEPRINT_SAVE;
const MODEL = 'gpt-6.1-terra';
const LIMIT_MS = 180_000;
const LIBRARY_ID = 'electrolyzer_open';

test('Terra 从当前共享和蓝图库独立核对电解样例的端口与启动条件', {skip: !ACCOUNT || !SAVE}, async () => {
  const account=(await loadCodexAccounts()).find(entry=>entry.id===ACCOUNT);
  assert.ok(account);
  const transport=new OniTransport();
  const initial=await transport.memoryContext();
  assert.ok(initial?.paused && initial.sandbox && initial.saveId===SAVE);
  const live=await transport.call('oni_blueprint',{});
  assert.ok(live.ok,'请先在当前世界分享测试样例');
  const sheet=parseBlueprint(live.data);
  assert.deepEqual(sheet.size,[12,9]);
  assert.equal(sheet.markers.length,3);
  const calls: Record<string,unknown>[]=[];
  const versions=new Set<string>();
  let matched=false;
  const usage=new OniUsage();
  try {
    const outcome=await runOniTask({
      prompt:'只读分析我刚分享的蓝图。再从蓝图库搜索“电解”，按版本比较匹配条目与当前分享，相同则不必重复阅读。把当前分享以 (40,60) 为左下角做投影，核对标记 3 对应设备的设置与端口偏移。给出该设备气体入口、常规出口和次级出口三个绝对坐标（均用 x,y 表示）、各出口气体去向、启动次序及一个不能保证持续工作的原因。请只用蓝图工具并简洁回答，不要施工。',
      control:false, signal:AbortSignal.timeout(LIMIT_MS), usage,
      runtime:async()=>createCodexRuntime({accountId:account.id,model:MODEL}),
      emit:event=>{
        if(event.kind==='call') console.log(event.title,event.detail);
        if(event.kind==='error') console.log(event.title,event.detail?.slice(0,150));
      },
      record:entry=>{
        const row=entry as {kind:string;method:string;arguments:Record<string,unknown>;ok:boolean;result:{version?:string;matches?:{entries: {id:string;version:string}[]};entries?:{id?:string;version?:string}[]}};
        if(row.method!=='oni_blueprint') return;
        if(row.kind==='tool-call') calls.push(row.arguments);
        if(row.kind==='tool-result' && row.ok) {
          if(row.result.version) versions.add(row.result.version);
          for(const item of row.result.matches?.entries??row.result.entries??[]) {
            if(item.id===LIBRARY_ID && item.version) { matched=true; versions.add(item.version); }
          }
        }
      },
      transport:{
        status:signal=>transport.status(signal),
        taskStatus:(...args)=>transport.taskStatus(...args),
        async call(method,args,signal){
          assert.equal(method,'oni_blueprint');
          return transport.call(method,args,signal);
        },
      },
    });
    console.log(MODEL,usage.snapshot(),outcome.text);
    assert.equal(outcome.blocked,false);
    assert.ok(calls.some(q=>!q.id && (!q.op || q.op==='read')));
    assert.ok(matched && calls.some(q=>q.query==='电解'));
    assert.ok(calls.some(q=>!q.id && q.op==='project' && q.x===40 && q.y===60));
    assert.equal(versions.size,1);
    const text=outcome.text.replace(/\s/g,'').replaceAll('，',',');
    for(const pair of ['48,67','49,67','50,67']) assert.ok(text.includes(pair),pair);
    assert.match(text,/氢|Hydrogen/i);
    assert.match(text,/供电|启动|手摇|外电/);
  } finally {
    const final=await transport.memoryContext();
    assert.ok(final?.paused && final.session===initial.session && final.saveId===SAVE);
  }
});

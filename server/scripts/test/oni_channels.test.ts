import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assistantView, deliver, messageParts, playerChat } from '../ai_game_helper/lila_oni_mcp/channels.js';

test('两端共用玩家身份，其他私聊、历史报告和开发者发言不得用来下单',()=>{
  const message={id:'a',text:'测试'};
  assert.equal(playerChat({...message,source:'game'}),true);
  assert.equal(playerChat({...message,sender:'player',channel:'group'}),true);
  assert.equal(playerChat({...message,sender:'player',channel:'player-dev'}),false);
  assert.equal(playerChat({...message,sender:'developer',channel:'group'}),false);
  assert.equal(playerChat({...message,sender:'player',channel:'dispatch',kind:'assignment'}),false);
  const messages=[{...message,channel:'player-dev',text:'私信'},{...message,channel:'group'}];
  assert.deepEqual(assistantView('oni_messages',{messages}),{messages:[messages[1]]});
  assert.doesNotMatch(JSON.stringify(assistantView('oni_send_message',{messages})),/私信/);
  const events=messages.map(data=>({kind:'message',data}));
  assert.deepEqual(assistantView('oni_events',{events,next:9}),{events:[events[1]],next:9});
});

test('长消息按 UTF-16 分页，网络回执丢失按原编号重试，换档后不再发送',async()=>{
  const text='长'.repeat(983)+'🧑'+'文'.repeat(1024);
  const parts=messageParts(text);
  assert.ok(parts.every(row=>row.length<=1000 && row.isWellFormed()));
  assert.equal(parts.map(row=>row.replace(/^\[\d+\/\d+\] /,'')).join(''),text);
  const seen:unknown[]=[];
  const packet={channel:'player-ai',sender:'assistant',kind:'chat',text} as const;
  const result=await deliver({async call(name,args){
    assert.equal(name,'oni_send_message');
    seen.push(args.id);
    if(seen.length===1) throw Error('timeout');
    return {ok:true,data:{session:'a',messages:[args]}};
  }},'a',packet);
  assert.equal(seen[0],seen[1]);
  assert.deepEqual(result.ids,seen.slice(1));
  let calls=0;
  await assert.rejects(deliver({async call(){calls++;return {ok:true,data:{session:'b',messages:[]}};}},'a',packet));
  assert.equal(calls,1);
});

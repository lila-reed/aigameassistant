/** Opt-in real Terra + HTTP + MOD test with disposable users. No model is registered on the website. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ONI_API } from '../../resources/scripts/common/oni_helper/oni_helper_protocol.js';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { isChatGptLoggedIn } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { OniHelper } from '../ai_game_helper/lila_oni_mcp/service.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const SAVE = process.env.ONI_BLUEPRINT_SAVE;
const MODEL = 'gpt-6.1-terra';
test('Terra 通过控制台附件分析蓝图并返回可点击卡片', { skip: !ACCOUNT || !SAVE, timeout: 210_000 }, async t => {
  assert.ok(ACCOUNT && await isChatGptLoggedIn(ACCOUNT));
  const game = new OniTransport();
  const before = await game.memoryContext();
  assert.ok(before?.paused && before.sandbox && before.saveId === SAVE);
  const directory = mkdtempSync(join(tmpdir(), 'oni-attachment-'));
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  const service = new OniHelper({
    status: game.status.bind(game),
    memoryContext: game.memoryContext.bind(game),
    call: async (method, args, signal) => {
      if(method==='oni_send_message') assert.equal(args.session,before.session);
      else assert.ok(['oni_events','oni_messages','oni_query'].includes(method), method);
      return game.call(method,args,signal);
    },
  }, {
    listModels: async () => [{ id: MODEL, label: MODEL, requestModel: MODEL }],
    createRuntime: async () => createCodexRuntime({accountId: ACCOUNT, model: MODEL}),
  }, directory,undefined,undefined);
  const server = createServer(async (req,res) => {
    const response=await service.handle(req,new URL(req.url!, 'http://localhost'));
    res.writeHead(response.statusCode,response.headers).end(response.body);
  });
  t.after(async () => {
    await service.stop();
    server.close();
    server.closeAllConnections();
    db.close();
    rmSync(directory,{recursive:true,force:true});
  });
  await once(server.listen(0,'127.0.0.1'),'listening');
  const address=server.address();
  assert.ok(address && typeof address!=='string');
  const port=address.port;
  /** Exercise loopback endpoints without a login credential. */
  async function api(path:string, data?:object) {
    const r=await fetch('http://127.0.0.1:'+port+ONI_API.root+path,{
      headers:{'Content-Type':'application/json'},
      method:data?'POST':'GET', body:data && JSON.stringify(data),
    });
    assert.ok(r.ok, path+' '+r.status);
    return r.json();
  }
  const blueprint=await api('/attachment?sample=electrolyzer_open');
  const prompt='请用 oni_blueprint 读取当前附件，说明 3 号标记的设备、筛选气体和两个出口在哪里。再用 op=present 把这份附件发回聊天供我点击。只读简答。';
  const {id}=await api('/run',{model:MODEL,chat:true,prompt,blueprint});
  for(;;) {
    const {task,conversation,busy}=await api('/state');
    if(!busy) {
      console.log(task.phase,task.text,task.usage,conversation[0]?.answers);
      assert.equal(task.phase,'done');
      assert.equal(conversation[0].channel,'player-ai');
      assert.match(task.text,/氢|Hydrogen/);
      assert.deepEqual(await api('/attachment?task='+id+'&index='+conversation[0].answers[0].index),blueprint);
      break;
    }
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  const after=await game.memoryContext();
  assert.ok(after?.paused && after.session===before.session);
});

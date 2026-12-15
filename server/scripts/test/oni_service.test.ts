import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { MAX_DRAFT_BYTES } from '../ai_game_helper/lila_oni_mcp/plan_versions.js';
import { join } from 'node:path';
import { test } from 'node:test';
import { ONI_API } from '../../resources/scripts/common/oni_helper/oni_helper_protocol.js';
import { SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { simulationElapsed } from '../ai_game_helper/lila_oni_mcp/baseline.js';
import { OniHelper } from '../ai_game_helper/lila_oni_mcp/service.js';
import { OniJournal } from '../ai_game_helper/lila_oni_mcp/journal.js';
import { getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';

test('中途消息只将玩家新发的文字交给下一次工具回执，完整双向记录独立保留', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'oni-player-'));
  const id = randomUUID();
  const events: object[] = [];
  const journal = new OniJournal(
    id,
    {
      async call(method, args) {
        assert.equal(method, 'oni_events');
        return {
          ok: true,
          data: {
            session: 'test',
            events: events.slice(Number(args.after)),
            next: events.length,
            last: events.length,
            gap: false,
          },
        };
      },
    },
    directory,
  );
  t.after(async () => {
    await journal.finish({ kind: 'assistant' });
    rmSync(directory, { recursive: true, force: true });
  });
  events.push({ kind: 'message', data: { source: 'game', text: '旧消息' } });
  await journal.watch();
  const player = { id: randomUUID(), source: 'game', utc: new Date().toISOString(), text: '新回复' };
  events.push({kind:'message',data:{source:'game',channel:'player-dev',text:'开发者私信'}},
    { kind: 'message', data: { source: 'external', text: '来自工具' } }, { kind: 'message', data: player });
  assert.deepEqual(await journal.playerUpdates(), [player]);
  const burst=Array.from({length:18},(_,index)=>({...player,id:randomUUID(),text:'讲解'+index}));
  events.push(...burst.map(data=>({kind:'message',data})));
  assert.deepEqual(await journal.playerUpdates(),burst);
  assert.deepEqual(await journal.playerUpdates(), []);
  const log = readFileSync(join(directory, id + '.jsonl'), 'utf8');
  assert.ok(log.includes('来自工具') && log.includes('新回复') && !log.includes('旧消息') && !log.includes('开发者私信'));
});

/** 通过本地 SQLite 库和 HTTP 服务核验共享数据，不读取本机任何模型或游戏凭据。 */
test('共享配置、同源约束、任务验证与取消', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'oni-service-'));
  initializeSqliteManager(':memory:');
  const db = getSqliteManager();
  // 请求方标记不参与授权和设置选择。
  const owner = 1, other = 2, ordinary = 3;
  let mode:'assist'|'standby'='standby';
  let feedback = false;
  let currentSession = 'session';
  let discuss = false;
  let awakenings=0, drafts=0;
  let playing = false;
  const messages: object[] = [];
  const started = Promise.withResolvers<void>();
  const detached = Promise.withResolvers<void>();
  const routes: string[] = [];
  let background = false;
  const transport:NonNullable<ConstructorParameters<typeof OniHelper>[0]>={
      async assist() {
        return {session:currentSession,saveId:'a',mode,revision:7,playerEpoch:0,world:0,
          cycle:1,timeSeconds:12,speed:1,paused:true,emergency:false,emergencyPaused:false,online:false,active:[]};
      },
      async training(args) {
        assert.ok('enabled' in args);
        feedback = args.enabled;
        return { enabled: feedback, delivered: false };
      },
      async memoryContext() {
        return {
          saveId: 'a',
          session: currentSession,
          sandbox: true,
          levels: { Stress: 'Default' },
          trainingFeedback: feedback,
          speed: 1,
          paused: true,
          duplicants: 3,
          timeline: { world: 0, cycle: 13, timeSeconds: 7300 },
          build: 'U60-766861',
          modVersion: '0.13.0',
          dlc: 'base',
        };
      },
      async status() {
        return playing ? { state: 'playing', message: '已进入存档' } : { state: 'menu', message: '尚未进入存档' };
      },
      async call(name, args) {
        assert.ok(playing);
        if (name === 'oni_events') {
          const events = messages.map((data, i) => ({ id: i + 1, kind: 'message', data }));
          return {
            ok: true,
            data: {
              session: 'test',
              next: events.length,
              last: events.length,
              gap: false,
              events: events.filter((e) => e.id > Number(args.after)),
            },
          };
        }
        assert.ok(['oni_messages', 'oni_send_message'].includes(name));
        if (name === 'oni_send_message') {
          assert.equal(args.session,currentSession);
          messages.push({source:args.sender==='player'?'game':'external',...args});
        }
        return { ok: true, data: { messages, session:currentSession, mode } };
      },
    };
  const restoredThreads:(string|undefined)[]=[];
  let simulateThreads=false;
  const models:NonNullable<ConstructorParameters<typeof OniHelper>[1]>={
      async listModels() {
        return [
          { id: 'local', label: '测试', codex:true, contextMax:244800, requestModel: 'gpt-6.1-terra' },
          { id: 'review', label: '独立审核', requestModel: 'gpt-6-luna' },
        ];
      },
      async createRuntime(id) {
        if (background) routes.push(id);
        return {
          bindContext(ctx){
            ctx.tokens=4500;
            if(simulateThreads && ctx.continuity){
              restoredThreads.push(ctx.continuity.load());
              ctx.continuity.save('simulated-thread');
            }
          },
          async createSession(definition, bindings) {
            if(definition.tools?.oni_document_draft) {
              assert.equal(id,'local');
              assert.ok(!definition.tools.oni_search);
              return {async generate(input){
                assert.match(String(input),/供氧训练/);
                assert.match(String(input),/验收记录/);
                const tool=bindings!.handlers!.oni_document_draft;
                const submit={title:'供氧训练',keywords:['供氧'],summary:'检查送达能力',text:'全文初稿'};
                assert.equal((await tool({...submit,confirm:true}) as {ok:boolean}).ok,false);
                if(drafts) {
                  assert.match(String(input),/全文初稿/);
                  assert.match(String(input),/补充先决条件/);
                  submit.text='第二版，已补充先决条件';
                }
                assert.equal((await tool(submit) as {ok:boolean}).ok,true);
                assert.equal((await tool(submit) as {ok:boolean}).ok,false);
                drafts++;
                return {text:'草稿待确认'};
              }};
            }
            if(definition.instructions.includes('训练围绕一个具体问题') && !definition.instructions.includes('收到新消息')){
              return {async generate(){
                const result=await bindings!.handlers!.lila_oni_mcp({method:'oni_report',argumentsJson:'{}'});
                assert.equal((result as {ok:boolean}).ok,false);
                return {text:'已完成本轮讲解，等待验收'};
              }};
            }
            if(definition.instructions.includes('收到新消息')) {
              awakenings++;
              const invoke=bindings!.handlers!.lila_oni_mcp;
              return {async generate(){
                const use=(channel:string)=>invoke({method:'oni_send_message',argumentsJson:JSON.stringify({channel,text:'明确发信'})});
                assert.equal((await use('ai-dev') as {ok:boolean}).ok,false);
                assert.equal((await use('player-ai') as {ok:boolean}).ok,true);
                return {text:'内部执行输出'};
              }};
            }
            if (discuss) {
              assert.match(definition.instructions, /"玩家"身份统一/);
              const tool = bindings?.handlers?.lila_oni_mcp;
              assert.ok(tool);
              return { async generate() {
                const result=await tool({method:'oni_blueprint',argumentsJson:'{"op":"present"}'});
                assert.match(JSON.stringify(result),/presented/);
                return {text:'已附上本轮蓝图'};
              } };
            }
            return {
              async generate(_, options) {
                const signal = options!.abortSignal!;
                signal.throwIfAborted();
                if (background) {
                  await detached.promise;
                  assert.notEqual(id,'review','没有草稿和确认，不能调用审核模型');
                  return { text: '已整理答复，未提交入库' };
                }
                started.resolve();
                await once(signal, 'abort');
                signal.throwIfAborted();
                return { text: '不应完成' };
              },
            };
          },
        };
      },
    };
  let service=new OniHelper(transport,models,directory,new SharedLibrary(directory,true),undefined);
  let origin = '';
  const server = createServer(async (request, response) => {
    const result = await service.handle(request, new URL(request.url!, origin));
    response.writeHead(result.statusCode, result.headers).end(result.body);
  });
  t.after(async () => {
    await service.stop();
    server.close();
    server.closeAllConnections();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  origin = 'http://127.0.0.1:' + address.port;
  /** 不带登录凭据，所有客户端共享设置。 */
  function request(_identity: number | string, path: string, data?: object, from = origin) {
    return fetch(origin + ONI_API.root + path, {
      method: data ? 'POST' : 'GET',
      body: data && JSON.stringify(data),
      headers: { Origin: from, 'Content-Type': 'application/json' },
    });
  }
  const remote=await service.handle({socket:{remoteAddress:'203.0.113.8'},headers:{}} as never,
    new URL(origin+ONI_API.root+ONI_API.state));
  assert.equal(remote.statusCode,403);
  assert.equal((await request(owner,ONI_API.state)).status,200,'loopback state is available without a login credential');
  await t.test('文档管理独立鉴权、可离线编辑并同步正文，索引和知识卡互不混用', async () => {
    const route = ONI_API.documents;
    const create = {action:'create', title:'气压测试', keywords:['气压','Gas'], summary:'检查条件', text:'正文测试\n'+'例'.repeat(19000)};
    assert.equal((await request(ordinary,route)).status,200);
    assert.equal((await request(owner,route,create,'https://other.invalid')).status,403);
    const get = async (path:string=route) => {
      const result = await request(owner,path);
      assert.equal(result.status,200);
      return result.json();
    };
    const empty = await get();
    assert.equal(empty.entries.length,0);
    assert.match(empty.guide.path,/guide\.md$/);
    assert.equal(empty.guide.text,readFileSync(empty.guide.path,'utf8'));
    assert.equal(empty.indexPath,join(directory,'index.json'));
    const res=await request(owner,route,create);
    assert.equal(res.status,200);
    const {id}=await res.json();
    const [item]=(await get()).entries;
    assert.equal(item.id,id);
    assert.equal(item.path,join(directory,'documents',id+'.md'));
    assert.ok(!('text' in item));
    assert.equal(readFileSync(item.path,'utf8'),create.text);
    const detail=route+'?id='+id;
    assert.equal((await get(detail)).text,create.text);
    const knowledge=await get(ONI_API.library);
    assert.ok(!knowledge.entries.some((row:{id:string})=>row.id===id));
    assert.ok(!('documentGuide' in knowledge));
    const update={...create,action:'update',id,version:item.version,title:'气压修订',text:'改过正文'};
    assert.equal((await request(owner,route,update)).status,200);
    assert.equal(readFileSync(item.path,'utf8'),update.text);
    const fresh=await get(detail);
    assert.equal(fresh.title,update.title);
    assert.notEqual(fresh.version,item.version);
    assert.notEqual((await request(owner,route,{action:'delete',id,version:item.version})).status,200);
    assert.notEqual((await request(owner,route,{...update,version:fresh.version,path:empty.guide.path})).status,200);
    assert.equal((await request(owner,route,{action:'delete',id,version:fresh.version})).status,200);
    assert.deepEqual((await get()).entries,[]);
    assert.ok(!existsSync(item.path));
    assert.equal((await get()).guide.text,empty.guide.text);
  });
  const task = { model: 'local', prompt: '用户私有指令' };
  assert.equal((await request('', ONI_API.state)).status, 200);
  assert.equal((await request(ordinary, ONI_API.draftUsage)).status, 200);
  assert.equal((await (await request(owner, ONI_API.draftUsage)).json()).maxDraftBytes, MAX_DRAFT_BYTES);
  assert.equal((await request(ordinary, ONI_API.models)).status, 200);
  assert.equal((await (await request(ordinary,ONI_API.models)).json()).owner,undefined);
  assert.equal((await request(ordinary, ONI_API.library)).status, 200);
  assert.equal((await request(ordinary, ONI_API.library, { action: 'create' })).status, 400);
  assert.equal((await request(owner, ONI_API.run, { ...task, librarian: 'unknown' })).status, 400);
  const content = {
    layer: 'practice',
    title: '用水方法',
    text: '保留水桶',
    tags: ['取水'],
    environment: [],
    difficulty: 'all',
    summaryModel: 'gpt-6.1-terra',
  };
  const create = { action: 'create', content, reason: '补充取水经验' };
  assert.equal((await request(owner, ONI_API.library, { ...create, owner: 42 })).status, 400);
  const saved = await (await request(owner, ONI_API.library, create)).json();
  assert.ok(saved.id);
  const detail = ONI_API.library + '?id=' + saved.id;
  assert.equal((await (await request(owner, detail)).json()).history[0].reason, create.reason);
  assert.equal((await request(other, detail)).status, 200);
  assert.equal((await (await request(other, detail)).json()).history[0].reason, create.reason);
  assert.equal((await request(owner, ONI_API.run, task, 'https://other.invalid')).status, 403);
  assert.equal((await request(owner, ONI_API.run, { ...task, model: 'unknown' })).status, 400);
  assert.equal((await request(owner, ONI_API.run, { ...task, control: 'yes' })).status, 400);
  assert.equal((await request(ordinary, ONI_API.messages)).status, 409);
  assert.equal((await request(owner, ONI_API.messages, { text: '不应发送' })).status, 409);
  playing = true;
  assert.equal((await request(ordinary, ONI_API.training, { enabled: true })).status, 200);
  assert.equal((await request(owner, ONI_API.training, { enabled: true, text: '不能伪装审核' })).status, 400);
  assert.equal((await request(owner, ONI_API.training, { enabled: true })).status, 200);
  assert.ok((await (await request(owner, ONI_API.state)).json()).game.trainingFeedback);
  assert.equal((await request(owner, ONI_API.training, { enabled: false })).status, 200);
  assert.ok(!(await (await request(owner, ONI_API.state)).json()).game.trainingFeedback);
  assert.equal((await request(owner, ONI_API.messages, { text: ' ' })).status, 400);
  assert.equal((await request(owner, ONI_API.messages, { text: 'x'.repeat(1001) })).status, 400);
  assert.equal((await request(owner, ONI_API.messages, { text: '禁止指定发送方', source: 'game' })).status, 400);
  const messageId = randomUUID().replaceAll('-', '');
  const selected = { model: task.model, messageId, librarian: 'review' };
  assert.equal((await request(owner, ONI_API.run, { ...task, messageId })).status, 400);
  assert.equal((await request(owner, ONI_API.run, selected)).status, 409);
  messages.push({ id: messageId, source: 'external', text: task.prompt });
  assert.equal((await request(owner, ONI_API.run, selected)).status, 409);
  messages[0] = { id: messageId, source: 'game', text: task.prompt };
  const config={op:'configure',model:'local',threshold:10000};
  assert.equal((await request(ordinary,ONI_API.context,config)).status,200);
  assert.equal((await request(owner,ONI_API.context,{...config,model:'review'})).status,409);
  assert.equal((await request(owner,ONI_API.context,{...config,threshold:0})).status,400);
  assert.equal((await request(owner,ONI_API.context,{...config,threshold:244801})).status,400);
  assert.equal((await request(owner,ONI_API.context,{...config,threshold:244800})).status,200);
  assert.equal((await request(owner,ONI_API.context,config)).status,200);
  const limit=async(user:number | string)=>(await (await request(user,ONI_API.models)).json()).models[0].threshold;
  assert.equal(await limit(owner),10000);
  assert.equal(await limit(other),10000);
  const created = await request(owner, ONI_API.run, selected);
  assert.equal(created.status, 202);
  const receipt = await created.json();
  const journal = ONI_API.journal + '?task=' + receipt.id;
  assert.equal((await request(owner, journal)).status, 409);
  const own = await (await request(owner, ONI_API.state)).json();
  assert.equal(own.game.build, 'U60-766861');
  assert.equal(own.conversation[0].channel, 'player-ai');
  assert.equal(own.task.prompt, task.prompt);
  assert.equal(own.task.control, false);
  assert.equal(own.task.model, '测试');
  assert.equal(own.task.librarian, '独立审核');
  const foreign = await (await request(other, ONI_API.state + '?task=' + receipt.id)).json();
  assert.equal(foreign.task.id, receipt.id);
  assert.equal((await request(other, ONI_API.run, task)).status, 409);
  assert.equal((await request(other, ONI_API.cancel, {id:randomUUID()})).status, 404);
  // 等模拟模型启动，确保日志已经取得本轮起始游标。
  await started.promise;
  const compact={op:'compact',id:receipt.id};
  const context=async()=>(await (await request(owner,ONI_API.state)).json()).task.context;
  assert.deepEqual(await context(),{phase:'running',tokens:4500,threshold:10000});
  assert.equal((await request(owner,ONI_API.context,compact)).status,202);
  assert.equal((await request(other,ONI_API.context,compact)).status,409);
  assert.equal((await context()).phase,'queued');
  assert.equal((await request(owner,ONI_API.context,compact)).status,409);
  assert.equal((await request(owner,ONI_API.context,{...config,threshold:null})).status,200);
  assert.equal(await limit(owner),undefined);
  assert.equal((await context()).threshold,10000);
  assert.equal((await request(owner, ONI_API.messages, { text: '消息一' })).status, 200);
  messages.push({ source: 'game', text: '回复二' });
  assert.deepEqual(await (await request(owner, ONI_API.messages)).json(), { messages,session:currentSession,mode:'standby' });
  assert.equal((await request(owner, ONI_API.cancel, receipt)).status, 202);
  await service.stop();
  const log = readFileSync(join(directory, receipt.id + '.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(log[0].text, task.prompt);
  assert.equal(log.at(-1).phase, 'cancelled');
  assert.equal(log[0].messageId, messageId);
  assert.equal(log.at(-1).usage.calls, 0);
  assert.equal(log.find((row) => row.kind === 'measurement').end, null);
  assert.deepEqual(
    log.filter((e) => e.kind === 'message').map((e) => e.message),
    messages.slice(1),
  );
  assert.equal((await request(other, journal)).status, 200);
  assert.equal((await request(ordinary, journal)).status, 200);
  const download = await request(owner, journal);
  assert.equal(download.status, 200);
  assert.match(download.headers.get('content-disposition')!, /attachment/);
  assert.deepEqual(
    (await download.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
    log,
  );
  const after = await (await request(owner, ONI_API.state)).json();
  assert.equal(after.task.phase, 'cancelled');
  assert.equal(after.busy, false);
  assert.equal((await request(other, ONI_API.run, selected)).status, 409);
  await t.test('请求连接关闭后后台任务仍可读取结果，记住提示不会自动入库', { timeout: 10000 }, async () => {
    background = true;
    const receive = await request(owner, ONI_API.run, {
      ...task,
      librarian: 'review',
      prompt: '请记住这一条待核实规则',
    });
    assert.equal(receive.status, 202);
    const submitted = await receive.json();
    detached.resolve();
    for (let i = 0; i < 50; i++) {
      const snapshot = await (await request(owner, ONI_API.state + '?task=' + submitted.id)).json();
      if (snapshot.task.journalReady) {
        assert.deepEqual(routes, ['local']);
        const rows = readFileSync(join(directory, submitted.id + '.jsonl'), 'utf8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line));
        const baseline = rows.find((row) => row.kind === 'baseline');
        assert.equal(baseline.start.build, 'U60-766861');
        assert.equal(baseline.start.levels.Stress, 'Default');
        assert.equal(baseline.start.timeline.cycle, 13);
        assert.ok(!('trainingFeedback' in baseline.start));
        const config = rows.filter((row) => row.kind === 'configuration');
        assert.deepEqual(
          config.map((row) => row.role),
          ['assistant'],
        );
        assert.equal(rows.find((row) => row.kind === 'knowledge').chars, 0);
        assert.equal(rows.find((row) => row.kind === 'measurement').simulationSeconds, 0);
        assert.equal(snapshot.task.phase, 'done');
        assert.equal(snapshot.task.text, '已整理答复，未提交入库');
        assert.deepEqual(snapshot.task.reviews, []);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.fail('后台结果未就绪');
  });
  await t.test('只读控制台对话、附件按需读取与会话隔离', async () => {
    discuss = true;
    background = false;
    const example = ONI_API.attachment + '?sample=electrolyzer_open';
    assert.equal((await request(ordinary,example)).status,200);
    const blueprint = await (await request(owner,example)).json();
    const librarySheet = ONI_API.attachment + '?library=electrolyzer_open';
    assert.equal((await request(ordinary,librarySheet)).status,200);
    assert.deepEqual(await (await request(owner,librarySheet)).json(),blueprint);
    assert.equal((await request(owner,ONI_API.attachment+'?library=../bad')).status,404);
    const body = {model:'local',prompt:'请把附件发回给我',chat:true,blueprint};
    for(const invalid of [{control:true},{scripts:true},{messageId},{playerOrigin:'game'},{blueprint:{}}])
      assert.equal((await request(owner, ONI_API.run,{...body,...invalid})).status,400);
    const submitted = await request(owner, ONI_API.run, body);
    assert.equal(submitted.status,202);
    const {id}=await submitted.json();
    for(let attempt=0;attempt<100;attempt++) {
      const result=await (await request(owner,ONI_API.state)).json();
      if(result.busy) { await new Promise(resolve=>setTimeout(resolve,20)); continue; }
      const turn=result.conversation.find((item:{id:string})=>item.id===id);
      assert.equal(turn.channel,'player-ai');
      assert.equal(turn.phase,'done');
      assert.equal(turn.answers.length,1);
      assert.equal(turn.answers[0].title,blueprint.notes.title);
      assert.ok(!JSON.stringify(result.conversation).includes('footprint'));
      for(const index of [turn.input.index,turn.answers[0].index]) {
        const path=ONI_API.attachment+'?task='+id+'&index='+index;
        assert.deepEqual(await (await request(owner,path)).json(),blueprint);
        assert.deepEqual(await (await request(other,path)).json(),blueprint);
        currentSession='other-load';
        assert.equal((await request(owner,path)).status,404);
        assert.deepEqual((await (await request(owner,ONI_API.state)).json()).conversation,[]);
        currentSession='session';
      }
      return;
    }
    assert.fail('附件生成超时');
  });
  await t.test('训练模式与反馈可用，接管仍被平台入口拒绝',async()=>{
    let connected=false;
    messages.length=0;
    const call=transport.call.bind(transport);
    service=new OniHelper({
      ...transport,
      async platform(args) {
        mode=args.mode as typeof mode;
        if(Array.isArray(args.messages))messages.push(...args.messages);
        return {session:currentSession,saveId:'a',mode,chatRevision:messages.length};
      },
      async call(name,args,signal){
        const result=await call(name,args,signal);
        if(name==='oni_messages'||name==='oni_send_message'){
          for(const row of messages as {id?:string;utc?:string}[]){
            row.utc??=new Date().toISOString();
            row.id??=randomUUID().replaceAll('-','');
          }
          Object.assign(result.data as object,{saveId:'a',platformVersion:1,chatRevision:messages.length});
        }
        return result;
      },
    },models,directory,new SharedLibrary(directory,true),()=>connected);
    const settings={saveId:'a',session:currentSession,model:'local',librarian:'review'};
    const train={saveId:'a',mode:'training'};
    const takeover={saveId:'a',mode:'takeover'};
    assert.equal((await request(ordinary,ONI_API.platform,train)).status,409);
    assert.equal((await request(owner,ONI_API.platform,train)).status,409);
    assert.equal((await request(owner,ONI_API.platform,settings)).status,200);
    connected=true;
    assert.equal((await request(owner,ONI_API.platform,train)).status,200);
    assert.equal((await (await request(owner,ONI_API.state)).json()).platform.mode,'training');
    assert.equal((await request(owner,ONI_API.platform,takeover)).status,409);
    assert.equal((await request(owner,ONI_API.platform,{saveId:'a',mode:'assist'})).status,200);
    assert.equal((await request(owner,ONI_API.platform,{saveId:'a',searchLimit:0})).status,200);
    assert.equal((await (await request(owner,ONI_API.state)).json()).platform.searchLimit,0);
    assert.equal((await request(owner,ONI_API.platform,{saveId:'a',searchLimit:17})).status,400);
  });
  await t.test('训练验收只启动拟稿，玩家可退回修订，只有本档本人确认的当前全文直接发布',async()=>{
    const update=async(change:object)=>request(owner,ONI_API.platform,{saveId:'a',...change});
    assert.equal((await update({developerParticipation:false})).status,200);
    assert.equal((await update({mode:'training'})).status,200);
    const practice={session:currentSession,type:'practice'};
    const view=async()=> (await request(owner,ONI_API.state)).json();
    const waitTask=async(expected:boolean)=>{
      for(let i=0;i<100;i++){
        const state=await view();
        if(!state.busy){
          assert.equal(state.task.control,expected);
          assert.equal(state.task.phase,'done',state.task.text);
          return state.lessons[0];
        }
        await new Promise(resolve=>setTimeout(resolve,30));
      }
      throw Error('timeout');
    };
    simulateThreads=true;
    const direct={prompt:'直接委托',model:'local',chat:true,channel:'player-ai'};
    assert.equal((await request(owner,ONI_API.run,direct)).status,202);
    await waitTask(true);
    assert.equal((await update({disconnect:true})).status,200);
    assert.equal((await update({session:currentSession,model:'local',librarian:'review'})).status,200);
    assert.equal((await request(owner,ONI_API.run,{...direct,control:false})).status,202);
    await waitTask(false);
    const prior=(await view()).task.id;
    assert.equal((await request(owner,ONI_API.messages,{channel:'player-ai',text:'从游戏私聊委托'})).status,200);
    for(let i=0;i<100 && (await view()).task.id===prior;i++)await new Promise(resolve=>setTimeout(resolve,50));
    assert.notEqual((await view()).task.id,prior);
    await waitTask(true);
    assert.equal((await request(owner,ONI_API.run,{prompt:'练习',model:'local',dispatch:practice})).status,202);
    let pending=await waitTask(true);
    assert.deepEqual(restoredThreads,[undefined,'simulated-thread','simulated-thread','simulated-thread']);
    simulateThreads=false;
    assert.equal((await request(owner,ONI_API.run,{...direct,prompt:'待验收时补充说明'})).status,202);
    await waitTask(false);
    const retry=(args:object)=>request(owner,ONI_API.assessment,{op:'retry',id:pending.id,revision:pending.revision,model:'local',session:currentSession,...args});
    assert.equal((await retry({control:false})).status,202);
    pending=await waitTask(false);
    assert.equal((await retry({})).status,202);
    pending=await waitTask(true);
    assert.equal((await request(owner,ONI_API.assessment,{op:'abort',id:pending.id,revision:pending.revision})).status,200);
    const dispatch={session:currentSession,type:'theory'};
    const response=await request(owner,ONI_API.run,{prompt:'供氧训练',model:'local',dispatch});
    assert.equal(response.status,202,await response.clone().text());
    const {id}=await response.json();
    const state=async()=> (await request(owner,ONI_API.state)).json();
    const documents=async()=> (await (await request(owner,ONI_API.documents)).json()).entries;
    async function waitPhase(phase:string) {
      for(let i=0;i<160;i++) {
        const snapshot=await state();
        const lesson=snapshot.lessons.find((row:{id:string})=>row.id===id);
        const current=lesson.reflection?.phase??lesson.phase;
        assert.notEqual(current,'paused',JSON.stringify(snapshot.task));
        if(!snapshot.busy&&current===phase) return lesson;
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      assert.fail('未到达 '+phase+' '+JSON.stringify((await state()).lessons));
    }
    const lesson=await waitPhase('review');
    assert.equal((await state()).task.control,false);
    assert.match(lesson.result,/等待验收/);
    const apply=(op:string,revision:number,fields:object={})=>
      request(owner,ONI_API.assessment,{id,revision,op,...fields});
    const session={session:currentSession};
    assert.equal((await apply('publishDocument',lesson.revision,session)).status,409);
    assert.equal((await apply('approve',lesson.revision,{text:'验收记录'})).status,200);
    const first=await waitPhase('draft');
    assert.equal(first.reflection.draft.text,'全文初稿');
    assert.deepEqual(await documents(),[]);
    assert.equal((await apply('publishDocument',first.revision,{...session,owner:other})).status,400);
    assert.equal((await apply('publishDocument',first.revision,{session:'old'})).status,409);
    assert.equal((await apply('publishDocument',first.revision,{...session,draft:{text:'篡改'}})).status,400);
    assert.equal((await apply('reviseDocument',first.revision,session)).status,400);
    assert.equal((await apply('reviseDocument',first.revision,{...session,text:'补充先决条件'})).status,200);
    const second=await waitPhase('draft');
    assert.equal(drafts,2);
    assert.deepEqual(await documents(),[]);
    assert.equal((await apply('publishDocument',first.revision,session)).status,409);
    assert.equal((await apply('publishDocument',second.revision,session)).status,200);
    const done=await waitPhase('done');
    assert.equal((await apply('publishDocument',second.revision,session)).status,409);
    const entries=await documents();
    assert.equal(entries.length,1);
    assert.equal(entries[0].id,done.reflection.documentId);
    assert.equal(readFileSync(entries[0].path,'utf8'),'第二版，已补充先决条件');
    assert.equal((await update({mode:'assist'})).status,200);
    assert.equal((await update({developerParticipation:true})).status,200);
  });
  await t.test('收到新消息唤醒独立只读会话，模型输出和明确发信分开', async()=>{
    const settings={saveId:'a',mode:'assist'};
    assert.equal((await request(owner,ONI_API.platform,settings)).status,200);
    const before=messages.length;
    for(let i=1;i<=2;i++){
      const sent=await request(owner,ONI_API.messages,{channel:'player-ai',text:'新问题'+i});
      assert.equal(sent.status,200);
      for(let n=0;n<100;n++){
        await new Promise(resolve=>setTimeout(resolve,50));
        const state=await (await request(owner,ONI_API.state)).json();
        if(!state.busy&&awakenings===i){
          assert.equal(state.task.text,'内部执行输出');
          assert.equal(state.task.control,false);
          break;
        }
      }
      assert.equal(awakenings,i);
    }
    assert.deepEqual(messages.slice(before).map((row:any)=>row.text),['新问题1','明确发信','新问题2','明确发信']);
  });

  await t.test('管理台未读档时通过专属入口连接，私聊使用选中模型与昵称',async()=>{
    await service.stop();
    playing=false;
    let selecting=false,rollCalls=0;
    const game={
      async status(){return {state:'menu' as const,message:'menu',bootId:'demo'};},
      async platform(){throw Error('no save');},
      async memoryContext():Promise<never>{throw Error('不得借用旧档');},
      async training():Promise<never>{throw Error('未读档');},
      async call(name:string){return {ok:false,data:name==='oni_get_status'?{phase:'menu',bootId:'demo'}:{}};},
      async setup(_name:string,args:Record<string,unknown>){
        if(!selecting)return {ok:true,data:{ready:false}};
        if(args.op==='until'){
          assert.deepEqual(args.criteria,{interests:['Dig']});
          assert.equal(args.timeoutSeconds,5);
          rollCalls++;
        }
        return {ok:true,data:{ready:true,revision:rollCalls?'v2':'v1',auto:{
          running:false,reason:rollCalls?'timeout':'idle',remaining:[1],rolls:rollCalls?7:0,timeoutSeconds:5}}};
      },
    };
    service=new OniHelper(game,{listModels:models.listModels,async createRuntime(model){
      if(model==='review')return {async createSession(definition){
        return {async generate(){return {text:definition.id==='oni_librarian_intake'?'{"ready":true}':'{"reason":"无新增","entries":[]}' };}};
      }};
      assert.equal(model,'local');
      return {async createSession(definition,bindings){
        assert.match(definition.instructions,/玩家/);
        if (definition.tools?.oni_report) return {async generate() {
          assert.match(definition.instructions, /必须先阅读.*唯一指引/);
          assert.ok(definition.tools?.oni_documents);
          const docs=bindings!.handlers!.oni_documents;
          assert.deepEqual(await docs({op:'search',query:'开局'}),{ok:true,data:{entries:[]}});
          assert.equal((await docs({op:'create'}) as {ok:boolean}).ok,false);
          const result = await bindings!.handlers!.oni_report({argumentsJson: JSON.stringify({
            title:'选人条件', tags:['兴趣'], summary:'按任务需求核实兴趣组合。', summaryModel:'gpt-6.1-terra',
          })});
          assert.equal((result as {ok:boolean}).ok, true);
          return {text:'请核对草稿。'};
        }};
        if(selecting)return {async generate(prompt,options){
          assert.match(String(prompt),/先查兴趣/);
          assert.equal(definition.tools?.oni_report,undefined);
          assert.equal(definition.tools?.oni_search,undefined);
          await bindings!.handlers!.setup_read({});
          const auto=bindings!.handlers!.setup_until;
          const args={revision:'v1',slot:1,criteriaJson:'{"interests":["Dig"]}'};
          await options?.onEvent?.('tool-call',{toolName:'setup_until',args});
          const result=await auto(args);
          assert.match(JSON.stringify(result),/timeout/);
          await options?.onEvent?.('tool-result',{toolName:'setup_until',result});
          assert.match(JSON.stringify(await auto({...args,revision:'v2'})),/余量/);
          return {text:'筛选超时'};
        }};
        assert.equal(definition.tools?.setup_reroll,undefined);
        return {async generate(){
          assert.deepEqual(await bindings!.handlers!.setup_read({}),{ready:false});
          assert.match(definition.instructions,/未经玩家主动要求，不提交知识/);
          assert.match(definition.instructions,/游戏操作只读/);
          return {text:'尚未选人'};
        }};
      }};
    }},directory,new SharedLibrary(directory),undefined);
    const setup={op:'connect',mode:'assist',model:'local',librarian:'review'};
    assert.equal((await request(owner,ONI_API.setup,setup)).status,200);
    const state=await (await request(owner,ONI_API.state)).json();
    assert.equal(state.platform.newGame,true);
    const session=state.platform.session;
    const post={session,channel:'player-ai',text:'读取候选'};
    assert.equal((await request(other,ONI_API.messages,{...post,session:'stale'})).status,409);
    assert.equal((await request(owner,ONI_API.messages,post)).status,200);
    let box=await (await request(owner,ONI_API.messages)).json();
    for(let i=0;box.replying&&i<50;i++){
      await new Promise(resolve=>setTimeout(resolve,20));
      box=await (await request(owner,ONI_API.messages)).json();
    }
    assert.deepEqual(box.messages.map((row:{text:string})=>row.text),['读取候选','尚未选人']);
    const snapshot=async()=>await (await request(owner,ONI_API.state)).json();
    assert.equal((await snapshot()).task.text,'尚未选人');
    // 用真实消息路由、临时数据库和模拟模型跑一轮玩家确认与驳回，开局不能借用旧档。
    const rejected = ONI_API.library + '?rejected=1';
    assert.equal((await request(ordinary,rejected)).status,200);
    const submit = async (text:string) => {
      assert.equal((await request(owner,ONI_API.messages,{...post,text})).status,200);
      for (let i=0;i<100;i++) {
        const state=await snapshot();
        if (!state.platform.replying && !state.busy) return String(state.task.text);
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      assert.fail('没有收到开局助手答复');
    };
    const draft=await submit('请把选人时按任务核实兴趣这条经验整理入库');
    assert.match(draft,/请核对草稿/);
    const command=draft.match(/确认入库 [a-f0-9]{8}/)![0];
    assert.deepEqual((await (await request(owner,rejected)).json()).rejected,[]);
    assert.match(await submit(command),/交图书馆管理员审核/);
    for (let i=0;i<50 && !(await (await request(owner,rejected)).json()).rejected.length;i++)
      await new Promise(resolve=>setTimeout(resolve,20));
    const page=await (await request(owner,rejected)).json();
    assert.equal(page.rejected.length,1);
    assert.equal(page.rejected[0].report.summary,'按任务需求核实兴趣组合。');
    assert.equal(page.rejected[0].reason,'无新增');
    assert.deepEqual((await (await request(other,rejected)).json()).rejected,page.rejected);
    assert.match(await submit(command),/失效/);
    selecting=true;
    const options={op:'options',session,screener:'review',searchLimit:0};
    assert.equal((await request(other,ONI_API.setup,{...options,session:'stale'})).status,409);
    assert.equal((await request(owner,ONI_API.setup,options)).status,200);
    assert.equal((await snapshot()).platform.screener,'review');
    const selection={session,channel:'player-ai',text:'先查兴趣',allowReroll:true,maxCalls:1,timeoutSeconds:5};
    assert.equal((await request(owner,ONI_API.messages,selection)).status,200);
    let view=await snapshot();
    for(let i=0;view.platform.replying&&i<100;i++){await new Promise(resolve=>setTimeout(resolve,20));view=await snapshot();}
    assert.equal(view.task.text,'筛选超时');
    assert.equal(rollCalls,1);
    box=await (await request(owner,ONI_API.messages)).json();
    assert.equal(box.messages.at(-1).channel,'player-ai');
    assert.equal(box.messages.at(-1).text,'筛选超时');
    assert.equal((await request(owner,ONI_API.setup,{op:'disconnect',session})).status,200);
  });
});

test('对照记录仅计算同一存档、读档会话与世界的正向模拟耗时', () => {
  const start = {
    saveId: 'a',
    session: 's',
    sandbox: false,
    trainingFeedback: false,
    levels: {},
    timeline: { world: 0, cycle: 13, timeSeconds: 7350 },
  };
  const end = { ...start, timeline: { ...start.timeline, timeSeconds: 7360 } };
  assert.equal(simulationElapsed(start, end), 10);
  assert.equal(simulationElapsed(start), null);
  for (const change of [
    { session: 't' },
    { saveId: 'b' },
    { timeline: undefined },
    { timeline: { ...end.timeline, world: 1 } },
    { timeline: { ...end.timeline, timeSeconds: 7300 } },
    { timeline: { ...end.timeline, cycle: 12 } },
  ])
    assert.equal(simulationElapsed(start, { ...end, ...change }), null);
});

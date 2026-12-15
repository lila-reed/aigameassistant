import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getOniStore, getSqliteManager, initializeSqliteManager } from '../ai_game_helper/lila_oni_mcp/sqlite/sqlite_manager.js';
import { runOniTask } from '../ai_game_helper/lila_oni_mcp/agent.js';
import { TaskMemory, ReviewQueue } from '../ai_game_helper/lila_oni_mcp/memory.js';
import { MemoryShelf, SharedLibrary } from '../ai_game_helper/lila_oni_mcp/memory_store.js';
import { manageLibrary, rejectedSubmissions } from '../ai_game_helper/lila_oni_mcp/library_admin.js';
import { KnowledgeProposals, requestsKnowledge } from '../ai_game_helper/lila_oni_mcp/knowledge_proposals.js';
import { review } from '../ai_game_helper/lila_oni_mcp/librarian.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { documentGuide } from '../ai_game_helper/lila_oni_mcp/documents.js';

const MODEL = 'assistant-test';
const SCOPE = { owner: 1, saveId: 'a', session: 'one', sandbox: true, levels: {}, trainingFeedback: false };
const ENTRY = { layer: 'foundation' as const, summaryModel: MODEL, title:'余量', text:'抽样前复查。',
  tags:['样本'], environment:[], difficulty:'all' as const };

test('请求识别区分讨论、禁令、引用与主动委托',()=>{
  for (const prompt of ['分析供氧方案', '我来教你一个机制', '长期偏好是什么', '不要把这些知识入库', '这段不要记住',
    '我忘记供氧条件了', '这些内容值得入库吗？', '上次入库的条目有什么？', '确认入库', '确认理论入库 XYZ', '如何提交入库？', '查询入库记录', '我说「请记住」是什么意思？', '知识库有这条吗？', '禁止保存到知识库'])
    assert.equal(requestsKnowledge(prompt),false,prompt);
  for (const prompt of ['请记住以下规律', '请将这段讲解整理入库', '请把这条写进知识库', '把这个经验加入知识库','把这些区别整理入库'])
    assert.equal(requestsKnowledge(prompt),true,prompt);
});

test('知识草稿在同一存档会话内不按账号隔离',()=>{
  const proposals=new KnowledgeProposals();
  const preview=proposals.present(SCOPE,{summaryModel:MODEL,summary:'共享理论',theory:true,prompt:'请入库',evidence:[]});
  const code=preview.match(/确认理论入库 ([a-f0-9]{8})/)![1];
  const result=proposals.take({...SCOPE,owner:2},`确认理论入库 ${code}`);
  assert.ok('report' in result);
});

test('草稿逐版确认，理论直存，普通稿审核记录共享', async t => {
  initializeSqliteManager(':memory:');
  const db=getOniStore().memory;
  const dir=mkdtempSync(join(tmpdir(),'oni-consent-'));
  t.after(()=>{getSqliteManager().close();rmSync(dir,{force:true,recursive:true});});
  const shared=new SharedLibrary(dir);
  const queue=new ReviewQueue();
  const open=(scope=SCOPE)=>new MemoryShelf({...scope},shared,db,randomUUID(),'审核模型');
  const sessions:string[]=[];
  const game={
    memoryContext:async()=>({...SCOPE}),training:async()=>({enabled:false,delivered:false}),
    status:async()=>({state:'playing' as const,message:'ok'}),
    async call(){throw Error('纯知识对话不能操作游戏');},
  };
  const memory=(prompt:string, scope=SCOPE, player=true)=>new TaskMemory(open(scope),queue,
    async()=>({async createSession(definition) {
      assert.ok(definition.instructions.includes(documentGuide()));
      sessions.push(definition.id);
      return {async generate(){return {text:definition.id==='oni_librarian_intake'
        ? '{"ready":true}' : '{"reason":"文档已有覆盖","entries":[]}' };}};
    }}),game,prompt,true,async()=>{},()=>{},MODEL,player);
  const report={summaryModel:MODEL,summary:'核对当前设备的出力。',theory:true};
  for (const prompt of ['请查现场','请不要记住','这个问题应当如何入库？']) {
    const task=memory(prompt);
    assert.equal((await task.invoke('oni_report',report)).ok,false);
    assert.equal((await task.invoke('oni_script_submit',{...report,theory:undefined})).ok,false);
    task.close(true);
  }
  const noDraft=memory('请记住这段讲解');
  noDraft.close(true);
  const developer=memory('请帮我入库',SCOPE,false);
  assert.equal((await developer.invoke('oni_report',report)).ok,false);
  assert.equal(open().catalog().length,0);
  assert.deepEqual(sessions,[]);

  /** 模拟两次助手整理和玩家的独立后续消息。确认本身不需要模型。 */
  async function run(prompt:string, summary?:string) {
    const instance=memory(prompt);
    return runOniTask({
      prompt, control:false, signal:AbortSignal.timeout(5000),transport:game,
      emit:()=>{},draftDirectory:dir,openMemory:async()=>instance,
      runtime:async()=>({async createSession(definition,bindings) {
        assert.ok(definition.instructions.includes(documentGuide()));
        assert.match(definition.instructions,/最终确认/);
        return {async generate(input){
          assert.ok(summary,'确认不能调用助手');
          if (prompt.startsWith('修正')) {
            assert.match(input,/需注明本次工况/);
            assert.match(input,/先看入口/);
          }
          const call=bindings!.handlers!.lila_oni_mcp;
          const result=await call({method:'oni_report',argumentsJson:JSON.stringify({
            ...report,title:'流量核对',summary,tags:['流量'],
          })}) as {ok:boolean};
          assert.equal(result.ok,true);
          return {text:'已整理，请核对。'};
        }};
      }}),
    });
  }
  const first=await run('请将我传授的流量原理入库','先看入口');
  const code=first.text.match(/确认理论入库 ([a-f0-9]{8})/)![1];
  for (const scope of [{...SCOPE,session:'two'},{...SCOPE,saveId:'b'}]) {
    const other=await memory('确认理论入库 '+code, scope).playerReply();
    assert.ok(other && 'text' in other && /失效/.test(other.text));
  }
  assert.equal((await memory('确认理论入库 '+code,SCOPE,false).playerReply() as {text:string}).text,'只有玩家可以处理知识草稿。');
  assert.match((await run('确认入库 '+code)).text,/核对草稿类型/);
  assert.match((await run('确认理论入库 '+code+' 还有补充')).text,/核对草稿类型/);
  const revised='先看入口，再核实本次工况。\r\n保留换行和限定。';
  const second=await run('修正 '+code+' 需注明本次工况',revised);
  const command=second.text.match(/确认理论入库 [a-f0-9]{8}/)![0];
  assert.match((await run('确认理论入库 '+code)).text,/失效/);
  assert.equal(open().catalog().length,0);
  assert.match((await run(command)).text,/已按确认原文/);
  assert.match((await run(command)).text,/失效/);
  assert.deepEqual(sessions,[]);
  const [card]=open().catalog();
  assert.equal(card.text,revised);
  assert.equal(card.theory,true);
  assert.equal(card.layer,'foundation');
  assert.equal(card.summaryModel,MODEL);
  assert.equal(open().history(card.id,card.layer)[0].actor,'teaching');
  const normal=memory('请将本次设备经验整理入库');
  assert.equal((await normal.invoke('oni_report',{...report,theory:false})).ok,true);
  const preview=normal.presentDrafts('');
  normal.close(true);
  assert.deepEqual(sessions,['oni_librarian_intake']);
  assert.equal(db.rejections(1).length,0);
  const submitted=await run(preview.match(/确认入库 [a-f0-9]{8}/)![0]);
  assert.match(submitted.text,/尚未入库/);
  await queue.drain();
  assert.deepEqual(sessions,['oni_librarian_intake','oni_librarian']);
  const history=rejectedSubmissions(db,1,null).rejected;
  assert.equal(history.length,1);
  assert.equal(history[0].reason,'文档已有覆盖');
  assert.equal(history[0].report.summary,report.summary);
  assert.equal(history[0].reviewer,'审核模型');
  assert.equal(rejectedSubmissions(db,2,null).rejected.length,1);
  assert.equal(db.pendingReviewCount(1),0);
  assert.equal(open().catalog().length,1);

  // 指引每次前置，索引和正文必须由助手按需获取，不借用知识库注入。
  const text='甲'.repeat(13000)+'结尾有效条件';
  const metadata={title:'管道设计',keywords:['管道','气桥'],summary:'用于辨别并联回流'};
  const {id}=shared.documents.change({action:'create', ...metadata, text});
  shared.documents.change({action:'create',title:'独立主题',keywords:['Hatch'],summary:'无关摘要',text:'无关正文'});
  const query='请用文档回答管道问题';
  assert.deepEqual(open().context('管道设计'),[]);
  assert.deepEqual(open().search(id),[]);
  const read=await runOniTask({
    prompt:query,control:false,signal:AbortSignal.timeout(5000),transport:game,emit:()=>{},
    draftDirectory:dir,openMemory:async()=>memory(query),
    runtime:async()=>({async createSession(definition,bindings) {
      assert.ok(definition.instructions.startsWith(documentGuide()));
      assert.doesNotMatch(definition.instructions,/用于辨别并联回流|无关摘要|结尾有效条件/);
      return {async generate(input){
        assert.doesNotMatch(input,/用于辨别并联回流|无关摘要|结尾有效条件/);
        const use = async (args:object) => bindings!.handlers!.lila_oni_mcp({
          method:'oni_documents',argumentsJson:JSON.stringify(args),
        }) as Promise<{ok:boolean;result:string}>;
        const matches=await use({op:'search',query:'气桥'});
        assert.equal(matches.ok,true);
        assert.deepEqual(JSON.parse(matches.result).entries,[{...metadata,id}]);
        const result=await use({op:'read',id});
        assert.deepEqual(JSON.parse(result.result),{...metadata,id,text});
        assert.equal((await use({op:'delete',id})).ok,false);
        return {text:'已读到文末'};
      }};
    }}),
  });
  assert.equal(read.text,'已读到文末');
  const library=manageLibrary(open(),db);
  assert.equal(library.entries?.some(row=>row.id===id),false);
  const proposal={prompt:'请将余量经验入库',summary:'管道抽样',summaryModel:MODEL,evidence:[]};
  for (const verdict of [{},{uncovered:true,supplementsDocuments:false},{uncovered:false,supplementsDocuments:true},
    {uncovered:true,supplementsDocuments:true}]) {
    const decision=await review(open(),proposal,{
      async createSession(definition,bindings){
        assert.ok(definition.instructions.startsWith(documentGuide()));
        assert.deepEqual(Object.keys(definition.tools!),['oni_documents']);
        return {async generate(input){
          assert.deepEqual(JSON.parse(input).documentMatches,[{...metadata,id}]);
          assert.doesNotMatch(input,/结尾有效条件|无关摘要|无关正文/);
          assert.doesNotMatch(JSON.stringify(JSON.parse(input).editableIds),new RegExp(id));
          const tool=bindings!.handlers!.oni_documents;
          assert.equal((await tool({op:'update',id,text:'改写'}) as {ok:boolean}).ok,false);
          assert.equal((await tool({op:'read',id,path:'../guide.md'}) as {ok:boolean}).ok,false);
          assert.deepEqual(await tool({op:'read',id}),{ok:true,data:{id,...metadata,text}});
          return {text:JSON.stringify({...verdict,reason:'检查覆盖和补充价值',entries:[ENTRY]})};
        }};
      },
    },new OniUsage());
    assert.equal(decision.entries.length,Number(!!verdict.uncovered && !!verdict.supplementsDocuments));
  }
  assert.equal(db.rejections(1).length,4);
  for(let i=0;i<22;i++)db.recordRejection(1,randomUUID(),JSON.stringify({report:{summary:'编号'+i}}));
  const page=rejectedSubmissions(db,1,null);
  assert.equal(page.rejected.length,20);
  const next=rejectedSubmissions(db,1,String(page.next));
  assert.equal(next.rejected.length,6);
  assert.equal(new Set([...next.rejected,...page.rejected].map(row=>row.id)).size,26);

  // 管理员只看摘要就放行时，宿主仍拦截并保存原因。
  const refused=await review(open(),proposal,{
    async createSession(){
      return {async generate(){
        return {text:JSON.stringify({uncovered:true,supplementsDocuments:true,reason:'只读摘要',entries:[ENTRY]})};
      }};
    },
  },new OniUsage());
  assert.deepEqual(refused.entries,[]);
  assert.match(rejectedSubmissions(db,1,null).rejected[0].reason,/未阅读原文/);
  assert.equal(shared.documents.read(id).text,text);
});

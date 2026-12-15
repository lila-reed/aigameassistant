import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { PlanDrafts } from '../ai_game_helper/lila_oni_mcp/plan_drafts.js';
import { draftUsage } from '../ai_game_helper/lila_oni_mcp/plan_versions.js';

const SOURCE = {owner:7,saveId:'a'.repeat(32),session:'b'.repeat(32),planLinked:true,planRefs:{}};
const ITEM = {kind:'macro',title:'制氧',goal:'供氧',status:'open',next:'检查',acceptance:'正常'};
const PUT = {op:'put',id:'oxygen',version:0,item:ITEM};
const READ = {op:'read',id:'oxygen'};

test('仅恢复存档头指定的版本，回退后沿用的草稿可对照原版本，缺失或损坏不串档', async t=>{
  const root=mkdtempSync(join(tmpdir(),'oni-versions-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const source=new PlanDrafts(SOURCE,root);
  const heads=join(root,'heads',SOURCE.saveId,SOURCE.session);
  const head=join(heads,'1.ref');
  const hash=()=>readFileSync(head,'utf8');
  const path=(key:string)=>join(root,'saves',SOURCE.saveId,'versions',key+'.json');
  assert.ok(source.run(PUT,SOURCE).ok);
  const old=hash();
  writeFileSync(join(heads,'1.'+old+'.saved'),'');
  assert.ok(source.run({...PUT,version:1},SOURCE).ok);
  const temp=hash();
  assert.ok(source.run({...PUT,version:2,item:{...ITEM,title:'新方案'}},SOURCE).ok);
  assert.ok(!existsSync(path(temp)));
  assert.equal((await draftUsage(root)).bytes,statSync(path(old)).size+statSync(path(hash())).size+64);
  assert.match(new PlanDrafts(SOURCE,root).brief(),/新方案/);
  const dest={...SOURCE,session:'c'.repeat(32),planRefs:{1:old}};
  const target=new PlanDrafts(dest,root);
  assert.match(target.brief(),/制氧/);
  assert.match(new PlanDrafts({...dest,owner:8},root).brief(),/制氧/);
  assert.equal(new PlanDrafts({...dest,planRefs:{}},root).brief(),'');
  assert.equal(source.carryTo(target).checkpointItems,1);
  assert.match(target.brief(),/新方案/);
  assert.match(JSON.stringify(target.run({...READ,view:'checkpoint'},dest)),/制氧/);
  assert.ok(!target.run({...PUT,view:'checkpoint',version:3},dest).ok);
  writeFileSync(path(old),'{}');
  assert.match(JSON.stringify(target.run({...READ,view:'checkpoint'},dest)),/校验失败/);
  rmSync(path(old));
  assert.match(JSON.stringify(target.run({...READ,view:'checkpoint'},dest)),/本机缺少/);
});

test('按 UTF-8 实际字节拒写且指针不变，配置调低后可以原子清理',async t=>{
  const root=mkdtempSync(join(tmpdir(),'oni-limit-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const drafts=new PlanDrafts(SOURCE,root,650);
  assert.ok(drafts.run(PUT,SOURCE).ok);
  const before=await draftUsage(root);
  const failed=drafts.run({...PUT,version:1,item:{...ITEM,title:'中'.repeat(180)}},SOURCE);
  assert.equal(failed.ok,false);
  assert.match(JSON.stringify(failed.data),/必须先清理.*简化/);
  assert.deepEqual(await draftUsage(root),before);
  assert.ok(new PlanDrafts(SOURCE,root).run({...PUT,id:'water'},SOURCE).ok);
  const reduced=new PlanDrafts(SOURCE,root,230);
  assert.ok(!reduced.run({op:'delete',id:'water',version:1},SOURCE).ok);
  assert.ok(reduced.run({op:'batch',changes:['oxygen','water'].map(id=>({id,version:1,remove:true}))},SOURCE).ok);
  assert.equal(reduced.brief(),'');
});

test('旧档迁移后不同会话独立，新版空档不会借用旧草稿',t=>{
  const root=mkdtempSync(join(tmpdir(),'oni-migrate-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const old={...SOURCE,planLinked:false,planRefs:undefined};
  assert.ok(new PlanDrafts(old,root).run(PUT,old).ok);
  assert.equal(new PlanDrafts(SOURCE,root).brief(),'');
  const first={...SOURCE,planLinked:false};
  const second={...first,session:'e'.repeat(32)};
  const original=new PlanDrafts(first,root);
  assert.match(original.brief(),/制氧/);
  assert.match(new PlanDrafts(second,root).brief(),/制氧/);
  assert.ok(original.run({...PUT,version:1},first).ok);
  assert.match(new PlanDrafts(second,root).brief(),/制氧/);
});

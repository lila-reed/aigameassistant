import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { DocumentLibrary, documentGuide, guideFile } from '../ai_game_helper/lila_oni_mcp/documents.js';

const META = { title: '液泵维护', keywords: ['LiquidPump', '管道'], summary: '检查液泵管道和供电。' };

function tempRoot(t: { after(callback: () => void): void }) {
  const root = mkdtempSync(join(tmpdir(), 'oni-document-library-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('空临时库无隐式正式库数据，写入时初始化独立索引和正文目录', t => {
  const root = tempRoot(t);
  const docs = new DocumentLibrary(root);
  mkdirSync(docs.documentsPath);
  writeFileSync(join(docs.documentsPath, '.gitkeep'), '');
  assert.equal(docs.indexPath, resolve(root, 'index.json'));
  assert.ok(resolve(docs.indexPath) === docs.indexPath);
  assert.deepEqual(docs.list(), []);
  assert.deepEqual(docs.search('LiquidPump'), []);
  assert.equal(existsSync(docs.indexPath), false, '只读空库不会自动创建文件');

  const text = '# 正文\n\n保持换行和 Markdown 格式。\n';
  const { id } = docs.change({ action: 'create', ...META, text });
  assert.match(id, /^[0-9a-f-]{36}$/i);
  assert.deepEqual(JSON.parse(readFileSync(docs.indexPath, 'utf8')).map((row: { id: string }) => row.id), [id]);
  assert.equal(docs.read(id).text, text);
  assert.equal(docs.list()[0].path, resolve(root, 'documents', `${id}.md`));
  assert.equal(existsSync(docs.list()[0].path), true);
  assert.deepEqual(readdirSync(resolve(root, 'documents')).filter(name => name.endsWith('.md')), [`${id}.md`]);
});

test('create/update/delete preserves body, enforces version concurrency and removes transaction files', t => {
  const root = tempRoot(t);
  const first = new DocumentLibrary(root);
  const second = new DocumentLibrary(root);
  const original = '# 原文\n\n第一版正文。\n';
  const { id } = first.change({ action: 'create', ...META, text: original });
  const initial = first.read(id);
  assert.equal(initial.version, first.list()[0].version);

  const updatedText = '# 新标题\n\n更新后的正文，保留换行。\n';
  first.change({ action: 'update', id, version: initial.version, title: '液泵维护新版', keywords: ['LiquidPump'], summary: '新版摘要', text: updatedText });
  const updated = second.read(id);
  assert.equal(updated.text, updatedText);
  assert.notEqual(updated.version, initial.version);
  assert.throws(
    () => second.change({ action: 'update', id, version: initial.version, ...META, text: '旧版本覆盖' }),
    /已变更/,
  );

  first.change({ action: 'delete', id, version: updated.version });
  assert.deepEqual(first.list(), []);
  assert.throws(() => first.read(id), /找不到/);
  assert.deepEqual(readdirSync(resolve(root, 'documents')).filter(name => name.endsWith('.md')), []);
  assert.deepEqual(readdirSync(root).sort(), ['documents', 'index.json']);
});

test('索引替换失败时回滚正文，并清除临时文件和写锁', t => {
  const root = tempRoot(t);
  const docs = new DocumentLibrary(root);
  const internals = docs as unknown as { replaceIndex(temp: string): void };
  const replaceIndex = internals.replaceIndex;
  internals.replaceIndex = () => { throw new Error('模拟索引写入失败'); };
  assert.throws(() => docs.change({ action: 'create', ...META, text: '创建时正文' }), /模拟索引写入失败/);
  assert.equal(existsSync(docs.indexPath), false);
  assert.deepEqual(readdirSync(docs.documentsPath), []);
  assert.deepEqual(readdirSync(root), ['documents']);

  internals.replaceIndex = replaceIndex;
  const { id } = docs.change({ action: 'create', ...META, text: '原始正文' });
  const original = docs.read(id);
  internals.replaceIndex = () => { throw new Error('模拟索引写入失败'); };
  assert.throws(
    () => docs.change({ action: 'update', id, version: original.version, ...META, text: '新正文' }),
    /模拟索引写入失败/,
  );
  assert.equal(docs.read(id).text, '原始正文');
  assert.deepEqual(readdirSync(docs.documentsPath).filter(name => name !== '.gitkeep'), [`${id}.md`]);
  assert.deepEqual(readdirSync(root).sort(), ['documents', 'index.json']);
});

test('检索只匹配索引字段并返回最多八条，不暴露路径或正文', t => {
  const root = tempRoot(t);
  const docs = new DocumentLibrary(root);
  const bodyOnly = 'BODYONLYWORD';
  docs.change({ action: 'create', title: '水泵资料', keywords: ['液泵'], summary: '水路检查', text: bodyOnly });
  assert.deepEqual(docs.search(bodyOnly), []);
  assert.throws(() => docs.search('x'.repeat(161)), /160/);

  for (let index = 0; index < 10; index++) {
    docs.change({ action: 'create', title: `水路主题 ${index}`, keywords: ['给水'], summary: '缺氧管线核对', text: 'private body' });
  }
  const result = docs.search('水路');
  assert.equal(result.length, 8);
  assert.ok(result.every(row => Object.keys(row).sort().join(',') === 'id,keywords,summary,title'));
  assert.ok(!JSON.stringify(result).includes('private body'));
  assert.ok(!JSON.stringify(result).includes(resolve(root, 'documents')));
});

test('隔离不同根目录，拒绝索引格式错误、文件错位和越权变更字段', t => {
  const rootA = tempRoot(t);
  const rootB = tempRoot(t);
  const a = new DocumentLibrary(rootA);
  const b = new DocumentLibrary(rootB);
  a.change({ action: 'create', ...META, text: 'A 的正文' });
  assert.equal(b.list().length, 0);
  assert.throws(() => a.change({ action: 'create', ...META, text: '额外字段', path: 'C:\\private' }), /字段无效/);

  const broken = new DocumentLibrary(join(rootB, 'broken'));
  mkdirSync(broken.root);
  writeFileSync(broken.indexPath, '{bad json');
  assert.throws(() => broken.list(), /JSON 格式无效/);

  const missingBody = new DocumentLibrary(join(rootB, 'missing-body'));
  mkdirSync(missingBody.root);
  const id = randomUUID();
  writeFileSync(missingBody.indexPath, JSON.stringify([{ id, ...META }]));
  assert.throws(() => missingBody.list(), /documents 目录不存在/);

  const orphan = new DocumentLibrary(join(rootB, 'orphan'));
  mkdirSync(join(orphan.root, 'documents'), { recursive: true });
  writeFileSync(orphan.indexPath, '[]');
  writeFileSync(join(orphan.documentsPath, `${randomUUID()}.md`), 'orphan');
  assert.throws(() => orphan.list(), /没有对应的索引记录/);
});

test('拒绝超限正文和符号链接，并在失败后清理临时锁', t => {
  const root = tempRoot(t);
  const docs = new DocumentLibrary(root);
  assert.throws(() => docs.change({ action: 'create', ...META, text: '长'.repeat(24_001) }), /24000/);
  assert.deepEqual(readdirSync(root), [], '校验失败前不写入索引、正文或锁');

  const { id } = docs.change({ action: 'create', ...META, text: '正常正文' });
  const version = docs.read(id).version;
  try {
    const path = docs.read(id).path;
    const outside = join(root, 'outside.md');
    writeFileSync(outside, '外部文件');
    unlinkSync(path);
    symlinkSync(outside, path);
    assert.throws(() => docs.list(), /符号链接/);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
  }
  rmSync(docs.documentsPath, { recursive: true, force: true });
  assert.throws(() => docs.change({ action: 'delete', id, version }), /缺少 Markdown 正文/);
  assert.ok(!existsSync(`${docs.indexPath}.lock`), '失败后释放写锁');
});

test('Agent 指引只返回正文，管理页读取独立 guide.md 的绝对路径', () => {
  const guide = guideFile();
  assert.equal(guide.path, resolve(guide.path));
  assert.match(guide.path, /oni_library[\\/]guide\.md$/i);
  assert.ok(guide.text.length > 0);
  const injected = documentGuide();
  assert.match(injected, /开始工作前必须先阅读/);
  assert.match(injected, /文档库优先于普通知识库/);
  assert.doesNotMatch(injected, /图书馆管理员|所有 Agent|oni_\w+|argumentsJson|主动要求|入库|审核流程/);
  assert.ok(injected.includes(guide.text));
  assert.ok(!injected.includes(guide.path));
});

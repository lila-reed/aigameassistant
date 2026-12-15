import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DocumentLibrary } from '../ai_game_helper/lila_oni_mcp/documents.js';
import {
  prepareTrainingDocument,
  publishTrainingDocument,
  TRAINING_DOCUMENT_TOOL,
  type TrainingDocumentDraft,
} from '../ai_game_helper/lila_oni_mcp/training_documents.js';

const CONTENT = {
  title: '液泵支路维护',
  keywords: ['LiquidPump', '管道'],
  summary: '按状态检查液泵、管路和供电。',
  text: '# 液泵维护\n\n检查现场状态，再核对管路与供电。\n',
};

function fixture(t: { after(callback: () => void): void }) {
  const root = mkdtempSync(join(tmpdir(), 'oni-training-docs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, library: new DocumentLibrary(root) };
}

test('拟稿工具只提供新增/整篇修订字段，不向模型开放 action、version 或路径', () => {
  assert.equal(TRAINING_DOCUMENT_TOOL.handler, 'oni_document_draft');
  const schema = TRAINING_DOCUMENT_TOOL.inputSchema as {
    additionalProperties: boolean;
    properties: Record<string, unknown>;
    required: string[];
  };
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(Object.keys(schema.properties).sort(), ['id', 'keywords', 'summary', 'text', 'title']);
  assert.deepEqual(schema.required, ['title', 'keywords', 'summary', 'text']);
  const output = TRAINING_DOCUMENT_TOOL.outputSchema as { required: string[]; properties: Record<string, unknown> };
  assert.deepEqual(output.required, ['ok', 'data']);
  assert.deepEqual(Object.keys(output.properties).sort(), ['data', 'ok']);
  assert.match(TRAINING_DOCUMENT_TOOL.description, /玩家确认/);
});

test('prepare 只验证并生成草稿，不写索引或正文；人工确认后才发布', t => {
  const { root, library } = fixture(t);
  const before = readdirSync(root);
  const draft = prepareTrainingDocument(CONTENT, library, new Map());
  assert.deepEqual(draft, CONTENT);
  assert.deepEqual(readdirSync(root), before);
  assert.deepEqual(library.list(), []);

  const published = publishTrainingDocument(draft, library);
  assert.ok(published.id);
  assert.equal(library.read(published.id).text, CONTENT.text);
});

test('创建拟稿拒绝重名标题，更新拟稿必须有本轮读取记录', t => {
  const { library } = fixture(t);
  const { id } = library.change({ action: 'create', ...CONTENT });
  assert.throws(() => prepareTrainingDocument(CONTENT, library, new Map()), /同名/);
  assert.throws(
    () => prepareTrainingDocument({ ...CONTENT, title: '修订标题', id }, library, new Map()),
    /本轮先读取/,
  );

  const read = library.read(id);
  const update = prepareTrainingDocument(
    { ...CONTENT, title: '修订标题', text: '# 完整新稿\n\n整体替换原文。' , id },
    library,
    new Map([[read.id, read.version]]),
  );
  assert.equal(update.id, id);
  assert.equal(update.version, read.version);
  assert.equal(update.text, '# 完整新稿\n\n整体替换原文。');
});

test('读取后文档被修改时拒绝拟稿及发布的过期版本', t => {
  const { library } = fixture(t);
  const { id } = library.change({ action: 'create', ...CONTENT });
  const firstRead = library.read(id);
  const reads = new Map([[id, firstRead.version]]);
  const draft = prepareTrainingDocument({ ...CONTENT, title: '拟定修订', id }, library, reads);

  library.change({ action: 'update', id, version: firstRead.version, ...CONTENT, title: '已由他人修订' });
  assert.throws(() => prepareTrainingDocument({ ...CONTENT, id }, library, reads), /已发生变化/);
  assert.throws(() => publishTrainingDocument(draft, library), /已变更/);
});

test('严格拒绝模型注入的额外字段、越长字段和错误更新编号', t => {
  const { root, library } = fixture(t);
  for (const input of [
    { ...CONTENT, path: 'C:\\private\\secret.md' },
    { ...CONTENT, action: 'delete' },
    { ...CONTENT, version: '0'.repeat(64) },
    { ...CONTENT, id: '../outside' },
  ]) assert.throws(() => prepareTrainingDocument(input, library, new Map()));
  assert.throws(() => prepareTrainingDocument({ ...CONTENT, title: '超长'.repeat(51) }, library, new Map()), /标题/);
  assert.throws(() => prepareTrainingDocument({ ...CONTENT, text: 'x'.repeat(24_001) }, library, new Map()), /正文/);
  assert.deepEqual(readdirSync(root), [], '所有无效输入均没有落盘副作用');
});

test('发布的更新仍由 DocumentLibrary 原子校验且整篇替换', t => {
  const { library } = fixture(t);
  const { id } = library.change({ action: 'create', ...CONTENT });
  const original = library.read(id);
  const draft: TrainingDocumentDraft = prepareTrainingDocument(
    { ...CONTENT, title: '整篇修订稿', text: '# 全文替换', id },
    library,
    new Map([[id, original.version]]),
  );
  publishTrainingDocument(draft, library);
  assert.equal(library.read(id).text, '# 全文替换');
});

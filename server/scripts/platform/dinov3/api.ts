import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { MAX_BATCH, MAX_CLASSES, MAX_SAMPLES } from './classifier.js';
import { generatedKey } from './catalog.js';
import { DatasetError } from './dataset.js';
import { InvalidImage } from './encoder.js';
import { DinoConflict, type DinoService } from './service.js';

const label = z.string().trim().min(1).max(32).regex(/^[^\x00-\x1f\x7f]+$/);
const ref = z.union([label, z.string().regex(generatedKey)]);
const sampleLabel = z.union([ref, z.array(ref).min(1).max(MAX_CLASSES).transform(names => [...new Set(names)].join('\n'))]);
const image = z.string().min(4).max(2 * 1024 * 1024).base64();
const id = z.string().regex(/^[a-f0-9]{64}$/);
const threshold = z.number().min(0).max(1);
const region = z.strictObject({
  x: threshold, y: threshold, width: z.number().positive().max(1), height: z.number().positive().max(1),
}).refine(r => r.x + r.width <= 1 + 1e-9 && r.y + r.height <= 1 + 1e-9);
const photos = z.strictObject({
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().min(1).max(96).default(24),
  unused: z.literal('1').optional(),
});
const revision = z.int().nonnegative().optional();
const page = z.strictObject({
  offset: z.coerce.number().int().min(0).max(MAX_SAMPLES).default(0),
  limit: z.coerce.number().int().min(1).max(96).default(24),
  order: z.enum(['new', 'old']).optional(), category: z.union([label, z.literal('')]).optional(),
  label: ref.optional(), split: z.enum(['train', 'validation']).optional(),
  mistakes: z.literal('1').optional().transform(value => value === '1'),
  errorType: z.enum(['fp', 'fn']).optional(), errorLabel: ref.optional(),
}).refine(filter => filter.errorLabel || filter.errorType
  ? Boolean(filter.mistakes && filter.errorLabel && filter.errorType) : true);
const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['start', 'stop', 'cancel']) }),
  z.strictObject({ action: z.literal('train'), method: z.enum(['centroid', 'linear']).optional(),
    rebuild: z.boolean().optional(), threshold: threshold.optional() }),
  z.strictObject({ action: z.literal('group'), name: label, previous: label.optional(), exclusive: z.boolean(), region: region.nullable().optional() }),
  z.strictObject({ action: z.literal('dropGroup'), name: label }),
  z.strictObject({ action: z.literal('configure'), name: label, previous: ref.optional(),
    category: z.union([label, z.literal('')]), threshold: threshold.nullable() }),
  z.strictObject({ action: z.literal('importLabels'), names: z.array(label).min(1).max(MAX_CLASSES),
    category: z.union([label, z.literal('')]), threshold: threshold.nullable() }),
  z.strictObject({ action: z.literal('move'), name: ref, kind: z.enum(['group', 'label']), direction: z.enum(['up', 'down']) }),
  z.strictObject({ action: z.literal('batch'), ids: z.array(id).min(1).max(MAX_BATCH), revision,
    operation: z.enum(['add', 'remove', 'delete', 'train', 'validation']), label: ref.optional() }),
  z.strictObject({ action: z.enum(['createProfile', 'renameProfile']), name: z.string().trim().min(1).max(64) }),
  z.strictObject({ action: z.literal('photo'), image }),
  z.strictObject({ action: z.literal('assign'), ids: z.array(id).min(1).max(MAX_BATCH), label: sampleLabel, validation: z.boolean().optional(), revision }),
  z.strictObject({ action: z.literal('removePhotos'), ids: z.array(id).min(1).max(MAX_BATCH) }),
  z.strictObject({ action: z.literal('windows') }),
  z.strictObject({ action: z.literal('capture'), handle: z.string().regex(/^[1-9][0-9]{0,9}$/),
    pid: z.int().positive().max(0xffffffff) }),
  z.strictObject({ action: z.literal('label'), label: ref, saved: z.boolean() }),
  z.strictObject({ action: z.literal('sample'), label: sampleLabel, image, validation: z.boolean().optional() }),
  z.strictObject({ action: z.literal('edit'), id, label: sampleLabel.nullable(), revision }),
  z.strictObject({ action: z.literal('predict'), image, threshold: threshold.optional() }),
]);

/** 同源限制由平台统一执行。样本只能以内容摘要查询，不提供目录或本机路径访问。 */
export async function dinoApi(service: DinoService, request: IncomingMessage, url: URL, response: ServerResponse) {
  const json = (status: number, body: unknown) =>
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
  try {
    const brief = url.searchParams.get('brief') === '1';
    const query = new URLSearchParams(url.searchParams);
    const profile = query.get('profile') ?? '1';
    if (!/^[1-9]\d*$/.test(profile) || !Number.isSafeInteger(+profile) || query.getAll('profile').length > 1) {
      return json(400, { error: '分类器编号无效。' });
    }
    query.delete('profile');
    service = service.forProfile(+profile);
    if (request.method === 'GET') {
      if (url.pathname === '/api/dinov3/profiles') return json(200, service.profiles());
      if (url.pathname === '/api/dinov3/gallery') {
        const parsed = photos.safeParse(Object.fromEntries(query));
        if (!parsed.success) return json(400, { error: '图库分页参数无效。' });
        return json(200, service.photos(parsed.data.offset, parsed.data.limit, Boolean(parsed.data.unused)));
      }
      if (url.pathname === '/api/dinov3/catalog') return json(200, service.catalog());
      if (url.pathname === '/api/dinov3/report') return json(200, service.report());
      if (url.pathname === '/api/dinov3/export') {
        const model = service.exportModel();
        response.setHeader('Content-Disposition', 'attachment; filename="dinov3_classifier.json"');
        return json(200, model);
      }
      if (url.pathname === '/api/dinov3/samples') {
        const parsed = page.safeParse(Object.fromEntries(query));
        if (!parsed.success) return json(400, { error: '请检查筛选和分页参数。' });
        return json(200, service.page(parsed.data));
      }
    }
    if (url.pathname !== '/api/dinov3') {
      const match = /^\/api\/dinov3\/(samples|gallery)\/([a-f0-9]{64})$/.exec(url.pathname);
      const jpeg = match && request.method === 'GET' && (match[1] === 'gallery' ? service.photo(match[2]) : service.image(match[2]));
      if (!jpeg) return json(404, { error: '找不到样本。' });
      return response.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(jpeg);
    }
    if (request.method === 'GET') return json(200, service.status(brief));
    if (request.method !== 'POST') return json(405, { error: '请求方法无效。' });
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
      return json(415, { error: '请使用 JSON 请求。' });
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 2 * 1024 * 1024 + 1024) return json(413, { error: '截图过大，请缩小后重试。' });
      chunks.push(chunk);
    }
    let payload;
    try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { return json(400, { error: '请求格式无效。' }); }
    const result = command.safeParse(payload);
    if (!result.success) return json(400, { error: '请检查截图、标签或操作参数。' });
    const data = result.data;
    if (data.action === 'windows' || data.action === 'capture') {
      if (request.headers.origin !== url.origin) return json(403, { error: '请从本机训练页选择目标窗口。' });
      return json(200, await service.windowSource(data.action === 'capture' ? data : undefined));
    }
    switch (data.action) {
      case 'createProfile': {
        const created = service.createProfile(data.name);
        return json(200, { ...service.status(brief), created });
      }
      case 'renameProfile': service.renameProfile(data.name); break;
      case 'photo': await service.add(null, data.image); break;
      case 'assign': service.assign(data.ids, data.label, data.validation, data.revision); break;
      case 'removePhotos': service.removePhotos(data.ids); break;
      case 'start': service.start(); break;
      case 'stop': await service.stop(); break;
      case 'train': service.train(data.method, data.rebuild, data.threshold); break;
      case 'configure': case 'move': case 'group': case 'dropGroup': service.configure(data); break;
      case 'importLabels': {
        const changed = service.importLabels(data.names, data.category, data.threshold);
        return json(200, { ...service.status(brief), changed });
      }
      case 'batch': {
        const changed = service.batch(data.ids, data.operation, data.label, data.revision);
        return json(200, { ...service.status(brief), changed });
      }
      case 'cancel': service.cancel(); break;
      case 'label': service.setCustomLabel(data.label, data.saved); break;
      case 'sample': await service.add(data.label, data.image, data.validation); break;
      case 'edit': service.edit(data.id, data.label, data.revision); break;
      case 'predict': return json(200, await service.predict(data.image, data.threshold));
    }
    return json(data.action === 'start' || data.action === 'train' ? 202 : 200, service.status(brief));
  } catch (error) {
    if (error instanceof InvalidImage) return json(400, { error: error.message });
    if (error instanceof DinoConflict || error instanceof DatasetError) return json(409, { error: error.message });
    return json(500, { error: '画面识别服务异常，请检查本地数据目录或重新启动模型。' });
  }
}

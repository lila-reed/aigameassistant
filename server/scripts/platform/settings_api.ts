import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { LLMConfig } from '../../lilanode/server/scripts/llm_apis/config.js';
import { getSqliteManager } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';
import { webSubscriptions, SUBSCRIPTION_PREFIX } from '../../lilanode/server/scripts/model_access/model_routes.js';
import { SEARCH_ENTRY, searchEntries, searchSettings } from '../../lilanode/server/scripts/agent_tools/search/settings.js';
import { changeLocalSearchEntry } from './search_entries.js';
import { agentSettings } from './agent_settings.js';

const text = z.string().trim().min(1).max(200).regex(/^[^\x00-\x1f\x7f]+$/);
const id = z.int().positive();
const changes = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('key'), provider: text, apiKey: z.string().trim().min(1).max(8192).regex(/^[!-~]+$/) }),
  z.strictObject({ action: z.literal('deleteKey'), provider: text, id }),
  z.strictObject({ action: z.literal('agent'), name: text, provider: text, model: text }),
  z.strictObject({ action: z.literal('deleteAgent'), id }),
  z.strictObject({ action: z.literal('search'), change: z.discriminatedUnion('action', [
    z.strictObject({ action: z.literal('save'), id: text.optional(), value: SEARCH_ENTRY }),
    z.strictObject({ action: z.literal('activate'), id: text.nullable() }),
    z.strictObject({ action: z.literal('delete'), id: text }),
  ]) }),
]);

/** 拒绝浏览器提供的任意端点和内部密钥类型，密钥不进入响应和日志。 */
export async function settingsApi(request: IncomingMessage) {
  const config = await LLMConfig.load();
  const models = getSqliteManager().models;
  const agents = agentSettings();
  const providers = config.listProviders().filter(item => !item.id.startsWith('internal:')).map(({ id, definition }) => ({
    id, name: definition.name, model: definition.default_model, subscription: false,
  }));
  for (const sub of webSubscriptions().values()) {
    providers.push({ id: SUBSCRIPTION_PREFIX + sub.id, name: sub.name, model: sub.defaultModel, subscription: true });
  }
  const snapshot = () => ({
    providers, agents: agents.list(), search: searchSettings(), searchEntries: searchEntries(),
    keys: models.listKeys().filter(key => providers.some(item => !item.subscription && key.provider === item.id))
      .map(({ id, provider, createdAt }) => ({ id, provider, createdAt })),
  });
  if (request.method === 'GET') return snapshot();
  if (request.method !== 'POST' || request.headers['content-type']?.split(';')[0] !== 'application/json') return;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 32768) return;
    chunks.push(chunk);
  }
  const result = changes.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  if (!result.success) return;
  const change = result.data;
  if (change.action === 'search') {
    if (!changeLocalSearchEntry(change.change)) return;
  } else if (change.action === 'deleteAgent') {
    agents.remove(change.id);
  } else {
    const provider = providers.find(item => item.id === change.provider);
    if (!provider) return;
    if (change.action === 'agent') {
      agents.put(change.name, provider.id, change.model);
    } else if (provider.subscription) return;
    else if (change.action === 'key') {
      if (!models.keyIds(provider.id).some(key => models.readKey(provider.id, key) === change.apiKey)) {
        models.addKey(provider.id, change.apiKey);
      }
    } else {
      if (!models.keyIds(provider.id).includes(change.id)) return;
      models.deleteKey(change.id);
    }
  }
  return snapshot();
}

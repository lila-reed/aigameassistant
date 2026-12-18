import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { LLMConfig } from '../../lilanode/server/scripts/llm_apis/config.js';
import { getSqliteManager } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';
import { webSubscriptions, SUBSCRIPTION_PREFIX } from '../../lilanode/server/scripts/model_access/model_routes.js';
import { SEARCH_ENTRY, searchEntries, searchSettings } from '../../lilanode/server/scripts/agent_tools/search/settings.js';
import { changeLocalSearchEntry } from './search_entries.js';
import { agentSettings } from './agent_settings.js';
import { speechNamespace, speechProviders } from './speech_keys.js';
import { manageQwenVoices } from './qwen_cloud.js';

const text = z.string().trim().min(1).max(200).regex(/^[^\x00-\x1f\x7f]+$/);
const id = z.int().positive();
const apiKey = z.string().trim().min(1).max(8192).regex(/^[!-~]+$/);
const speechProvider = z.enum(speechProviders.map(row => row.id));
const speechIds = new Map(speechProviders.map(row => [speechNamespace(row.id), row.id]));
const changes = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('listQwenVoices'), id }),
  z.strictObject({ action: z.literal('saveQwenVoice'), id, voice: text.max(160).regex(/^[\w.-]+$/), name: text.max(64) }),
  z.strictObject({ action: z.literal('speechKey'), provider: speechProvider, apiKey }),
  z.strictObject({ action: z.literal('deleteSpeechKey'), provider: speechProvider, id }),
  z.strictObject({ action: z.literal('key'), provider: text, apiKey }),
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
  const snapshot = () => {
    const keys = models.listKeys();
    return {
      providers, agents: agents.list(), search: searchSettings(), searchEntries: searchEntries(),
      speechProviders,
      speechKeys: keys.flatMap(({ id, provider, createdAt }) => {
        const service = speechIds.get(provider);
        return service ? [{ id, provider: service, createdAt }] : [];
      }),
      keys: keys.filter(key => providers.some(item => !item.subscription && key.provider === item.id))
        .map(({ id, provider, createdAt }) => ({ id, provider, createdAt })),
    };
  };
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
  if (change.action === 'listQwenVoices' || change.action === 'saveQwenVoice') {
    if (!models.keyIds(speechNamespace('qwen')).includes(change.id)) return;
    return manageQwenVoices(change);
  }
  if (change.action === 'search') {
    if (!changeLocalSearchEntry(change.change)) return;
  } else if (change.action === 'deleteAgent') {
    agents.remove(change.id);
  } else if (change.action === 'agent') {
    if (!providers.some(item => item.id === change.provider)) return;
    agents.put(change.name, change.provider, change.model);
  } else {
    const provider = change.action === 'speechKey' || change.action === 'deleteSpeechKey'
      ? speechNamespace(change.provider)
      : providers.find(item => !item.subscription && item.id === change.provider)?.id;
    if (!provider) return;
    const ids = models.keyIds(provider);
    if (change.action === 'key' || change.action === 'speechKey') {
      if (!ids.some(key => models.readKey(provider, key) === change.apiKey)) models.addKey(provider, change.apiKey);
    } else {
      if (!ids.includes(change.id)) return;
      models.deleteKey(change.id);
    }
  }
  return snapshot();
}

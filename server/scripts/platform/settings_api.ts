import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { LLMConfig } from '../../lilanode/server/scripts/llm_apis/config.js';
import { getSqliteManager } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';
import { webSubscriptions, SUBSCRIPTION_PREFIX } from '../../lilanode/server/scripts/model_access/model_routes.js';
import { getSuperGrok, isSuperGrokModel, SUPERGROK_DEFAULT_MODEL } from '../../lilanode/server/scripts/model_access/supergrok.js';
import { grokLogins, subscriptionNameInUse } from './grok_login.js';
import { queryConnection } from './connection_query.js';
import { SEARCH_ENTRY, searchEntries, searchSettings } from '../../lilanode/server/scripts/agent_tools/search/settings.js';
import { changeLocalSearchEntry } from './search_entries.js';
import { agentSettings } from './agent_settings.js';
import { agentConnections, probeAgent } from './agent_probe.js';
import { speechNamespace, speechProviders } from './speech_keys.js';
import { manageQwenVoices } from './qwen_cloud.js';
import { randomUUID } from 'node:crypto';
import { DeviceLoginManager } from '../../lilanode/server/scripts/agent_tools/codex/device_login.js';
import { isChatGptLoggedIn, logoutWebSubscription } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';

// 单用户平台。设备码只随持有随机任务编号的轮询返回，不进入设置快照。
const LOCAL_OWNER = 1;
export const subscriptionLogins = new DeviceLoginManager();
let activeLogin: { account: string; task: string } | undefined;
const removing = new Set<string>();
function loggingIn(account: string) {
  if (activeLogin?.account !== account) return false;
  const status = subscriptionLogins.status(LOCAL_OWNER, activeLogin.task);
  return status?.state === 'starting' || status?.state === 'waiting';
}

const text = z.string().trim().min(1).max(200).regex(/^[^\x00-\x1f\x7f]+$/);
const id = z.int().positive();
const apiKey = z.string().trim().min(1).max(8192).regex(/^[!-~]+$/);
const speechProvider = z.enum(speechProviders.map(row => row.id));
const speechIds = new Map(speechProviders.map(row => [speechNamespace(row.id), row.id]));
const changes = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('testAgent'), id, runtime: z.enum(['codex','mastra']), keyId: id.optional() }),
  z.strictObject({ action: z.literal('queryBalance'), provider: text, keyId: id.optional() }),
  z.strictObject({ action: z.literal('listModels'), provider: text, keyId: id.optional() }),
  z.strictObject({ action: z.literal('loginGrok'), name: text.max(64) }),
  z.strictObject({ action: z.literal('addSubscription'), name: text.max(64) }),
  z.strictObject({ action: z.literal('removeSubscription'), provider: text }),
  z.strictObject({ action: z.literal('loginSubscription'), provider: text }),
  z.strictObject({ action: z.literal('loginStatus'), task: z.uuid() }),
  z.strictObject({ action: z.literal('cancelLogin'), task: z.uuid() }),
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
  const catalog = config.listProviders().filter(item => !item.id.startsWith('internal:'));
  const providers = catalog.map(({ id, definition }) => ({
    id, name: definition.name, model: definition.default_model, subscription: false,
  }));
  const subscription = (provider: string) => provider.startsWith(SUBSCRIPTION_PREFIX)
    ? webSubscriptions().get(provider.slice(SUBSCRIPTION_PREFIX.length)) : undefined;
  const grok = getSuperGrok();
  const grokAccount = (provider: string) => grok.list().find(row => row.provider === provider);
  function connection(provider: string) {
    const service = catalog.find(row => row.id === provider);
    if (service) return { kind: 'api' as const, service };
    const sub = subscription(provider);
    if (sub) return { kind: 'codex' as const, id: sub.id };
    const account = grokAccount(provider);
    if (account) return { kind: 'supergrok' as const, provider, available: account.available };
  }
  const snapshot = async () => {
    const keys = models.listKeys();
    const accounts = await Promise.all([...webSubscriptions().values()].map(async sub => ({
      id: SUBSCRIPTION_PREFIX + sub.id, name: sub.name, model: sub.defaultModel, subscription: true, kind: 'codex',
      loggedIn: await isChatGptLoggedIn(sub.id), configured: sub.configured,
    })));
    const grokAccounts = grok.list().map(({ provider, name, available }) => ({
      id: provider, name, model: SUPERGROK_DEFAULT_MODEL, subscription: true, kind: 'supergrok',
      loggedIn: available, configured: false,
    }));
    return {
      providers: [...providers, ...accounts, ...grokAccounts],
      agents: agents.list().map(agent => ({ ...agent, connections: agentConnections(agent).map(({runtime,keyId}) => ({runtime,keyId})) })),
      search: searchSettings(), searchEntries: searchEntries(),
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
  if (change.action === 'queryBalance' || change.action === 'listModels') {
    const selected = connection(change.provider);
    if (!selected) return;
    return queryConnection(selected, change.action, change.keyId);
  }
  if (change.action === 'testAgent') {
    const agent = agents.list().find(item => item.id === change.id);
    if (!agent || !connection(agent.provider)) return;
    return probeAgent(agent, change.runtime, change.keyId);
  }
  if (change.action === 'loginStatus') return grokLogins.status(change.task) ?? subscriptionLogins.status(LOCAL_OWNER, change.task);
  if (change.action === 'cancelLogin') return { cancelled: grokLogins.cancel(change.task) || subscriptionLogins.cancel(LOCAL_OWNER, change.task) };
  if (change.action === 'loginSubscription') {
    const account = grokAccount(change.provider);
    if (account) return account.available ? { state: 'success' } : { task: grokLogins.start({ provider: account.provider }) };
    const sub = subscription(change.provider);
    if (!sub) return;
    if (await isChatGptLoggedIn(sub.id)) return { state: 'success' };
    if (!webSubscriptions().has(sub.id) || removing.has(sub.id)) return;
    const task = subscriptionLogins.start(LOCAL_OWNER, sub.id);
    if (subscriptionLogins.status(LOCAL_OWNER, task)?.state !== 'failed') activeLogin = {account: sub.id, task};
    return { task };
  }
  if (change.action === 'addSubscription' || change.action === 'loginGrok') {
    if (subscriptionNameInUse(change.name)) return;
    if (change.action === 'loginGrok') return { task: grokLogins.start({ name: change.name }) };
    models.addSubscription(randomUUID(), change.name);
    return snapshot();
  }
  if (change.action === 'removeSubscription') {
    if (agents.list().some(row => row.provider === change.provider)) return;
    if (grokAccount(change.provider)) {
      if (grokLogins.loggingIn(change.provider) || !(await grok.disconnect(change.provider)).deleted) return;
      return snapshot();
    }
    const sub = subscription(change.provider);
    if (!sub || sub.configured || loggingIn(sub.id) || removing.has(sub.id)) return;
    removing.add(sub.id);
    try {
      if (!await logoutWebSubscription(sub.id)) return;
      models.deleteSubscription(sub.id);
    } finally {
      removing.delete(sub.id);
    }
    return snapshot();
  }
  if (change.action === 'listQwenVoices' || change.action === 'saveQwenVoice') {
    if (!models.keyIds(speechNamespace('qwen')).includes(change.id)) return;
    return manageQwenVoices(change);
  }
  if (change.action === 'search') {
    if (!changeLocalSearchEntry(change.change)) return;
  } else if (change.action === 'deleteAgent') {
    agents.remove(change.id);
  } else if (change.action === 'agent') {
    const selected = connection(change.provider);
    if (!selected || (selected.kind === 'codex' && removing.has(selected.id))) return;
    if (selected.kind === 'supergrok' && !isSuperGrokModel(change.model)) return;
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

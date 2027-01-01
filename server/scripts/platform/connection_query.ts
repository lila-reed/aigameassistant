import { isChatGptLoggedIn } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { readCodexLimits } from '../../lilanode/server/scripts/agent_tools/codex/rate_limits.js';
import { readCodexModels } from '../../lilanode/server/scripts/agent_tools/codex/model_list.js';
import { readApiBalance } from '../../lilanode/server/scripts/llm_apis/balance.js';
import { readApiModels } from '../../lilanode/server/scripts/llm_apis/model_list.js';
import type { LLMProviderConfig } from '../../lilanode/server/scripts/llm_apis/config.js';
import { getSuperGrok } from '../../lilanode/server/scripts/model_access/supergrok.js';
import { getSqliteManager } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';

type Connection =
  | { kind: 'api'; service: LLMProviderConfig }
  | { kind: 'codex'; id: string }
  | { kind: 'supergrok'; provider: string; available: boolean };

/** 仅查询设置页选中的连接。账单链接来自已校验的目录，无需解密密钥。 */
export async function queryConnection(connection: Connection, action: 'queryBalance' | 'listModels', keyId?: number) {
  const balance = action === 'queryBalance';
  const loginRequired = { message: '订阅尚未登录或授权已失效，请刷新状态并重新登录。' };
  try {
    if (connection.kind === 'api') {
      const { id, definition } = connection.service;
      const store = getSqliteManager().models;
      if (!keyId || !store.keyIds(id).includes(keyId)) return;
      const billing = definition.balance;
      if (balance && !billing) return { message: '该服务商没有配置余额查询。' };
      if (balance && billing?.method === 'dashboard') return { dashboard: billing.url };
      const key = store.readKey(id, keyId);
      if (!key) return;
      return balance && billing
        ? { items: await readApiBalance(billing, definition.base_url, key) }
        : { models: await readApiModels(definition, key) };
    }
    if (keyId !== undefined) return;
    if (connection.kind === 'codex') {
      if (!await isChatGptLoggedIn(connection.id)) return loginRequired;
      return balance ? { items: await readCodexLimits(connection.id) } : { models: await readCodexModels(connection.id) };
    }
    if (!connection.available) return loginRequired;
    const grok = getSuperGrok();
    return balance ? { items: await grok.limits(connection.provider) } : { models: await grok.listModels(connection.provider) };
  } catch {
    // 上游错误可能包含凭据和请求正文。
    return { message: (balance ? '余额或额度' : '模型列表') + '查询失败，请检查网络、密钥或订阅登录状态。' };
  }
}

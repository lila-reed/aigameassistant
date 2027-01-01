import { randomUUID } from 'node:crypto';
import { webSubscriptions } from '../../lilanode/server/scripts/model_access/model_routes.js';
import { getSuperGrok } from '../../lilanode/server/scripts/model_access/supergrok.js';
import { XaiOAuthError } from '../../lilanode/server/scripts/model_access/xai_oauth.js';

type Target = { name: string } | { provider: string };
type Status =
  | { state: 'starting' | 'cancelled' }
  | { state: 'waiting'; code: string; url: string; expiresAt: number }
  | { state: 'success'; provider: string }
  | { state: 'failed'; message: string };

export function subscriptionNameInUse(name: string) {
  return [...webSubscriptions().values(), ...getSuperGrok().list()].some(row => row.name === name);
}

/** 仅允许新增未占用的别名或恢复失效的原订阅。授权期间其他页面可能已修改设置。 */
function available(target: Target) {
  return 'name' in target ? !subscriptionNameInUse(target.name) :
    getSuperGrok().list().some(row => row.provider === target.provider && !row.available);
}

function failure(error: unknown): Status {
  const code = error instanceof XaiOAuthError ? error.code : undefined;
  const message = code === 'expired' ? 'Grok 验证码已过期，请重新登录。'
    : code === 'denied' ? 'Grok 授权已被拒绝。' : 'Grok 登录失败，请检查网络并刷新订阅状态后重试。';
  return { state: 'failed', message };
}

/** 单用户平台仅保留一个活动授权。设备码的有效期与轮询由 lilanode 管理。 */
class GrokLoginManager {
  private active?: { id: string; target: Target; controller: AbortController };
  private readonly tasks = new Map<string, { status: Status; expiry?: NodeJS.Timeout }>();

  start(target: Target) {
    const id = randomUUID();
    if (this.active) {
      this.finish(id, { state: 'failed', message: '已有 Grok 登录任务正在进行。' });
      return id;
    }
    const controller = new AbortController();
    this.active = { id, target, controller };
    this.tasks.set(id, { status: { state: 'starting' } });
    void this.authorize(id, target, controller.signal);
    return id;
  }

  private async authorize(id: string, target: Target, signal: AbortSignal) {
    const service = getSuperGrok();
    try {
      const tokens = await service.oauth.login(({ url, code, expiresAt }) => {
        if (!signal.aborted) this.tasks.set(id, { status: { state: 'waiting', url, code, expiresAt } });
      }, signal);
      try {
        signal.throwIfAborted();
        if (!available(target)) throw new Error();
        const provider = service.connect(target, tokens);
        this.finish(id, { state: 'success', provider });
      } catch (error) {
        await service.oauth.revoke(tokens.refreshToken).catch(() => {});
        throw error;
      }
    } catch (error) {
      if (!signal.aborted) this.finish(id, failure(error));
    }
  }

  private finish(id: string, status: Status) {
    if (this.active?.id === id) this.active = undefined;
    const expiry = setTimeout(() => this.tasks.delete(id), 120_000).unref();
    this.tasks.set(id, { status, expiry });
  }

  status(id: string) {
    return this.tasks.get(id)?.status;
  }

  loggingIn(provider: string) {
    const target = this.active?.target;
    return !!target && 'provider' in target && target.provider === provider;
  }

  cancel(id: string) {
    if (this.active?.id !== id) return false;
    this.active.controller.abort();
    this.finish(id, { state: 'cancelled' });
    return true;
  }

  stop() {
    this.active?.controller.abort();
    this.active = undefined;
    for (const task of this.tasks.values()) clearTimeout(task.expiry);
    this.tasks.clear();
  }
}

export const grokLogins = new GrokLoginManager();

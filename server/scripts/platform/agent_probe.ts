import { randomInt } from 'node:crypto';
import { getAgentManager } from '../../lilanode/server/scripts/agent_tools/mastra/agent_manager.js';
import { isChatGptLoggedIn } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import type { AgentRuntime } from '../../lilanode/server/scripts/agent_tools/common/runtime.js';
import type { AgentConfig } from './agent_settings.js';

export function agentConnections(agent: AgentConfig) {
  const manager = getAgentManager();
  return (['mastra', 'codex'] as const).flatMap(runtime =>
    manager.configuredCandidates([agent], runtime).map(({keyId, subscription}) =>
      ({runtime, keyId, account: subscription?.id})));
}

function failure(error: unknown) {
  // 只返回固定提示，服务商原始错误可能含有请求正文和凭据。
  const status = (error as {statusCode?:number})?.statusCode;
  const detail = String(status ?? '') + ' ' + (error instanceof Error ? error.message : '');
  if (/\b(401|403)\b|unauthorized|invalid.api.key/i.test(detail)) return '认证失败或没有模型权限，请检查密钥或订阅。';
  if (/\b429\b|quota|rate.limit/i.test(detail)) return '额度不足或请求过于频繁，请稍后重试。';
  if (/\b404\b|model.not.found|unsupported.model/i.test(detail)) return '模型或服务地址不可用，请检查模型名和服务商。';
  if (/ENOTFOUND|ECONN|fetch failed|ETIMEDOUT/i.test(detail)) return '网络连接失败，请检查网络和服务地址。';
  return '未获得有效回复，请检查模型名称、凭据和服务状态。';
}

export async function checkReply(runtime: AgentRuntime, signal: AbortSignal) {
  // Grok 可能将要求复述的随机短码识别为凭据。用简单算术验证回复，题目中不包含答案。
  const left = randomInt(100, 500);
  const right = randomInt(100, 500);
  const session = await runtime.createSession({
    id:'connection_probe', name:'连接测试', instructions:'直接回答算术问题，不调用工具。', tools:{}, maxSteps:1,
  });
  const answer = await session.generate(`${left} + ${right} 等于多少？只写结果的阿拉伯数字。`, {abortSignal:signal});
  signal.throwIfAborted();
  return answer.text.trim().normalize('NFKC') === String(left + right);
}

let running: AbortController | undefined;
export function stopAgentProbe() { running?.abort(); }

/** 仅使用当前保存的模型与指定连接。一次点击只测一个连接，不回退到别的密钥。 */
export async function probeAgent(agent: AgentConfig, runtime: 'codex'|'mastra', keyId?: number) {
  const started = Date.now();
  const result = (ok:boolean, message:string) => ({ok, message, elapsedMs:Date.now()-started});
  if (running) return result(false,'已有连接正在测试，请稍后再试。');
  const choice = agentConnections(agent).find(row => row.runtime === runtime && row.keyId === keyId);
  if (!choice) return result(false,'该连接不可用，请刷新并核对密钥或订阅。');
  running = new AbortController();
  const signal = AbortSignal.any([running.signal, AbortSignal.timeout(60000)]);
  try {
    if (choice.account && !await isChatGptLoggedIn(choice.account))
      return result(false,'订阅未登录，请先在上方登录 ChatGPT。');
    signal.throwIfAborted();
    const client = getAgentManager().createConfiguredRuntime({
      provider:agent.provider, model:agent.model, runtime, keyId,
    });
    const ok = await checkReply(client, signal);
    return result(ok, ok ? '连接成功，已验证模型回复。' : '收到回复，但未通过测试内容校验。');
  } catch (error) {
    return result(false,signal.aborted ? '测试已取消或超时。' : failure(error));
  } finally {
    running = undefined;
  }
}

import { changeSearchEntry } from '../../lilanode/server/scripts/agent_tools/search/settings.js';

/** 独立宿主没有登录用户，沿用 ModelStore 的匿名写入约定。 */
export function changeLocalSearchEntry(change: Parameters<typeof changeSearchEntry>[1]) {
  // @ts-expect-error 公共库将 adminId 直接转交给允许 null 的 ModelStore，但签名只接受 number。
  return changeSearchEntry(null, change);
}

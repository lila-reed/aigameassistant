/** 由宿主提供唯一实例。插件通过此入口访问协议、数据目录和日志。 */
export type { GamePlugin } from '../platform/plugin_host.js';
export type { HTTPResponse } from '../../lilanode/server/scripts/contracts/http_response.js';
export { DATA_ROOT } from '../../lilanode/server/scripts/utility/data_paths.js';
export { getLogManager } from '../../lilanode/server/scripts/utility/log_manager.js';
export { AGENT_EVENT } from '../../resources/scripts/common/agent_protocol.js';
export { stepLimit, type AgentContext, type AgentRuntime, type AgentDefinition, type AgentTool, type ToolHandler }
  from '../../lilanode/server/scripts/agent_tools/common/runtime.js';

#!/usr/bin/env node

const DEFAULT_URL = 'http://127.0.0.1:18741/mcp/';
const PROTOCOL_VERSION = '2025-06-18';
const REQUEST_TIMEOUT_MS = 10000;
const SERVER_URL = process.argv[2] || DEFAULT_URL;

let nextRequestId = 1;
let sessionId;

/** 向 MCP Streamable HTTP 服务发送 JSON-RPC 请求，并解析 JSON 响应。 */
async function sendRequest(method, params) {
  const requestId = nextRequestId++;
  const headers = {
    Accept: 'application/json, text/event-stream',
    'Content-Type': 'application/json',
    'MCP-Protocol-Version': PROTOCOL_VERSION,
  };
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;

  const response = await fetch(SERVER_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  sessionId = response.headers.get('Mcp-Session-Id') || sessionId;
  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`${method} HTTP ${response.status}: ${bodyText || response.statusText}`);
  }

  let message;
  try {
    message = JSON.parse(bodyText);
  } catch {
    throw new Error(`${method} 响应不是 JSON：${bodyText}`);
  }
  if (message.jsonrpc !== '2.0' || message.id !== requestId) throw new Error(`${method} 响应版本或 ID 不匹配`);
  if (message.error) {
    throw new Error(`${method} JSON-RPC 错误 ${message.error.code}: ${message.error.message}`);
  }
  return message.result;
}

/** 发送无需响应体的 MCP 通知，服务端应返回 HTTP 202。 */
async function sendNotification(method, params) {
  const headers = {
    Accept: 'application/json, text/event-stream',
    'Content-Type': 'application/json',
    'MCP-Protocol-Version': PROTOCOL_VERSION,
  };
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;
  const response = await fetch(SERVER_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', method, params }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  sessionId = response.headers.get('Mcp-Session-Id') || sessionId;
  if (response.status !== 202) {
    throw new Error(`${method} 通知应返回 HTTP 202，实际为 ${response.status}: ${await response.text()}`);
  }
}

/** 校验工具状态字段和文本 JSON 的字段值一致。 */
function validateStatus(result) {
  if (result?.isError) {
    const details = (result.content || []).map((item) => item.text || '').filter(Boolean).join('\n');
    throw new Error(`oni_get_status 返回 isError：${details || '未提供错误详情'}`);
  }

  const status = result?.structuredContent;
  if (!status || typeof status !== 'object') throw new Error('响应缺少 structuredContent 对象');
  if (!Number.isInteger(status.cycle) || status.cycle <= 0) throw new Error('cycle 必须是正整数');
  if (!Number.isInteger(status.duplicants) || status.duplicants < 0) throw new Error('duplicants 必须是非负整数');
  if (!Number.isInteger(status.width) || status.width <= 0) throw new Error('width 必须是正整数');
  if (!Number.isInteger(status.height) || status.height <= 0) throw new Error('height 必须是正整数');
  if (typeof status.focused !== 'boolean') throw new Error('focused 必须是布尔值');
  if (typeof status.paused !== 'boolean') throw new Error('paused 必须是布尔值');

  const textBlock = (result.content || []).find((item) => item.type === 'text' && item.text);
  if (!textBlock) throw new Error('响应缺少 text JSON 内容');
  let textStatus;
  try {
    textStatus = JSON.parse(textBlock.text);
  } catch {
    throw new Error(`text 内容不是 JSON：${textBlock.text}`);
  }
  for (const field of ['cycle', 'duplicants', 'width', 'height', 'paused', 'focused']) {
    if (textStatus?.[field] !== status[field]) {
      throw new Error(`text JSON 与 structuredContent 的 ${field} 不一致`);
    }
  }
  return status;
}

/** 按初始化、通知、探测顺序运行 MCP 状态检查。 */
async function main() {
  const server = await sendRequest('initialize', {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: 'oni-status-probe', version: '1.0.0' },
  });
  if (server?.protocolVersion !== PROTOCOL_VERSION || !server.capabilities?.tools) {
    throw new Error('服务端未协商预期版本或未声明工具能力');
  }
  await sendNotification('notifications/initialized');
  await sendRequest('ping', {});
  const list = await sendRequest('tools/list', {});
  if (!list?.tools?.some((tool) => tool.name === 'oni_get_status')) throw new Error('未发现 oni_get_status');
  const result = await sendRequest('tools/call', { name: 'oni_get_status', arguments: {} });
  const status = validateStatus(result);
  console.log(JSON.stringify(status, null, 2));
}

main().catch((error) => {
  console.error(`MCP 探测失败：${error.message} ${error.cause?.message ?? ''}`);
  process.exitCode = 1;
});

import { getSqliteManager } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';

export const speechProviders = [
  { id: 'elevenlabs', name: 'ElevenLabs' },
  { id: 'qwen', name: '千问 Qwen TTS' },
] as const;
export type SpeechProvider = typeof speechProviders[number]['id'];

export function speechNamespace(provider: SpeechProvider) {
  return `internal:tts:${provider}`;
}

export function readSpeechKey(provider: SpeechProvider, id?: number): string {
  const models = getSqliteManager().models;
  const namespace = speechNamespace(provider);
  const keyId = id ?? models.keyIds(namespace).at(-1);
  const key = keyId === undefined ? undefined : models.readKey(namespace, keyId);
  if (key === undefined) throw new Error(`未找到 ${provider} 的语音合成密钥，请在系统设置中配置`);
  return key;
}

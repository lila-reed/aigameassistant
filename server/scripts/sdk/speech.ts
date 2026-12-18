import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { SpeechSynthesizer, type SpeechSynthesizerOptions } from 'dashscope-sdk-nodejs/tts';
import { createElevenLabsSpeech, createQwenSpeech, qwenVoices, type SpeechVoice } from '../../lilanode/server/scripts/speech/synthesis.js';
import { getSqliteManager } from './sqlite.js';
import { readSpeechKey, speechProviders, speechNamespace, type SpeechProvider } from '../platform/speech_keys.js';
import { listQwenVoices } from '../platform/qwen_voices.js';

export { qwenVoices, type SpeechService, type SpeechVoice, type SpeechRequest } from '../../lilanode/server/scripts/speech/synthesis.js';
export type { SpeechProvider };

/** 仅返回系统已配置的语音服务商，不公开密钥及其编号。 */
export function configuredSpeechProviders() {
  const models = getSqliteManager().models;
  return speechProviders.filter(({id}) => models.keyIds(speechNamespace(id)).length > 0);
}

type ElevenOptions = Omit<ElevenLabsClient.Options, 'apiKey' | 'credentials'>;
type QwenOptions = Omit<SpeechSynthesizerOptions, 'apiKey'>;

function elevenLabs(apiKey: string, options?: ElevenOptions) {
  return createElevenLabsSpeech(new ElevenLabsClient({ ...options, apiKey }));
}

function qwen(apiKey: string, keyId?: number, voices?: readonly SpeechVoice[]) {
  // 多条密钥可能属于同一账号。同一音色只显示一次，优先使用编号较新的密钥。
  const saved = new Map(listQwenVoices(keyId).map(row => [row.id, row]));
  const available = voices ?? [...qwenVoices, ...Array.from(saved.values(), ({ id, name }) => ({ id, name }))];
  return createQwenSpeech((options: QwenOptions) => {
    const voice = saved.get(options.voice);
    return new SpeechSynthesizer({
      ...options, apiKey: voice ? readSpeechKey('qwen', voice.keyId) : apiKey,
      model: voice?.model ?? options.model,
    });
  }, available);
}

/** 仅供可信服务端插件调用。每次创建时读取指定密钥，省略编号则使用该服务商最新保存的密钥。 */
export function speechService(provider: 'elevenlabs', options?: { keyId?: number; client?: ElevenOptions }): ReturnType<typeof elevenLabs>;
export function speechService(provider: 'qwen', options?: { keyId?: number; voices?: readonly SpeechVoice[] }): ReturnType<typeof qwen>;
export function speechService(provider: SpeechProvider, options?: { keyId?: number }): ReturnType<typeof elevenLabs> | ReturnType<typeof qwen>;
export function speechService(provider: SpeechProvider, options: {
  keyId?: number; client?: ElevenOptions; voices?: readonly SpeechVoice[];
} = {}) {
  const key = readSpeechKey(provider, options.keyId);
  return provider === 'elevenlabs' ? elevenLabs(key, options.client) : qwen(key, options.keyId, options.voices);
}

import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { SpeechSynthesizer, type SpeechSynthesizerOptions } from 'dashscope-sdk-nodejs/tts';
import { createElevenLabsSpeech, createQwenSpeech, type SpeechVoice } from '../../lilanode/server/scripts/speech/synthesis.js';
import { readSpeechKey, type SpeechProvider } from '../platform/speech_keys.js';

export { qwenVoices, type SpeechService, type SpeechVoice, type SpeechRequest } from '../../lilanode/server/scripts/speech/synthesis.js';
export type { SpeechProvider };

type ElevenOptions = Omit<ElevenLabsClient.Options, 'apiKey' | 'credentials'>;
type QwenOptions = Omit<SpeechSynthesizerOptions, 'apiKey'>;

function elevenLabs(apiKey: string, options?: ElevenOptions) {
  return createElevenLabsSpeech(new ElevenLabsClient({ ...options, apiKey }));
}

function qwen(apiKey: string, voices?: readonly SpeechVoice[]) {
  return createQwenSpeech((options: QwenOptions) => new SpeechSynthesizer({ ...options, apiKey }), voices);
}

/** 仅供可信服务端插件调用。每次创建时读取指定密钥，省略编号则使用该服务商最新保存的密钥。 */
export function speechService(provider: 'elevenlabs', options?: { keyId?: number; client?: ElevenOptions }): ReturnType<typeof elevenLabs>;
export function speechService(provider: 'qwen', options?: { keyId?: number; voices?: readonly SpeechVoice[] }): ReturnType<typeof qwen>;
export function speechService(provider: SpeechProvider, options?: { keyId?: number }): ReturnType<typeof elevenLabs> | ReturnType<typeof qwen>;
export function speechService(provider: SpeechProvider, options: {
  keyId?: number; client?: ElevenOptions; voices?: readonly SpeechVoice[];
} = {}) {
  const key = readSpeechKey(provider, options.keyId);
  return provider === 'elevenlabs' ? elevenLabs(key, options.client) : qwen(key, options.voices);
}

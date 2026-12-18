import { z } from 'zod';
import { readSpeechKey } from './speech_keys.js';
import { listQwenVoices, saveQwenVoice } from './qwen_voices.js';

const detail = z.object({ status: z.string(), target_model: z.string().nullish() });
const page = z.object({ voice_list: z.array(detail.extend({ voice_id: z.string() })) });
const pageSize = 10;

// voice-enrollment 也会返回 CosyVoice 和实时对话音色，仅导入本平台的 Qwen Audio TTS 音色。
function availableModel(id: string, row: z.infer<typeof detail>) {
  const model = row.target_model ?? id.match(/^(qwen-audio-[\d.]+-tts-(?:flash|plus))-/)?.[1];
  return row.status === 'OK' && model?.startsWith('qwen-audio-') && model.includes('-tts-') ? model : undefined;
}

export async function manageQwenVoices(change:
  { action: 'listQwenVoices'; id: number } |
  { action: 'saveQwenVoice'; id: number; voice: string; name: string }
) {
  const key = readSpeechKey('qwen', change.id);
  const signal = AbortSignal.timeout(20000);
  async function query(input: object) {
    const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/audio/tts/customization', {
      method: 'POST', signal, redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'voice-enrollment', input }),
    });
    if (!response.ok) throw new Error('千问音色请求失败');
    return (await response.json()).output;
  }

  if (change.action === 'saveQwenVoice') {
    const row = detail.parse(await query({ action: 'query_voice', voice_id: change.voice }));
    const model = availableModel(change.voice, row);
    if (!model || readSpeechKey('qwen', change.id) !== key) return;
    saveQwenVoice(change.id, { id: change.voice, name: change.name, model });
    return { saved: true };
  }

  const voices = new Map<string, string>();
  const seen = new Set<string>();
  for (let index = 0; ; index++) {
    const { voice_list: rows } = page.parse(await query({ action: 'list_voice', page_index: index, page_size: pageSize }));
    const before = seen.size;
    for (const row of rows) {
      seen.add(row.voice_id);
      const model = availableModel(row.voice_id, row);
      if (model) voices.set(row.voice_id, model);
    }
    if (rows.length < pageSize) break;
    if (seen.size === before) throw new Error('千问音色分页重复');
  }
  const names = new Map(listQwenVoices(change.id).map(row => [row.id, row.name]));
  return { voices: Array.from(voices, ([id, model]) => ({ id, model, name: names.get(id) })) };
}

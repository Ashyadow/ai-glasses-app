// ai.ts — DeepSeek (OpenAI-compatible) chat with an image, like pc_host vision_ai.py.
import { Lang, MEMORY_SYSTEM, STRINGS, SYSTEM_PROMPT } from './i18n';
import type { Memory, Settings } from './settings';

type Part = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

async function call(s: Settings, parts: Part[], system: string): Promise<string> {
  if (!s.apiKey.trim()) throw new Error(STRINGS[s.lang].needKey);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 60000);
  try {
    const r = await fetch(s.aiBaseUrl.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.apiKey.trim() },
      body: JSON.stringify({
        model: s.aiModel.trim(),
        max_tokens: 1024,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: parts },
        ],
      }),
    });
    const body = await r.text();
    if (!r.ok) throw new Error(`DeepSeek ${r.status}: ${body.slice(0, 200)}`);
    const text = (JSON.parse(body).choices?.[0]?.message?.content ?? '').trim();
    return text || (s.lang === 'zh' ? '我没看清，再试一次吧。' : "I couldn't see clearly, try again.");
  } finally {
    clearTimeout(t);
  }
}

const img = (b64: string): Part => ({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } });

export const ask = (s: Settings, jpegB64: string, question: string) =>
  call(s, [img(jpegB64), { type: 'text', text: question }], SYSTEM_PROMPT[s.lang]);

export const describeForMemory = (s: Settings, jpegB64: string) =>
  call(s, [img(jpegB64), { type: 'text', text: STRINGS[s.lang].rememberThis }], MEMORY_SYSTEM[s.lang]);

export async function askMemory(s: Settings, question: string, notes: Memory[]) {
  const t = STRINGS[s.lang as Lang];
  if (!notes.length) return t.noMemory;
  const lines = notes.map((n) => `- [${n.time}] ${n.description}`).join('\n');
  return call(s, [{ type: 'text', text: `${t.memoryPrompt}\n${lines}\n\n${t.userAsks}${question}` }], SYSTEM_PROMPT[s.lang]);
}

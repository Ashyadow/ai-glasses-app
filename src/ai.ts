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

/**
 * Streaming version: calls onSentence(...) as soon as each sentence arrives, so the phone can
 * start speaking before the whole answer is finished. Uses XHR because React Native's fetch
 * can't read a response body while it is still arriving.
 */
export function askStream(
  s: Settings, jpegB64: string, question: string, onSentence: (text: string) => void,
): Promise<string> {
  if (!s.apiKey.trim()) return Promise.reject(new Error(STRINGS[s.lang].needKey));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let seen = 0;        // chars of responseText already parsed
    let buf = '';        // incomplete SSE line
    let full = '';       // whole answer so far
    let spoken = 0;      // chars of `full` already handed to onSentence
    const flush = (all: boolean) => {
      const rest = full.slice(spoken);
      const m = all ? rest : rest.match(/^[\s\S]*?[。！？!?；;\n]|^[\s\S]*?[.](?=\s)/)?.[0];
      if (m && m.trim()) {
        onSentence(m.trim());
        spoken += m.length;
        if (!all) flush(false);
      } else if (all) spoken = full.length;
    };
    const parse = () => {
      const chunk = xhr.responseText.slice(seen);
      seen = xhr.responseText.length;
      buf += chunk;
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const l = line.trim();
        if (!l.startsWith('data:')) continue;
        const data = l.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const d = JSON.parse(data).choices?.[0]?.delta?.content;
          if (d) full += d;
        } catch {}
      }
      flush(false);
    };
    xhr.open('POST', s.aiBaseUrl.replace(/\/$/, '') + '/chat/completions');
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', 'Bearer ' + s.apiKey.trim());
    xhr.timeout = 60000;
    xhr.onprogress = () => { if (xhr.status === 200) parse(); };
    xhr.onload = () => {
      if (xhr.status !== 200) {
        reject(new Error(`DeepSeek ${xhr.status}: ${xhr.responseText.slice(0, 200)}`));
        return;
      }
      parse();
      buf += '\n';
      parse();
      flush(true);
      const text = full.trim();
      if (!text) {
        const fb = s.lang === 'zh' ? '我没看清，再试一次吧。' : "I couldn't see clearly, try again.";
        onSentence(fb);
        resolve(fb);
      } else resolve(text);
    };
    xhr.onerror = () => reject(new Error('DeepSeek: network error'));
    xhr.ontimeout = () => reject(new Error('DeepSeek: timeout'));
    xhr.send(JSON.stringify({
      model: s.aiModel.trim(),
      max_tokens: 1024,
      stream: true,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT[s.lang] },
        { role: 'user', content: [img(jpegB64), { type: 'text', text: question }] },
      ],
    }));
  });
}

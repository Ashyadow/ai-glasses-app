// ai.ts — talks to the chosen AI (DeepSeek, OpenAI, Claude, Gemini, Qwen, Kimi, GLM, Doubao or custom).
// Answers are streamed and handed out sentence by sentence so the phone can start speaking early.
// Uses XHR because React Native's fetch can't read a response body while it is still arriving.
import { applyUpdate, loadFacts, MEMORY_EXTRACT_PROMPT, type Fact } from './facts';
import { Lang, MEMORY_SYSTEM, STRINGS } from './i18n';
import { buildSystem } from './prompt';
import { activeAI, type Memory, type Settings } from './settings';

export type Turn = { role: 'user' | 'assistant'; text: string };
type Req = { system: string; history?: Turn[]; text: string; imageB64?: string; maxTokens?: number };

const ANTHROPIC_VERSION = '2026-10-21';

function buildBody(s: Settings, r: Req) {
  const { provider, model } = activeAI(s);
  const max = r.maxTokens ?? 1024;
  const hist = (r.history ?? []).filter((t) => t.text.trim());
  if (provider.kind === 'anthropic') {
    const content: any[] = [];
    if (r.imageB64) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: r.imageB64 } });
    content.push({ type: 'text', text: r.text });
    const body: any = {
      model,
      max_tokens: Math.max(max * 4, 4096), // Claude always thinks a little first; leave room
      stream: true,
      system: r.system,
      messages: [...hist.map((t) => ({ role: t.role, content: t.text })), { role: 'user', content }],
      output_config: { effort: 'low' }, // spoken answers: keep it quick
    };
    // Opus / Sonnet / Fable: retry on another model if a safety filter refuses
    if (/opus|sonnet|fable/.test(model)) body.fallbacks = 'default';
    return body;
  }
  const content: any[] = [];
  if (r.imageB64) content.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + r.imageB64 } });
  content.push({ type: 'text', text: r.text });
  return {
    model,
    [provider.tokensField ?? 'max_tokens']: max,
    stream: true,
    messages: [
      { role: 'system', content: r.system },
      ...hist.map((t) => ({ role: t.role, content: t.text })),
      { role: 'user', content },
    ],
  };
}

/** Streams one answer. onSentence (optional) gets each finished sentence. Resolves with the full text. */
export function chat(s: Settings, r: Req, onSentence?: (text: string) => void): Promise<string> {
  const { provider, baseUrl, key } = activeAI(s);
  const t = STRINGS[s.lang];
  if (!key) return Promise.reject(new Error(t.needKey));
  if (!baseUrl) return Promise.reject(new Error(t.needUrl));
  const anthropic = provider.kind === 'anthropic';
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let seen = 0;        // chars of responseText already parsed
    let buf = '';        // incomplete SSE line
    let full = '';       // whole answer so far
    let spoken = 0;      // chars of `full` already handed to onSentence
    let refused = false;
    let streamError = '';
    const flush = (all: boolean) => {
      if (!onSentence) return;
      const rest = full.slice(spoken);
      // a full sentence, or (to start speaking sooner) a clause ending in a comma once it has 8+ characters
      const m = all ? rest
        : rest.match(/^[\s\S]*?[。！？!?；;\n]|^[\s\S]*?[.](?=\s)/)?.[0]
          ?? rest.match(/^[\s\S]{8,}?[，,、：:](?=.)/)?.[0];
      if (m && m.trim()) {
        onSentence(m.trim());
        spoken += m.length;
        if (!all) flush(false);
      } else if (all) spoken = full.length;
    };
    const parse = () => {
      buf += xhr.responseText.slice(seen);
      seen = xhr.responseText.length;
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const l = line.trim();
        if (!l.startsWith('data:')) continue;
        const data = l.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          const j = JSON.parse(data);
          if (anthropic) {
            if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') full += j.delta.text;
            else if (j.type === 'message_delta' && j.delta?.stop_reason === 'refusal') refused = true;
            else if (j.type === 'error') streamError = j.error?.message ?? 'error';
          } else {
            const d = j.choices?.[0]?.delta?.content;
            if (typeof d === 'string') full += d;
            if (j.error) streamError = j.error.message ?? String(j.error);
          }
        } catch {}
      }
      flush(false);
    };
    const url = anthropic ? baseUrl + '/v1/messages' : baseUrl + '/chat/completions';
    xhr.open('POST', url);
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (anthropic) {
      xhr.setRequestHeader('x-api-key', key);
      xhr.setRequestHeader('anthropic-version', ANTHROPIC_VERSION);
      xhr.setRequestHeader('anthropic-beta', 'server-side-fallback-2026-07-01');
    } else {
      xhr.setRequestHeader('Authorization', 'Bearer ' + key);
    }
    xhr.timeout = 60000;
    xhr.onprogress = () => { if (xhr.status === 200) parse(); };
    xhr.onload = () => {
      if (xhr.status !== 200) {
        reject(new Error(`AI ${xhr.status} (${provider.nameEn}): ${xhr.responseText.slice(0, 200)}`));
        return;
      }
      parse();
      buf += '\n';
      parse();
      flush(true);
      const text = full.trim();
      if (text) return resolve(text);
      if (streamError) return reject(new Error(`AI (${provider.nameEn}): ${streamError}`));
      const fb = refused ? t.refused : t.emptyAnswer;
      onSentence?.(fb);
      resolve(fb);
    };
    xhr.onerror = () => reject(new Error(`AI (${provider.nameEn}): network error`));
    xhr.ontimeout = () => reject(new Error(`AI (${provider.nameEn}): timeout`));
    xhr.send(JSON.stringify(buildBody(s, r)));
  });
}

/** Main question: photo + question + recent conversation + memory. */
export async function askStream(
  s: Settings, jpegB64: string | null, question: string, history: Turn[], onSentence: (text: string) => void,
): Promise<string> {
  const facts = s.aiMemory ? await loadFacts() : [];
  return chat(s, { system: buildSystem(s, facts), history, text: question, imageB64: jpegB64 ?? undefined }, onSentence);
}

/** Background: learn lasting facts about the user from one exchange. Never throws. */
export async function learn(s: Settings, question: string, answer: string): Promise<Fact[] | null> {
  if (!s.aiMemory || !question.trim()) return null;
  try {
    const facts = await loadFacts();
    const known = facts.length ? facts.map((f) => `[${f.id}] ${f.text}`).join('\n') : '（无）';
    const out = await chat(s, {
      system: MEMORY_EXTRACT_PROMPT,
      text: `现有记忆:\n${known}\n\n这轮对话:\n用户: ${question}\nAI: ${answer}`,
      maxTokens: 300,
    });
    const m = out.match(/\{[\s\S]*\}/);
    if (!m) return null;
    return await applyUpdate(JSON.parse(m[0]));
  } catch {
    return null;
  }
}

export const describeForMemory = (s: Settings, jpegB64: string) =>
  chat(s, { system: MEMORY_SYSTEM[s.lang], text: STRINGS[s.lang].rememberThis, imageB64: jpegB64 });

export async function askMemory(s: Settings, question: string, notes: Memory[], onSentence: (t: string) => void) {
  const t = STRINGS[s.lang as Lang];
  if (!notes.length) {
    onSentence(t.noMemory);
    return t.noMemory;
  }
  const facts = s.aiMemory ? await loadFacts() : [];
  const lines = notes.map((n) => `- [${n.time}] ${n.description}`).join('\n');
  return chat(s, { system: buildSystem(s, facts), text: `${t.memoryPrompt}\n${lines}\n\n${t.userAsks}${question}` }, onSentence);
}

/** Quick connection test for the model page. */
export const testConnection = (s: Settings) =>
  chat(s, { system: 'Reply with one short sentence.', text: s.lang === 'zh' ? '用一句话打个招呼。' : 'Say hi in one sentence.', maxTokens: 200 });

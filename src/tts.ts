import * as Speech from 'expo-speech';
import * as cloud from './cloudtts';
import { TTS_LANG, type Lang } from './i18n';
import * as kokoro from './kokoro';
import type { Settings } from './settings';

export type VoiceInfo = { id: string; label: string; desc: string; quality: string; language: string };

// Known iOS voices → readable names
const IOS_NAMES: Record<string, [string, string]> = {
  tingting: ['婷婷', '女声'], 'li-mu': ['李牧', '男声'], limu: ['李牧', '男声'], 'yu-shu': ['语舒', '女声'], yushu: ['语舒', '女声'],
  meijia: ['美佳', '女声'], sinji: ['善怡', '女声'], 'mei-jia': ['美佳', '女声'],
  samantha: ['Samantha', 'female'], alex: ['Alex', 'male'], daniel: ['Daniel', 'male'], karen: ['Karen', 'female'], ava: ['Ava', 'female'], tom: ['Tom', 'male'],
};

function describe(v: Speech.Voice, idx: number, lang: Lang): { label: string; desc: string } {
  const id = v.identifier.toLowerCase();
  const l = v.language.toLowerCase().replace('_', '-');
  const zh = lang === 'zh';
  let region = '';
  if (l.includes('hk') || l.startsWith('yue')) region = zh ? '粤语（香港）' : 'Cantonese';
  else if (l.includes('tw') || l.includes('hant')) region = zh ? '普通话（台湾口音）' : 'Mandarin (Taiwan)';
  else if (l.startsWith('zh') || l.startsWith('cmn')) region = zh ? '普通话' : 'Mandarin';
  else if (l.includes('gb')) region = zh ? '英式英语' : 'British English';
  else if (l.includes('au')) region = zh ? '澳洲英语' : 'Australian English';
  else if (l.includes('in')) region = zh ? '印度英语' : 'Indian English';
  else if (l.startsWith('en')) region = zh ? '美式英语' : 'American English';
  const online = id.includes('network');
  const hq = v.quality === Speech.VoiceQuality.Enhanced || id.includes('premium') || id.includes('enhanced');
  const known = Object.entries(IOS_NAMES).find(([k]) => (v.name || '').toLowerCase().replace(/\s/g, '').startsWith(k));
  const gender = known ? known[1][1] : id.includes('female') ? (zh ? '女声' : 'female') : id.includes('#male') || id.includes('-male') ? (zh ? '男声' : 'male') : '';
  const name = known ? known[1][0] : (zh ? `声音 ${idx + 1}` : `Voice ${idx + 1}`);
  const parts = [gender, region, online ? (zh ? '在线·更自然' : 'online, more natural') : (zh ? '离线' : 'offline'), hq ? (zh ? '高品质' : 'high quality') : ''].filter(Boolean);
  return { label: name, desc: parts.join(' · ') };
}

let cache: Speech.Voice[] | null = null;
async function allVoices(): Promise<Speech.Voice[]> {
  if (!cache || cache.length === 0) {
    try {
      cache = await Speech.getAvailableVoicesAsync();
    } catch {
      cache = [];
    }
  }
  return cache;
}

const matches = (v: Speech.Voice, lang: Lang) => {
  const l = v.language.toLowerCase().replace('_', '-');
  return lang === 'zh' ? l.startsWith('zh') || l.startsWith('cmn') : l.startsWith('en');
};

/** Voices for this language, best first: Enhanced > network (online, more natural) > mainland Mandarin. */
export async function voicesFor(lang: Lang): Promise<VoiceInfo[]> {
  const score = (v: Speech.Voice) => {
    const id = v.identifier.toLowerCase();
    const l = v.language.toLowerCase().replace('_', '-');
    let s = 0;
    if (v.quality === Speech.VoiceQuality.Enhanced) s += 4;
    if (id.includes('premium')) s += 4;
    if (id.includes('network')) s += 2;
    if (lang === 'zh' && (l === 'zh-cn' || l.startsWith('cmn-cn') || l.includes('hans'))) s += 3;
    if (lang === 'en' && l === 'en-us') s += 1;
    if (id.includes('compact') || id.includes('eloquence') || id.includes('novelty')) s -= 3;
    return s;
  };
  return (await allVoices())
    .filter((v) => matches(v, lang))
    .sort((a, b) => score(b) - score(a))
    .map((v, i) => ({
      id: v.identifier,
      ...describe(v, i, lang),
      quality: v.quality === Speech.VoiceQuality.Enhanced ? '★' : '',
      language: v.language,
    }));
}

/** Speak with the phone's own (system) voice. */
export async function sayWithSystem(text: string, lang: Lang, rate = 1.0, voiceId = '', interrupt = false, onStart?: () => void): Promise<void> {
  let voice = voiceId || undefined;
  if (voice) {
    const v = (await allVoices()).find((x) => x.identifier === voice);
    if (!v || !matches(v, lang)) voice = undefined; // saved voice is for the other language
  }
  if (!voice) voice = (await voicesFor(lang))[0]?.id;
  return new Promise((resolve) => {
    if (interrupt) Speech.stop();
    Speech.speak(text, {
      language: TTS_LANG[lang],
      voice,
      rate,
      onStart: () => onStart?.(),
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: () => resolve(),
    });
  });
}

/** Chinese characters in the text → speak it with the Chinese voice, otherwise English. */
export const langOf = (text: string): Lang => (/[\u3400-\u9fff]/.test(text) ? 'zh' : 'en');

let chain: Promise<unknown> = Promise.resolve();

/**
 * Speak one sentence with the voice chosen in Settings (Kokoro AI voice, cloud AI voice, or the
 * phone's voice). Sentences queue up and play in order; resolves when this one has been spoken.
 * Falls back to the phone's voice if the AI voice fails.
 */
export function say(text: string, s: Settings, opts: { sid?: number; lang?: Lang; voiceId?: string; onStart?: () => void } = {}): Promise<void> {
  const lang = opts.lang ?? langOf(text);
  const system = () => sayWithSystem(text, lang, s.speechRate, opts.voiceId ?? (lang === 'zh' ? s.voiceZh : s.voiceEn), false, opts.onStart);
  let p: Promise<unknown>;
  if (s.voiceEngine === 'kokoro' && kokoro.supported()) {
    const sid = opts.sid ?? (lang === 'zh' ? s.kokoroZh : s.kokoroEn);
    // Kokoro queues internally (next sentence is generated while this one plays)
    p = kokoro.speak(text, sid, s.speechRate, opts.onStart).then((ok) => (ok ? undefined : (chain = chain.then(system))));
  } else if (s.voiceEngine === 'cloud' && cloud.configured(s)) {
    p = cloud.speak(s, text, opts.onStart).then((ok) => (ok ? undefined : (chain = chain.then(system))));
  } else {
    p = chain = chain.then(system);
  }
  return p.then(() => undefined, () => undefined);
}

export function stopSpeaking() {
  Speech.stop();
  kokoro.stop();
  cloud.stop();
  chain = Promise.resolve();
}

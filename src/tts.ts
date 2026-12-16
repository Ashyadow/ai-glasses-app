import * as Speech from 'expo-speech';
import { TTS_LANG, type Lang } from './i18n';

export type VoiceInfo = { id: string; label: string; quality: string; language: string };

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
    .map((v) => ({
      id: v.identifier,
      label: v.name === v.identifier ? v.identifier : `${v.name}`,
      quality: v.quality === Speech.VoiceQuality.Enhanced ? '★' : '',
      language: v.language,
    }));
}

export async function say(text: string, lang: Lang, rate = 1.0, voiceId = ''): Promise<void> {
  let voice = voiceId || undefined;
  if (voice) {
    const v = (await allVoices()).find((x) => x.identifier === voice);
    if (!v || !matches(v, lang)) voice = undefined; // saved voice is for the other language
  }
  if (!voice) voice = (await voicesFor(lang))[0]?.id;
  return new Promise((resolve) => {
    Speech.stop();
    Speech.speak(text, {
      language: TTS_LANG[lang],
      voice,
      rate,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: () => resolve(),
    });
  });
}

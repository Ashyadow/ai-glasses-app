import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import type { Lang } from './i18n';

export type Settings = {
  apiKey: string;
  aiModel: string;
  aiBaseUrl: string;
  glassesHost: string;
  whisperModel: 'small' | 'base';
  lang: Lang;
  keepAwake: boolean;
  speechRate: number;
  voiceZh: string; // '' = pick the best automatically
  voiceEn: string;
  micSource: 'phone' | 'glasses';
  inputMode: 'voice' | 'text'; // phone = phone/earphone mic + live recognition (fast)
};

const KEY = 'settings.v1';

export function defaultSettings(): Settings {
  let lang: Lang = 'zh';
  try {
    lang = (getLocales()[0]?.languageCode ?? 'zh') === 'zh' ? 'zh' : 'en';
  } catch {}
  return {
    apiKey: '',
    aiModel: 'deepseek-flash',
    aiBaseUrl: 'https://api.deepseek.com',
    glassesHost: 'ai-glasses.local',
    whisperModel: 'small',
    lang,
    keepAwake: true,
    speechRate: 1.0,
    voiceZh: '',
    voiceEn: '',
    micSource: 'phone',
    inputMode: 'voice',
  };
}

export async function loadSettings(): Promise<Settings> {
  const raw = await AsyncStorage.getItem(KEY);
  const base = defaultSettings();
  if (!raw) return base;
  try {
    return { ...base, ...JSON.parse(raw) };
  } catch {
    return base;
  }
}

export async function saveSettings(s: Settings) {
  await AsyncStorage.setItem(KEY, JSON.stringify(s));
}

// ---- remembered scenes (double tap) ----
export type Memory = { time: string; description: string };
const MEM_KEY = 'memories.v1';

export async function loadMemories(): Promise<Memory[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(MEM_KEY)) ?? '[]');
  } catch {
    return [];
  }
}

export async function addMemory(description: string): Promise<Memory> {
  const list = await loadMemories();
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const m = { time: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`, description };
  list.push(m);
  await AsyncStorage.setItem(MEM_KEY, JSON.stringify(list.slice(-200)));
  return m;
}

export async function clearMemories() {
  await AsyncStorage.removeItem(MEM_KEY);
}

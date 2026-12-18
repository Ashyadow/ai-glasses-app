import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { Platform } from 'react-native';
import type { Lang } from './i18n';
import { providerById, type ProviderId } from './providers';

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
  // AI provider
  provider: ProviderId;
  keys: Record<string, string>;     // API key per provider
  models: Record<string, string>;   // chosen model per provider
  customBaseUrl: string;
  // "AI 说明" — the system prompt; '' = use the built-in default
  aiPrompt: string;
  aiMemory: boolean;                // learn facts about the user
  // voice
  voiceEngine: 'kokoro' | 'system' | 'cloud';
  kokoroZh: number;                 // Kokoro speaker id for Chinese
  kokoroEn: number;                 // Kokoro speaker id for English
  cloudTtsUrl: string;              // OpenAI-compatible /audio/speech base URL
  cloudTtsModel: string;
  cloudTtsVoice: string;
  cloudTtsKey: string;
};

/** The AI connection currently in use. */
export function activeAI(s: Settings) {
  const p = providerById(s.provider);
  return {
    provider: p,
    baseUrl: (p.id === 'custom' ? s.customBaseUrl : p.baseUrl).trim().replace(/\/$/, ''),
    model: (s.models[p.id] || p.models[0] || '').trim(),
    key: (s.keys[p.id] || '').trim(),
  };
}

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
    provider: 'deepseek',
    keys: {},
    models: {},
    customBaseUrl: '',
    aiPrompt: '',
    aiMemory: true,
    voiceEngine: Platform.OS === 'android' ? 'kokoro' : 'system',
    kokoroZh: 3,
    kokoroEn: 0,
    cloudTtsUrl: 'https://api.openai.com/v1',
    cloudTtsModel: 'gpt-4o-mini-tts',
    cloudTtsVoice: 'alloy',
    cloudTtsKey: '',
  };
}

export async function loadSettings(): Promise<Settings> {
  const raw = await AsyncStorage.getItem(KEY);
  const base = defaultSettings();
  if (!raw) return base;
  try {
    const s: Settings = { ...base, ...JSON.parse(raw) };
    // move the old single DeepSeek key / model into the per-provider slots
    if (s.apiKey && !s.keys.deepseek) s.keys = { ...s.keys, deepseek: s.apiKey };
    if (s.aiModel && s.aiModel !== 'deepseek-flash' && !s.models.deepseek) s.models = { ...s.models, deepseek: s.aiModel };
    return s;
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

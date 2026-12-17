// livestt.ts — "speak and recognize at the same time" with the phone's built-in speech recognizer.
// Audio comes from the phone mic, or the Bluetooth earphone mic when earphones are connected.
// The text is (almost) ready the moment the button is released.
import { ExpoSpeechRecognitionModule as SR } from 'expo-speech-recognition';
import type { Lang } from './i18n';

let permitted: boolean | null = null;
let finals = '';
let interim = '';
let active = false;
let onText: ((t: string) => void) | null = null;
let endWaiters: (() => void)[] = [];
let lastError = '';

SR.addListener('result', (ev) => {
  const t = ev.results?.[0]?.transcript ?? '';
  if (ev.isFinal) {
    finals += t;
    interim = '';
  } else interim = t;
  onText?.(current());
});
SR.addListener('error', (ev) => {
  lastError = `${ev.error}: ${ev.message}`;
});
SR.addListener('end', () => {
  active = false;
  endWaiters.forEach((w) => w());
  endWaiters = [];
});

const current = () => (finals + interim).trim();

export function available(): boolean {
  try {
    return SR.isRecognitionAvailable();
  } catch {
    return false;
  }
}

export async function ensurePermission(): Promise<boolean> {
  if (permitted) return true;
  const r = await SR.requestPermissionsAsync();
  permitted = r.granted;
  return permitted;
}

/** Start listening. onUpdate gets the text so far (for showing it live). */
export async function begin(lang: Lang, onUpdate: (t: string) => void) {
  if (!(await ensurePermission())) throw new Error('mic permission denied');
  finals = '';
  interim = '';
  lastError = '';
  onText = onUpdate;
  active = true;
  SR.start({
    lang: lang === 'zh' ? 'zh-CN' : 'en-US',
    interimResults: true,
    continuous: true,
    addsPunctuation: true,
    maxAlternatives: 1,
  });
}

/** Stop listening and return the recognized text (waits at most ~0.8 s for the final result). */
export async function finish(): Promise<string> {
  if (!active) return current();
  const ended = new Promise<void>((r) => endWaiters.push(r));
  SR.stop();
  await Promise.race([ended, new Promise((r) => setTimeout(r, 800))]);
  onText = null;
  if (!current() && lastError && !/no-speech|nomatch/.test(lastError)) throw new Error('speech: ' + lastError);
  return current();
}

export function cancel() {
  onText = null;
  if (active) SR.abort();
}

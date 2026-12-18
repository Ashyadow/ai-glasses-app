// kokoro.ts — offline AI voice (Kokoro multi-lang v1.1, Chinese + English, 103 voices) running on the
// phone through sherpa-onnx. The model is bundled in the Android APK under assets/models/kokoro.
import { Platform } from 'react-native';
import type { createStreamingTTS } from 'react-native-sherpa-onnx/tts';

// Loaded lazily (Android only) so the iPhone app, which doesn't include this native module, never touches it.
type Engine = Awaited<ReturnType<typeof createStreamingTTS>>;

let engine: Engine | null = null;
let loading: Promise<Engine> | null = null;
let sampleRate = 24000;
let playerOn = false;
let playEnd = 0;           // when the audio written so far will have finished playing (ms clock)
let genQueue: Promise<void> = Promise.resolve();
let generation = 0;        // bumps on stop() so queued sentences are dropped

export const supported = () => Platform.OS === 'android';
export let lastError = '';

export function load(): Promise<Engine> {
  if (engine) return Promise.resolve(engine);
  if (!loading) {
    loading = (async () => {
      if (!supported()) throw new Error('AI voice is Android-only');
      const { resolveModelPath } = require('react-native-sherpa-onnx');
      const { createStreamingTTS } = require('react-native-sherpa-onnx/tts');
      // first run copies the model out of the APK (~190 MB, a few seconds)
      const dir = await resolveModelPath({ type: 'asset', path: 'models/kokoro' });
      const fst = ['date-zh.fst', 'phone-zh.fst', 'number-zh.fst'].map((f) => `${dir}/${f}`).join(',');
      const e: Engine = await createStreamingTTS({
        modelPath: { type: 'file', path: dir },
        modelType: 'kokoro',
        numThreads: 4,
        ruleFsts: fst,
      });
      sampleRate = (await e.getSampleRate?.()) || 24000;
      engine = e;
      return e;
    })().catch((err) => {
      lastError = String(err?.message ?? err);
      loading = null;
      throw err;
    });
  }
  return loading;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The lexicon is lower-case; "iPhone" → "iphone" so English words inside Chinese are pronounced.
const clean = (t: string) =>
  t.replace(/[*#`_>|~]/g, ' ').replace(/[A-Za-z][A-Za-z']*/g, (w) => w.toLowerCase()).trim();

/**
 * Speak one sentence. Sentences are generated one after another while earlier ones are still
 * playing; resolves true when this sentence has finished playing, false if Kokoro failed.
 */
export function speak(text: string, sid: number, speed: number, onStart?: () => void): Promise<boolean> {
  const myGen = generation;
  let done!: (ok: boolean) => void;
  const finished = new Promise<boolean>((r) => (done = r));
  genQueue = genQueue.then(async () => {
    if (myGen !== generation) return done(true);
    try {
      const e = await load();
      if (!playerOn) {
        await e.startPcmPlayer(sampleRate, 1);
        playerOn = true;
      }
      await new Promise<void>((resolve, reject) => {
        e.generateSpeechStream(clean(text), { sid, speed }, {
          onChunk: (c: any) => {
            if (myGen !== generation) return;
            const samples: number[] = c.samples;
            e.writePcmChunk(samples);
            const now = Date.now();
            if (onStart) { const f = onStart; onStart = undefined; setTimeout(f, Math.max(0, playEnd - now)); }
            playEnd = Math.max(playEnd, now) + (samples.length / (c.sampleRate || sampleRate)) * 1000;
          },
          onEnd: () => resolve(),
          onError: (err: any) => reject(new Error(err?.message ?? 'tts error')),
        }).catch(reject);
      });
    } catch (err: any) {
      lastError = String(err?.message ?? err);
      done(false);
      return;
    }
    // resolve once this sentence has been played, but let the next one start generating now
    const wait = playEnd - Date.now();
    (wait > 0 ? sleep(wait + 80) : Promise.resolve()).then(() => done(true));
  }).catch(() => {});
  return finished;
}

export async function stop() {
  generation++;
  playEnd = 0;
  if (engine && playerOn) {
    playerOn = false;
    try {
      await engine.cancelSpeechStream();
    } catch {}
    try {
      await engine.stopPcmPlayer();
    } catch {}
  }
}

/** Voices offered in Settings (speaker ids in kokoro-multi-lang-v1_1). */
export const VOICES = {
  zh: [
    { sid: 3, female: true }, { sid: 10, female: true }, { sid: 30, female: true }, { sid: 50, female: true },
    { sid: 58, female: false }, { sid: 60, female: false }, { sid: 70, female: false }, { sid: 90, female: false },
  ],
  en: [
    { sid: 0, female: true, accent: 'us' }, { sid: 1, female: true, accent: 'us' }, { sid: 2, female: true, accent: 'gb' },
  ],
};

// stt.ts — on-device Whisper speech-to-text (whisper.rn), like pc_host stt.py with faster-whisper.
import { File, Paths } from 'expo-file-system';
import { initWhisper, WhisperContext } from 'whisper.rn';
import { bytesToB64 } from './b64';

const FILES = { small: 'ggml-small-q5_1.bin', base: 'ggml-base-q5_1.bin' } as const;
const MIN_BYTES = { small: 150e6, base: 50e6 };
// hf-mirror.com first: huggingface.co is often unreachable from mainland China.
const MIRRORS = [
  'https://hf-mirror.com/ggerganov/whisper.cpp/resolve/main/',
  'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/',
];

const HALLUCINATIONS = ['谢谢观看', '谢谢大家', '字幕由Amara.org社区提供', 'thank you', 'thanks for watching'];

let ctx: WhisperContext | null = null;
let ctxModel = '';

function modelFile(m: 'small' | 'base') {
  return new File(Paths.document, FILES[m]);
}

export function isDownloaded(m: 'small' | 'base') {
  const f = modelFile(m);
  return f.exists && (f.size ?? 0) > MIN_BYTES[m];
}

export async function download(m: 'small' | 'base') {
  const dest = modelFile(m);
  let lastErr: unknown = null;
  for (const url of MIRRORS) {
    try {
      // expo-file-system downloads to a temp file and only moves it into place on success
      const got = await File.downloadFileAsync(url + FILES[m], dest, { idempotent: true });
      if ((got.size ?? 0) < MIN_BYTES[m]) {
        got.delete();
        throw new Error('incomplete download');
      }
      return;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error('download failed');
}

export async function load(m: 'small' | 'base') {
  if (ctx && ctxModel === m) return;
  if (ctx) await ctx.release().catch(() => {});
  ctx = null;
  ctx = await initWhisper({ filePath: modelFile(m).uri });
  ctxModel = m;
}

export const ready = () => ctx !== null;

export async function transcribe(wav: Uint8Array, lang: 'zh' | 'en'): Promise<string> {
  if (!ctx) throw new Error('speech model not loaded');
  const { promise } = ctx.transcribe('data:audio/wav;base64,' + bytesToB64(wav), {
    language: 'auto',
    beamSize: 1,
    maxThreads: 4,
    prompt: lang === 'zh' ? '以下是普通话的句子，使用简体中文和标点。' : undefined,
  });
  const res = await promise;
  const text = (res.result ?? '').replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim();
  const bare = text.replace(/[ 。.!！]/g, '').toLowerCase();
  if (!bare || HALLUCINATIONS.some((h) => bare === h.replace(/[ 。.!！]/g, '').toLowerCase())) return '';
  return text;
}

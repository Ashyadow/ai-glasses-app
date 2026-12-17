// stt.ts — on-device Whisper speech-to-text (whisper.rn).
// The model ships INSIDE the app (assets/models/ggml-base-q5_1.bin, added by the cloud build),
// so nothing has to be downloaded from huggingface (often blocked in mainland China).
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import { initWhisper, WhisperContext } from 'whisper.rn';
import { bytesToB64 } from './b64';

const MODEL_NAME = 'ggml-base-q5_1.bin';
const MIN_BYTES = 40e6;
const HALLUCINATIONS = ['谢谢观看', '谢谢大家', '字幕由Amara.org社区提供', 'thank you', 'thanks for watching'];

let ctx: WhisperContext | null = null;

const target = () => new File(Paths.document, MODEL_NAME);

// free the space used by the older, slower model
try {
  const old = new File(Paths.document, 'ggml-small-q5_1.bin');
  if (old.exists) old.delete();
} catch {}

/** Copy the bundled model out of the app package once (≈10 s), then load it. */
export async function prepare(onStep?: (s: 'copying' | 'loading') => void) {
  if (ctx) return;
  const dest = target();
  if (!(dest.exists && (dest.size ?? 0) > MIN_BYTES)) {
    onStep?.('copying');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const asset = Asset.fromModule(require('../assets/models/ggml-base-q5_1.bin'));
    await asset.downloadAsync();
    if (!asset.localUri) throw new Error('bundled speech model missing');
    const src = new File(asset.localUri);
    if (dest.exists) dest.delete();
    await src.copy(dest);
    if ((dest.size ?? 0) < MIN_BYTES) throw new Error('speech model copy incomplete');
  }
  onStep?.('loading');
  ctx = await initWhisper({ filePath: dest.uri.replace(/^file:\/\//, '') });
}

export const ready = () => ctx !== null;

export async function transcribe(wav: Uint8Array, lang: 'zh' | 'en'): Promise<string> {
  if (!ctx) throw new Error('speech model not loaded');
  const { promise } = ctx.transcribe('data:audio/wav;base64,' + bytesToB64(wav), {
    language: 'auto',
    beamSize: 1,
    maxThreads: 6,
    prompt: lang === 'zh' ? '以下是普通话的句子，使用简体中文和标点。' : undefined,
  });
  const res = await promise;
  const text = (res.result ?? '').replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim();
  const bare = text.replace(/[ 。.!！]/g, '').toLowerCase();
  if (!bare || HALLUCINATIONS.some((h) => bare === h.replace(/[ 。.!！]/g, '').toLowerCase())) return '';
  return text;
}

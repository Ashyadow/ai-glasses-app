// cloudtts.ts — cloud AI voice through an OpenAI-compatible /audio/speech API.
// Off until the user fills in a key in Settings.
import { playFile, stopPlayback, writeTemp } from './audio';
import type { Settings } from './settings';

export const configured = (s: Settings) => !!s.cloudTtsKey.trim() && !!s.cloudTtsUrl.trim();

let n = 0;
let queue: Promise<unknown> = Promise.resolve();
let generation = 0;

async function fetchAudio(s: Settings, text: string): Promise<string> {
  const r = await fetch(s.cloudTtsUrl.trim().replace(/\/$/, '') + '/audio/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.cloudTtsKey.trim() },
    body: JSON.stringify({ model: s.cloudTtsModel.trim(), voice: s.cloudTtsVoice.trim(), input: text, response_format: 'mp3', speed: s.speechRate }),
  });
  if (!r.ok) throw new Error(`TTS ${r.status}: ${(await r.text()).slice(0, 120)}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  return writeTemp(`tts_${n++ % 8}.mp3`, bytes);
}

/** Download starts right away (in parallel); playback is in order. Resolves false on failure. */
export function speak(s: Settings, text: string, onStart?: () => void): Promise<boolean> {
  const g = generation;
  const audio = fetchAudio(s, text);
  audio.catch(() => {}); // handled below
  const p = queue.then(async () => {
    if (g !== generation) return true;
    try {
      const uri = await audio;
      onStart?.();
      await playFile(uri);
      return true;
    } catch {
      return false;
    }
  });
  queue = p.catch(() => {});
  return p;
}

export function stop() {
  generation++;
  stopPlayback();
}

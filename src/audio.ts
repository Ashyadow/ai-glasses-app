// audio.ts — play a sound file (cloud AI voice, glasses mic test) and wait until it ends.
import { createAudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

let current: ReturnType<typeof createAudioPlayer> | null = null;
let currentDone: (() => void) | null = null;

export async function writeTemp(name: string, bytes: Uint8Array): Promise<string> {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  await f.write(bytes);
  return f.uri;
}

export function playFile(uri: string): Promise<void> {
  stopPlayback();
  return new Promise((resolve) => {
    const p = createAudioPlayer(uri);
    current = p;
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(guard);
      sub.remove();
      try { p.remove(); } catch {}
      if (current === p) { current = null; currentDone = null; }
      resolve();
    };
    currentDone = done;
    const sub = p.addListener('playbackStatusUpdate', (s: any) => { if (s.didJustFinish) done(); });
    const guard = setTimeout(done, 120000);
    p.play();
  });
}

export function stopPlayback() {
  if (current) {
    try { current.pause(); } catch {}
    currentDone?.();
  }
}

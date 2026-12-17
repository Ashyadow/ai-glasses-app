// history.ts — every interaction (photo + what was heard + AI answer), saved on the phone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

export type Kind = 'tap' | 'voice' | 'ask' | 'remember' | 'memory';
export type Entry = {
  id: string;
  time: string;        // "2026-12-17 19:30:12"
  kind: Kind;
  photo?: string;      // file:// uri of the saved JPEG
  heard?: string;      // what the glasses mic heard (speech-to-text)
  question?: string;   // typed / default question
  answer?: string;     // AI reply
  error?: string;
  timing?: string;     // where the time went, e.g. 识别 2.1s · 开始说话 4.0s
  pending?: boolean;   // still working
};

const KEY = 'history.v1';
const MAX = 500;
const photoDir = () => new Directory(Paths.document, 'photos');

export function now() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export async function savePhoto(id: string, jpeg: Uint8Array): Promise<string> {
  const dir = photoDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const f = new File(dir, `${id}.jpg`);
  if (!f.exists) f.create();
  await f.write(jpeg);
  return f.uri;
}

export async function loadHistory(): Promise<Entry[]> {
  try {
    const list: Entry[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    return list.map((e) => (e.pending ? { ...e, pending: false } : e));
  } catch {
    return [];
  }
}

let writing = Promise.resolve();
export function saveHistory(list: Entry[]) {
  const trimmed = list.slice(0, MAX);
  const dropped = list.slice(MAX);
  writing = writing.then(async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify(trimmed));
    for (const e of dropped) deletePhoto(e);
  });
  return writing;
}

function deletePhoto(e: Entry) {
  try {
    if (e.photo) {
      const f = new File(e.photo);
      if (f.exists) f.delete();
    }
  } catch {}
}

export async function clearHistory(list: Entry[]) {
  list.forEach(deletePhoto);
  await AsyncStorage.removeItem(KEY);
}

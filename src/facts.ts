// facts.ts — the AI's long-term memory about the user (name, preferences, people, habits...).
// After each conversation a small background AI call decides what to add or forget.
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Fact = { id: string; text: string; time: string };

const KEY = 'facts.v1';
const MAX = 60;

export async function loadFacts(): Promise<Fact[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
  } catch {
    return [];
  }
}

export async function saveFacts(list: Fact[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
}

export async function deleteFact(id: string) {
  await saveFacts((await loadFacts()).filter((f) => f.id !== id));
}

export async function clearFacts() {
  await AsyncStorage.removeItem(KEY);
}

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Apply {"add": [...], "remove": [ids]} from the memory model. */
export async function applyUpdate(update: { add?: unknown; remove?: unknown }): Promise<Fact[]> {
  let list = await loadFacts();
  const remove = Array.isArray(update.remove) ? update.remove.map(String) : [];
  const add = Array.isArray(update.add) ? update.add.map((x) => String(x).trim()).filter(Boolean) : [];
  if (!remove.length && !add.length) return list;
  list = list.filter((f) => !remove.includes(f.id));
  for (const text of add.slice(0, 5)) {
    if (text.length > 200 || list.some((f) => f.text === text)) continue;
    list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text, time: stamp() });
  }
  await saveFacts(list);
  return list;
}

export const MEMORY_EXTRACT_PROMPT = `你负责管理一个 AI 眼镜助手对用户的长期记忆。根据下面这轮对话，判断有没有值得长期记住的、关于用户本人的信息：名字、称呼、家人朋友、喜好、忌口、过敏、习惯、工作学习、住处、常用物品放在哪、用户明确说"记住……"的内容等。
不要记：一次性的问题、画面里的普通物品、天气新闻等常识、AI 自己的回答。
如果用户说"忘掉/别记……"，或者新信息和旧记忆冲突，就把旧记忆的 id 放进 remove。
每条记忆用一句简短的话写，用用户所用的语言。
只输出 JSON，不要别的文字，格式：{"add": ["..."], "remove": ["id"]}。没有要改的就输出 {"add": [], "remove": []}。`;

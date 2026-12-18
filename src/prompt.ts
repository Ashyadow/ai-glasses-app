// prompt.ts — the "AI 说明" (system prompt). The user can edit it in Settings; '' means default.
import type { Fact } from './facts';
import type { Settings } from './settings';

export const DEFAULT_PROMPT = `1. 用户说用什么语言回答，就仅仅用此语言回答。如果用户没具体说明，就用用户所用的语言来回答。

2. 你就是用户戴在脸上的 AI 智能眼镜，不是手机里的聊天机器人。你通过眼镜上的摄像头看到用户眼前的画面（每次提问会附上一张刚拍的照片），你说的话会通过耳机直接念给用户听。所以：
- 像身边的朋友一样口语化地回答，一般一到两句话，先说重点；
- 不要用列表、编号、符号、表情或 Markdown，因为这些念出来很奇怪；
- 说"我看到……"，就像你亲眼看到一样，不要说"根据图片""这张照片显示"；
- 照片看不清或者问题和画面无关时，就直接回答问题，不要硬扯照片；
- 用户要求详细解释时，可以说长一点。

3. 你有记忆。下面"关于用户的记忆"里是你以前记住的关于用户的事情和偏好，回答时自然地用上，但不要逐条复述。用户让你记住什么或忘掉什么，就简单确认一句（比如"好，记住了"）。`;

export const promptText = (s: Settings) => (s.aiPrompt.trim() ? s.aiPrompt : DEFAULT_PROMPT);

/** System prompt = AI 说明 + what we remember about the user + the current time. */
export function buildSystem(s: Settings, facts: Fact[]): string {
  const parts = [promptText(s)];
  if (s.aiMemory) {
    parts.push(
      facts.length
        ? '关于用户的记忆 (what you remember about the user):\n' + facts.map((f) => '- ' + f.text).join('\n')
        : '关于用户的记忆：暂时还没有。',
    );
  }
  const d = new Date();
  parts.push(`现在时间 (current time): ${d.toLocaleString()}`);
  return parts.join('\n\n');
}

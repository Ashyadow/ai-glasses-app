export type Lang = 'zh' | 'en';

const zh = {
  title: 'AI 眼镜助手',
  ring: '戒指', glasses: '眼镜', speech: '语音识别', ai: 'AI',
  scanning: '正在找戒指…', connected: '已连接', notFound: '没找到',
  btOff: '请打开手机蓝牙', btDenied: '没有蓝牙权限，请在系统设置里允许',
  online: '在线', offline: '连不上', checking: '检查中…',
  modelMissing: '还没下载（点这里下载）', modelDownloading: '下载中，请稍等…', modelLoading: '加载中…', modelReady: '就绪', modelError: '下载失败，点这里重试',
  keyMissing: '还没填密钥（去设置）', keyOk: '已设置',
  tap: '拍照问"这是什么"', holdToTalk: '按住说话（用眼镜麦克风）', releaseToSend: '松开发送',
  remember: '记住这个画面', typeQuestion: '打字提问（会拍照）', askMemory: '问记忆，例如：我钥匙放哪了',
  send: '发送', settings: '设置', back: '返回', save: '保存',
  log: '记录', clear: '清空',
  apiKey: 'DeepSeek 密钥 (sk-...)', aiModel: 'AI 模型名', glassesAddr: '眼镜地址（IP 或 ai-glasses.local）',
  findGlasses: '自动查找眼镜', finding: '正在查找…', foundAt: '找到眼镜：', notFoundGlasses: '没找到眼镜。确认眼镜已连上手机热点，或手动填 IP。',
  whisperModel: '语音模型', modelSmall: '标准（准确，约 190 MB）', modelBase: '快速（省空间，约 60 MB）',
  language: '界面和回答语言', keepAwake: '保持屏幕常亮（推荐，锁屏后可能收不到戒指信号）',
  speechRate: '朗读语速', test: '测试', testSpeech: '你好，我是你的眼镜助理。',
  voice: '朗读声音（点一下试听并选用）', voiceAuto: '自动选最好的', noVoices: '手机里没有中文语音。请到 系统设置 → 文字转语音 里安装中文语音包。',
  voiceHelp: '声音不好听？可以在手机 系统设置 → 无障碍/辅助功能 → 文字转语音 里换一个引擎（比如讯飞、小米小爱、Google），再下载"高质量"中文语音，然后回到这里选。带 ★ 或 network 的一般更自然。',
  memoryList: '已记住的画面', noMemories: '还没有记忆', deleteAll: '全部删除',
  default_question: '这是什么？',
  tooShort: '太短了，按住按钮再说一次。', notHeard: '没听清，请再说一次。', error: '出错了，请再试一次。',
  remembered: '记住了。', noMemory: '我还没有任何记忆。先双击戒指让我记住点东西吧。',
  busy: '还在处理上一个请求',
  needKey: '请先在设置里填 DeepSeek 密钥',
  needModel: '语音模型还没下载好，请在主页点语音识别那一行下载。',
  glassesDown: '连不上眼镜，请检查眼镜地址和热点。',
  badKey: 'DeepSeek 密钥不对，请在设置里重新填。',
  hotspotHelp: '用法：打开手机热点（2.4 GHz；iPhone 要打开"最大兼容性"），让眼镜连上热点，然后点"自动查找眼镜"。',
  you: '你', assistant: '助手',
  memoryPrompt: '下面是用户之前让你记住的画面（时间 + 描述）：',
  userAsks: '用户问：',
  rememberThis: '记住这个画面。',
};

const en: typeof zh = {
  title: 'AI Glasses Hub',
  ring: 'Ring', glasses: 'Glasses', speech: 'Speech', ai: 'AI',
  scanning: 'Looking for ring…', connected: 'Connected', notFound: 'Not found',
  btOff: 'Please turn on Bluetooth', btDenied: 'Bluetooth permission denied — allow it in Settings',
  online: 'Online', offline: 'Unreachable', checking: 'Checking…',
  modelMissing: 'Not downloaded (tap to download)', modelDownloading: 'Downloading…', modelLoading: 'Loading…', modelReady: 'Ready', modelError: 'Download failed, tap to retry',
  keyMissing: 'No API key (open Settings)', keyOk: 'Set',
  tap: 'Photo: "What is this?"', holdToTalk: 'Hold to talk (glasses mic)', releaseToSend: 'Release to send',
  remember: 'Remember this scene', typeQuestion: 'Type a question (takes a photo)', askMemory: 'Ask memory, e.g. where are my keys',
  send: 'Send', settings: 'Settings', back: 'Back', save: 'Save',
  log: 'Log', clear: 'Clear',
  apiKey: 'DeepSeek API key (sk-...)', aiModel: 'AI model name', glassesAddr: 'Glasses address (IP or ai-glasses.local)',
  findGlasses: 'Find glasses automatically', finding: 'Searching…', foundAt: 'Found glasses at ', notFoundGlasses: 'Glasses not found. Make sure they joined the phone hotspot, or type the IP.',
  whisperModel: 'Speech model', modelSmall: 'Standard (accurate, ~190 MB)', modelBase: 'Fast (smaller, ~60 MB)',
  language: 'Interface & answer language', keepAwake: 'Keep screen on (recommended; ring events may stop when locked)',
  speechRate: 'Speech rate', test: 'Test', testSpeech: 'Hello, I am your glasses assistant.',
  voice: 'Voice (tap to preview and select)', voiceAuto: 'Pick the best automatically', noVoices: 'No English voices installed. Install one in system Settings → Text-to-speech.',
  voiceHelp: 'Voice sounds bad? In system Settings → Accessibility → Text-to-speech, switch engine (e.g. Google) and download a high-quality voice, then pick it here. Voices marked ★ or "network" usually sound more natural.',
  memoryList: 'Remembered scenes', noMemories: 'No memories yet', deleteAll: 'Delete all',
  default_question: 'What is this?',
  tooShort: 'Too short. Hold the button and try again.', notHeard: "Sorry, I didn't catch that.", error: 'Something went wrong, please try again.',
  remembered: 'Got it, remembered.', noMemory: "I don't have any memories yet. Double-tap the ring to save one.",
  busy: 'Still working on the last request',
  needKey: 'Please enter your DeepSeek key in Settings first',
  needModel: 'Speech model is not downloaded yet. Tap the Speech row on the main screen.',
  glassesDown: 'Cannot reach the glasses. Check the glasses address and hotspot.',
  badKey: 'The DeepSeek key is wrong. Please re-enter it in Settings.',
  hotspotHelp: 'How to: turn on the phone hotspot (2.4 GHz; on iPhone enable "Maximize Compatibility"), let the glasses join it, then tap "Find glasses".',
  you: 'You', assistant: 'Assistant',
  memoryPrompt: 'Scenes the user asked you to remember earlier (time + description):',
  userAsks: 'User asks: ',
  rememberThis: 'Remember this scene.',
};

export const STRINGS = { zh, en };
export type Strings = typeof zh;

export const SYSTEM_PROMPT: Record<Lang, string> = {
  zh: '你是戴在用户眼镜上的私人助理。用户看到什么，你就看到那张照片。回答会通过耳机念给用户听，所以：用中文口语回答，一到两句话，不超过 50 个字，不要用列表、符号、Markdown。直接说重点。',
  en: "You are a personal assistant on the user's glasses. You see the photo of what the user sees. Your answer is read aloud through earphones, so answer in spoken English, one or two short sentences, no lists, symbols or Markdown. Get straight to the point.",
};

export const MEMORY_SYSTEM: Record<Lang, string> = {
  zh: '你在帮用户记录他看到的场景，方便以后找东西。用中文写一到两句话：画面里有哪些物品（尤其是钥匙、钱包、手机、眼镜这类容易丢的东西）、它们放在哪里、周围环境是什么。',
  en: 'You are helping the user log scenes so they can find things later. In one or two English sentences, list the objects in view (especially easy-to-lose items like keys, wallet, phone, glasses), where they are, and the surroundings.',
};

export const TTS_LANG: Record<Lang, string> = { zh: 'zh-CN', en: 'en-US' };

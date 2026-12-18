import type { Lang } from '../i18n';
const zh = {
  aiModel: 'AI 模型', settings: '设置', glasses: '眼镜', glove: '手套',
  hold: '按住说话', release: '松开发送', thinking: '思考中', typeHere: '输入问题（会先拍照）', send: '发送',
  photoAsk: '拍照提问', remember: '记住画面',
  online: '已连接', offline: '未连接', searching: '搜索中',
  emptyTitle: 'AI GLASS', emptySub: '按住下方按钮说话\n或单击手套，拍照提问',
  // glasses page
  gTitle: '眼镜连接', gStatus: '状态', gAddr: '眼镜地址', gFind: '自动查找', gTest: '拍一张试试', gHelp: '使用方法：\n1. 打开手机热点（2.4 GHz；iPhone 打开"最大兼容性"）\n2. 给眼镜通电，等它连上热点\n3. 点"自动查找"，或在 设置→个人热点→已连接设备 里找到眼镜的 IP 填进来',
  // glove page
  vTitle: '手套连接', vStatus: '蓝牙状态', vName: '设备名称', vTest: '测试震动', vHelp: '手套通电后会自动连接，连上时会短震一下。\n单击 = 拍照提问　双击 = 记住画面\n按住按钮 = 说话，松开 = 发送',
  // model page
  mTitle: 'AI 模型', mKey: 'DeepSeek 密钥', mKeyHint: 'sk- 开头，只保存在这台手机里', mCustom: '自定义模型名', mFlash: '看图·速度快（推荐）',
  // settings
  sLang: '语言', sMic: '按住说话用的麦克风', sMicPhone: '手机 / 蓝牙耳机', sMicPhoneD: '边说边识别，最快', sMicGlasses: '眼镜麦克风', sMicGlassesD: '松开后再识别，较慢',
  sVoice: '朗读音色', sVoiceAuto: '自动选择最好听的', sVoiceHelp: '都不好听？在手机 设置 → 无障碍 → 文字转语音 里换成讯飞、小爱或 Google 引擎，并下载高品质中文语音。',
  sRate: '语速', sAwake: '保持屏幕常亮', sAwakeD: '推荐开启，锁屏后可能收不到手套信号',
  sUpdate: '检查更新', sVersion: '版本', sMemories: '已记住的画面', sNoMem: '还没有记忆', sDelAll: '全部删除', sHistory: '对话记录', sClearHistory: '清空对话和照片',

  // model page (multi-provider)
  mService: '选择 AI 服务', mUrl: '接口地址', mModel: '模型', mModelHint: '可以点上面的推荐，也可以自己输入模型名', mKeyFor: '密钥', mKeyWhere: '只保存在这台手机里。去这里申请：', mKeySet: '已填密钥', mKeyNone: '未填密钥', mTest: '测试连接', mTestOk: '连接成功：', mUsing: '正在使用',
  mVision: '要选能看图片的模型，不然拍照提问它看不到画面。',
  // AI 说明 + memory
  sPrompt: 'AI 说明', sPromptD: '告诉 AI 它是谁、怎么回答。改完自动保存。', sPromptReset: '恢复默认说明', sPromptCustom: '已自定义',
  sMemAI: 'AI 记忆', sMemAID: '自动记住你的名字、喜好、习惯等，下次回答时用上', sNoFacts: '还没有记住任何事。和 AI 聊聊你自己，或者说"记住……"。', sFactsDel: '删除',
  // voice engine
  sEngine: '朗读声音', eKokoro: 'AI 配音（离线，推荐）', eKokoroD: '手机里自带的 AI 声音，不用网络，所有手机都一样好听', eKokoroIos: 'iPhone 版暂时不支持，会用手机自带声音',
  eCloud: '云端 AI 配音', eCloudD: '更自然，需要网络和密钥（OpenAI 兼容接口）', eCloudNoKey: '还没填密钥，现在会用手机自带声音',
  eSystem: '手机自带声音', eSystemD: '用手机系统的朗读引擎，效果看手机',
  kZh: '中文声音', kEn: '英文声音', kFemale: '女声', kMale: '男声', kHigh: '音调较高', kMid: '音调适中', kLow: '音调较低',
  kUs: '美式', kGb: '英式', kLoading: 'AI 配音第一次加载中（约 10 秒）…', kReady: 'AI 配音已就绪', kError: 'AI 配音加载失败，暂时用手机自带声音：',
  cUrl: '接口地址', cModel: '模型', cVoice: '音色', cKey: '密钥（先空着也可以）',
  autoLang: '回答用什么语言，就自动用对应的中文或英文声音朗读。',
  // glasses console
  gShotInfo: '大小', gMic: '麦克风测试', gMicStart: '开始录音', gMicStop: '停止并播放', gMicRec: '录音中，请对着眼镜说话…', gMicGot: '录到', gMicFail: '麦克风不可用', gMicPlayFail: '获取录音失败', gMicMax: '录完会自动播放，最长 30 秒。',
  gInfo: '眼镜状态', gIp: 'IP 地址', gRssi: 'Wi-Fi 信号', gUp: '开机时间', gCaps: '已拍照', gMicS: '麦克风', gGood: '强', gOk: '中', gWeak: '弱', gOn: '正常', gNa: '不可用', gPsOn: '已开启', gPsOff: '未开启', gMin: '分', gSec: '秒', gNoInfo: '连上眼镜后显示',
  preview: '试听', back: '返回',
};
const en: typeof zh = {
  aiModel: 'AI Model', settings: 'Settings', glasses: 'Glasses', glove: 'Glove',
  hold: 'Hold to talk', release: 'Release to send', thinking: 'Thinking', typeHere: 'Type a question (takes a photo)', send: 'Send',
  photoAsk: 'Photo ask', remember: 'Remember',
  online: 'Connected', offline: 'Offline', searching: 'Searching',
  emptyTitle: 'AI GLASS', emptySub: 'Hold the button below to talk\nor tap the glove to ask about what you see',
  gTitle: 'Glasses', gStatus: 'Status', gAddr: 'Glasses address', gFind: 'Find automatically', gTest: 'Take a test photo', gHelp: 'How to:\n1. Turn on the phone hotspot (2.4 GHz; on iPhone enable "Maximize Compatibility")\n2. Power the glasses and wait for them to join\n3. Tap "Find", or copy the glasses IP from the hotspot\'s connected devices',
  vTitle: 'Glove', vStatus: 'Bluetooth', vName: 'Device name', vTest: 'Test vibration', vHelp: 'The glove connects by itself when powered and buzzes once.\nTap = photo question   Double tap = remember\nHold button = talk, release = send',
  mTitle: 'AI Model', mKey: 'DeepSeek API key', mKeyHint: 'Starts with sk-, stored only on this phone', mCustom: 'Custom model name', mFlash: 'Vision, fast (recommended)',
  sLang: 'Language', sMic: 'Microphone for hold-to-talk', sMicPhone: 'Phone / Bluetooth earphones', sMicPhoneD: 'Live recognition, fastest', sMicGlasses: 'Glasses mic', sMicGlassesD: 'Recognized after release, slower',
  sVoice: 'Voice', sVoiceAuto: 'Pick the best automatically', sVoiceHelp: 'None sound good? Switch the text-to-speech engine in system Settings → Accessibility and download a high-quality voice.',
  sRate: 'Speech rate', sAwake: 'Keep screen on', sAwakeD: 'Recommended; glove events may stop when locked',
  sUpdate: 'Check for updates', sVersion: 'Version', sMemories: 'Remembered scenes', sNoMem: 'No memories yet', sDelAll: 'Delete all', sHistory: 'History', sClearHistory: 'Clear chat & photos',

  mService: 'Choose AI service', mUrl: 'API address', mModel: 'Model', mModelHint: 'Tap a suggestion or type any model name', mKeyFor: 'API key', mKeyWhere: 'Stored only on this phone. Get one at: ', mKeySet: 'Key set', mKeyNone: 'No key', mTest: 'Test connection', mTestOk: 'Connected: ', mUsing: 'In use',
  mVision: 'Pick a model that can see images, otherwise photo questions won\'t work.',
  sPrompt: 'AI instructions', sPromptD: 'Tell the AI who it is and how to answer. Saved automatically.', sPromptReset: 'Restore default', sPromptCustom: 'Customized',
  sMemAI: 'AI memory', sMemAID: 'Remembers your name, likes and habits and uses them next time', sNoFacts: 'Nothing remembered yet. Tell the AI about yourself, or say "remember ...".', sFactsDel: 'Delete',
  sEngine: 'Voice', eKokoro: 'AI voice (offline, recommended)', eKokoroD: 'Built-in AI voice, no network needed, sounds the same on every phone', eKokoroIos: 'Not on iPhone yet; the phone voice is used',
  eCloud: 'Cloud AI voice', eCloudD: 'Most natural; needs network and a key (OpenAI-compatible)', eCloudNoKey: 'No key yet, using the phone voice for now',
  eSystem: 'Phone voice', eSystemD: "The phone's own text-to-speech; quality depends on the phone",
  kZh: 'Chinese voice', kEn: 'English voice', kFemale: 'Female', kMale: 'Male', kHigh: 'higher pitch', kMid: 'medium pitch', kLow: 'lower pitch',
  kUs: 'American', kGb: 'British', kLoading: 'Loading AI voice for the first time (~10 s)…', kReady: 'AI voice ready', kError: 'AI voice failed to load, using the phone voice: ',
  cUrl: 'API address', cModel: 'Model', cVoice: 'Voice', cKey: 'API key (can stay empty)',
  autoLang: 'Answers are read with the Chinese or English voice to match the answer language.',
  gShotInfo: 'Size', gMic: 'Microphone test', gMicStart: 'Start recording', gMicStop: 'Stop & play', gMicRec: 'Recording, speak to the glasses…', gMicGot: 'Recorded', gMicFail: 'Mic not available', gMicPlayFail: 'Failed to get audio', gMicMax: 'Plays back automatically. Max 30 s.',
  gInfo: 'Glasses status', gIp: 'IP', gRssi: 'Wi-Fi signal', gUp: 'Uptime', gCaps: 'Photos', gMicS: 'Mic', gGood: 'good', gOk: 'OK', gWeak: 'weak', gOn: 'OK', gNa: 'N/A', gPsOn: 'On', gPsOff: 'Off', gMin: 'min', gSec: 's', gNoInfo: 'Shown when the glasses are connected',
  preview: 'Preview', back: 'Back',
};
export const UI = { zh, en } as Record<Lang, typeof zh>;

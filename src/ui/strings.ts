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
  preview: 'Preview', back: 'Back',
};
export const UI = { zh, en } as Record<Lang, typeof zh>;

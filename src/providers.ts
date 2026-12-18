// providers.ts — AI providers the user can connect to. All but Claude speak the OpenAI-style
// /chat/completions API; Claude uses Anthropic's own Messages API (see ai.ts).

export type ProviderId =
  | 'deepseek' | 'openai' | 'claude' | 'gemini' | 'qwen' | 'kimi' | 'zhipu' | 'doubao' | 'custom';

export type Provider = {
  id: ProviderId;
  name: string;            // shown in the picker
  nameEn: string;
  kind: 'openai' | 'anthropic';
  baseUrl: string;         // editable for 'custom' only
  models: string[];        // suggestions, first = default; the user can also type any model id
  keyHint: string;         // what the key looks like
  keyUrl: string;          // where to get a key
  tokensField?: 'max_tokens' | 'max_completion_tokens';
};

export const PROVIDERS: Provider[] = [
  {
    id: 'deepseek', name: 'DeepSeek 深度求索', nameEn: 'DeepSeek', kind: 'openai',
    baseUrl: 'https://api.deepseek.com', models: ['deepseek-flash'],
    keyHint: 'sk-...', keyUrl: 'platform.deepseek.com',
  },
  {
    id: 'openai', name: 'OpenAI (ChatGPT)', nameEn: 'OpenAI (ChatGPT)', kind: 'openai',
    baseUrl: 'https://api.openai.com/v1', models: ['gpt-6-luna', 'gpt-6.3-astra'],
    keyHint: 'sk-...', keyUrl: 'platform.openai.com', tokensField: 'max_completion_tokens',
  },
  {
    id: 'claude', name: 'Claude (Anthropic)', nameEn: 'Claude (Anthropic)', kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com', models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
    keyHint: 'sk-ant-...', keyUrl: 'platform.claude.com',
  },
  {
    id: 'gemini', name: 'Google Gemini', nameEn: 'Google Gemini', kind: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', models: ['gemini-3.8-flash'],
    keyHint: 'AIza...', keyUrl: 'aistudio.google.com',
  },
  {
    id: 'qwen', name: '通义千问 (阿里云百炼)', nameEn: 'Qwen (Alibaba)', kind: 'openai',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', models: ['qwen3-vl-plus'],
    keyHint: 'sk-...', keyUrl: 'bailian.console.aliyun.com',
  },
  {
    id: 'kimi', name: 'Kimi (月之暗面)', nameEn: 'Kimi (Moonshot)', kind: 'openai',
    baseUrl: 'https://api.moonshot.cn/v1', models: ['kimi-k3', 'kimi-k3.1-pro-highspeed'],
    keyHint: 'sk-...', keyUrl: 'platform.kimi.com',
  },
  {
    id: 'zhipu', name: '智谱 GLM', nameEn: 'Zhipu GLM', kind: 'openai',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4', models: ['glm-4.5v'],
    keyHint: '...', keyUrl: 'open.bigmodel.cn',
  },
  {
    id: 'doubao', name: '豆包 (火山方舟)', nameEn: 'Doubao (Volcengine Ark)', kind: 'openai',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', models: ['doubao-seed-1-6-vision-250815'],
    keyHint: '...', keyUrl: 'console.volcengine.com/ark',
  },
  {
    id: 'custom', name: '自定义（OpenAI 兼容接口）', nameEn: 'Custom (OpenAI-compatible)', kind: 'openai',
    baseUrl: '', models: [],
    keyHint: '...', keyUrl: '',
  },
];

export const providerById = (id: string): Provider => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];

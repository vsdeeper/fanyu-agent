export const SETTINGS_MODAL_TITLE = '对话设置';

export const PROVIDER_CONFIG_SECTION = '供应商配置';
export const ADD_PROVIDER = '添加供应商';
export const PROVIDER_FIELD = '供应商';
export const API_KEY_FIELD = 'API Key';
export const BASE_URL_FIELD = 'Base URL';

export const CHAT_SECTION = '对话';
export const CHAT_PROVIDER_FIELD = '对话供应商';
export const MODEL_PRO_FIELD = 'Pro 模型';
export const MODEL_LITE_FIELD = 'Lite 模型';
export const MODEL_MINI_FIELD = 'Mini 模型';
export const REASONING_FIELD = '思考强度';

export const REASONING_EFFORT_LABEL: Record<'none' | 'low' | 'high' | 'max', string> = {
  none: '关闭',
  low: '低',
  high: '高',
  max: '最高',
};

export const GENERATE_SECTION = '生图';
export const EDIT_SECTION = '改图';
export const IMAGE_PROVIDER_FIELD = '供应商';
export const IMAGE_MODEL_FIELD = '模型';
export const IMAGE_SIZE_FIELD = '尺寸';
export const IMAGE_QUALITY_FIELD = '质量';

export const IMAGE_SIZE_LABEL: Record<string, string> = {
  '1K': '1K 标准',
  '2K': '2K 高清',
  '4K': '4K 超清',
};

export const IMAGE_QUALITY_LABEL: Record<string, string> = {
  low: '低质量',
  medium: '中等质量',
  high: '高质量',
  xhigh: '超高质量',
  max: '最高质量',
};

export const CAPABILITY_TAG_LABEL: Record<'chat' | 'generate' | 'edit', string> = {
  chat: '对话',
  generate: '生图',
  edit: '改图',
};

export const SAVE_OK = '设置已保存';
export const NEED_CHAT_PROVIDER = '请先在上方添加支持对话的供应商';
export const DELETE_PROVIDER_CONFIRM = '确认删除该供应商配置？';
export const DELETE_PROVIDER_OK = '删除';
export const DELETE_PROVIDER_CANCEL = '取消';

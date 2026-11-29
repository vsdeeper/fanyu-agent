import type { ProviderCapability } from '@/lib/model/types';

export const PROVIDER_SETTINGS_TITLE = '应用配置';
export const SECTION_PROVIDERS = '供应商';
export const SECTION_AMAP = '高德';
export const SECTION_AMAP_HINT = '保存在这台浏览器，逆地理时随请求带上。';
export const SECTION_LOCAL = '本机';
export const SECTION_LOCAL_HINT =
  '写入 data/local-config.json。数据目录如果已经在用，重启后才会换。';
export const ADD_PROVIDER = '添加供应商';
export const PROVIDER_FIELD = '供应商';
export const API_KEY_FIELD = 'API Key';
export const BASE_URL_FIELD = 'Base URL';
export const DATA_DIR_FIELD = '数据目录';
export const DATA_DIR_EXTRA = '会话、工作室和应用库都在这个目录下。换电脑用相对路径，例如 ./data';
export const REMOTE_DATA_DIR_FIELD = '云盘备份目录';
export const REMOTE_DATA_DIR_EXTRA =
  '数据同步的对端，指向云盘里的 data 目录。推到云盘的配置会带上同一路径';
export const AMAP_WEB_KEY_FIELD = '高德 Web 服务 Key';
export const AMAP_WEB_KEY_EXTRA = '控制台创建应用时，服务平台选「Web服务」';

export const CAPABILITY_TAG_LABEL: Record<ProviderCapability, string> = {
  chat: '对话',
  generate: '生图',
  edit: '改图',
  speech: '语音',
};

/** 百炼凭据只存业务空间域名，不拼语音合成路径。 */
export const BAILIAN_BASE_URL_PLACEHOLDER = 'https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com';
export const BAILIAN_BASE_URL_HINT = '换成自己的业务空间 ID。API Key 须与该地域一致。';

export const SAVE_OK = '应用配置已保存';
export const SAVE_RESTART = '已保存。数据目录要重启应用后才会换过去';
export const DELETE_PROVIDER_CONFIRM = '确认删除该供应商？';
export const DELETE_PROVIDER_OK = '删除';
export const DELETE_PROVIDER_CANCEL = '取消';

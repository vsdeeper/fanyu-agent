import {
  CHAT_SECTION,
  EDIT_SECTION,
  GENERATE_SECTION,
  PROVIDER_CONFIG_SECTION,
} from '../constants';
import type { SettingsClipboardSection } from './types';

export const COPY_BUTTON = '复制';
export const PASTE_BUTTON = '粘贴';

export const COPY_FAILED = '复制失败，请检查浏览器的剪贴板权限';
export const PASTE_FAILED = '读取剪贴板失败，请检查浏览器的剪贴板权限';
export const PASTE_EMPTY = '剪贴板是空的';

export const INVALID_JSON = '剪贴板内容不是有效的 JSON，请确认复制的是本页配置';
export const INVALID_SHAPE = '格式不对，请使用本页「复制」得到的配置';

export const PASTE_CONFIRM_OK = '覆盖';
export const PASTE_CONFIRM_CANCEL = '取消';

export const EMPTY_PROVIDERS_COPY = '还没有供应商配置，没有可复制的内容';
export const EMPTY_PROVIDERS_PASTE = '供应商配置是空的，无法粘贴';

export const SECTION_LABEL: Record<SettingsClipboardSection, string> = {
  providers: PROVIDER_CONFIG_SECTION,
  chat: CHAT_SECTION,
  generate: GENERATE_SECTION,
  edit: EDIT_SECTION,
};

export const copySuccess = (title: string) => `已复制「${title}」`;

/** 供应商复制不带密钥，成功提示里写明，避免用户以为 Key 已经在剪贴板里。 */
export const COPY_PROVIDERS_SUCCESS = '已复制「供应商配置」，不含 API Key';

export const PASTE_PROVIDERS_CONFIRM_DESCRIPTION =
  '粘贴会替换供应商和 Base URL。已有供应商的 API Key 会保留，新供应商需要重新填写';

export const pasteSuccess = (title: string) => `已粘贴「${title}」`;

export const pasteConfirmTitle = (title: string) => `覆盖当前「${title}」？`;

export const pasteConfirmDescription = (title: string) => `粘贴会替换本页已填写的「${title}」`;

export const sectionMismatch = (source: string, target: string) =>
  `剪贴板里是「${source}」，不能粘贴到「${target}」`;

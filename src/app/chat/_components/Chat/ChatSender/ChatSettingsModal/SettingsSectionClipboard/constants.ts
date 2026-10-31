import { CHAT_SECTION, EDIT_SECTION, GENERATE_SECTION } from '../constants';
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

export const SECTION_LABEL: Record<SettingsClipboardSection, string> = {
  chat: CHAT_SECTION,
  generate: GENERATE_SECTION,
  edit: EDIT_SECTION,
};

export const copySuccess = (title: string) => `已复制「${title}」`;

export const pasteSuccess = (title: string) => `已粘贴「${title}」`;

export const pasteConfirmTitle = (title: string) => `覆盖当前「${title}」？`;

export const pasteConfirmDescription = (title: string) => `粘贴会替换本页已填写的「${title}」`;

export const sectionMismatch = (source: string, target: string) =>
  `剪贴板里是「${source}」，不能粘贴到「${target}」`;

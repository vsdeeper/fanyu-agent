/** 稳定引用，避免 XMarkdown 每次把 components 默认成新 {} 触发 effect 循环 */
export const MARKDOWN_COMPONENTS = {};

export const MARKDOWN_STREAMING_OFF = { hasNextChunk: false };

export const VIEW_CHAT_LABEL = '查看原对话';
export const CHAT_DELETED_TOOLTIP = '原对话已删除';

export const IMAGE_SIZE = 160;

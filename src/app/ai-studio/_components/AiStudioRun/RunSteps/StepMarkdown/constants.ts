/** 稳定引用，避免 XMarkdown useStreaming 每次把 components 默认成新 {} 触发 effect 循环 */
export const MARKDOWN_COMPONENTS = {};

export const MARKDOWN_STREAMING_ON = { hasNextChunk: true };

export const MARKDOWN_STREAMING_OFF = { hasNextChunk: false };

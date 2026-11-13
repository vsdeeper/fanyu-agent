import 'server-only';

import { generateText } from 'ai';

import {
  getChatProvider,
  getModelId,
  getTitleReasoningEffort,
} from '@/app/api/chat/_server/providers/config';
import { getChatProviderRuntimeFor } from '@/app/api/chat/_server/providers/resolve';

/** 中文标题硬上限（字）；调用方写进 instructions，清洗时强制执行 */
export const SHORT_TITLE_MAX_CJK_CHARS = 20;
/** 英文标题硬上限（词） */
export const SHORT_TITLE_MAX_EN_WORDS = 8;

const BREAK_CHARS = ['，', '。', '、', ' ', '·', '-', '/', '：', ':'];
const CJK_RE = /[\u3400-\u9fff\uF900-\uFAFF]/;
const MIN_BREAK_INDEX = 4;

/**
 * 按中文 20 字 / 英文 8 词硬截；优先在标点或空白处断开。
 */
function clampTitleLength(text: string): string {
  if (CJK_RE.test(text)) {
    if (text.length <= SHORT_TITLE_MAX_CJK_CHARS) return text;
    const window = text.slice(0, SHORT_TITLE_MAX_CJK_CHARS);
    const breakIdx = Math.max(...BREAK_CHARS.map((char) => window.lastIndexOf(char)));
    return (breakIdx >= MIN_BREAK_INDEX ? window.slice(0, breakIdx) : window).trim();
  }

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= SHORT_TITLE_MAX_EN_WORDS) return text;
  return words.slice(0, SHORT_TITLE_MAX_EN_WORDS).join(' ');
}

/**
 * 清洗模型标题：去引号与「标题：」前缀、去句末标点，并强制字数上限。
 */
export function sanitizeTitle(raw: string): string | undefined {
  let text = raw.trim();
  const firstLine = text.split(/\r?\n/).find((line) => line.trim());
  if (firstLine) text = firstLine.trim();
  text = text.replace(/^["「『"'`]+|["」』"'`]+$/g, '').trim();
  text = text.replace(/^(标题|Title)\s*[:：]\s*/i, '');
  text = text.replace(/\s+/g, ' ').trim();
  text = text.replace(/[。.…、，,.;；!！?？]+$/u, '');
  if (!text) return undefined;
  return clampTitleLength(text) || undefined;
}

/**
 * 用当前请求的 mini 模型出一个短标题，返回清洗后的结果；输出为空时返回 undefined。
 * 须在 runWithChatSettings 内调用；模型异常原样抛出，由调用方决定兜底。
 */
export async function requestShortTitle(args: {
  instructions: string;
  prompt: string;
}): Promise<string | undefined> {
  const provider = getChatProvider();
  const client = getChatProviderRuntimeFor(provider).getClient();
  const modelId = getModelId(provider, 'mini');
  const result = await generateText({
    model: client.chat(modelId),
    instructions: args.instructions,
    prompt: args.prompt,
    temperature: 0,
    // 生标题必须让模型先出正文：关思考用 none（deepseek/ark），zhipu 模型始终思考不支持 none（拒绝
    // 400），只能给 low。512 兜底「flash 先写 reasoning 耗尽 token 预算再出正文」的旧况。
    maxOutputTokens: 512,
    providerOptions: {
      openai: {
        reasoningEffort: getTitleReasoningEffort(provider),
      },
    },
  });
  return sanitizeTitle(result.text);
}

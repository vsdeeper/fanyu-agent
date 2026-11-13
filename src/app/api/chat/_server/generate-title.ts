import 'server-only';

import {
  requestShortTitle,
  SHORT_TITLE_MAX_CJK_CHARS,
  SHORT_TITLE_MAX_EN_WORDS,
} from '@/app/api/chat/_server/short-title';
import { getLlmTitleSource } from '@/app/api/chat/_server/title';

/** 送入标题模型的用户文本上限，控制 token；标题本身不按此截断 */
const TITLE_PROMPT_MAX_CHARS = 500;

const TITLE_INSTRUCTIONS = `你是会话列表的标题生成器。根据用户消息概括主题，输出一个短标题。
硬性规则：
- 只输出标题，不要解释、不要引号、不要「标题：」前缀
- 技能名与用户正文是同一条消息，必须整体概括
- 标题必须体现用户正文里的具体对象（品牌、产品、主题），禁止只把技能名改写成标题
- 必须用自己的话概括，禁止抄写或续写用户原文开头
- 技能用中文名（不要 /id）
- 中文不得超过 ${SHORT_TITLE_MAX_CJK_CHARS} 个字，英文不得超过 ${SHORT_TITLE_MAX_EN_WORDS} 个单词`;

/**
 * 模型若只是复述原文开头，不能当标题。
 */
function isCopiedPrefix(title: string, source: string): boolean {
  const compactTitle = title.replace(/\s+/g, '');
  const compactSource = source.replace(/\s+/g, '');
  if (!compactTitle || compactTitle.length < 4) return false;
  return compactSource.startsWith(compactTitle) || source.startsWith(title);
}

const TOPIC_QUOTE_RE = /[「『""]([^」』""]{2,24})[」』""]/g;

/** 正文里有书名号专名，但标题一个都没用上——视为只复述了技能。 */
function missesQuotedTopic(title: string, source: string): boolean {
  const names = [...source.matchAll(TOPIC_QUOTE_RE)].map((match) => match[1]);
  if (names.length === 0) return false;
  return names.every((name) => !title.includes(name));
}

function isWeakTitle(title: string | undefined, source: string): boolean {
  if (!title) return true;
  return isCopiedPrefix(title, source) || missesQuotedTopic(title, source);
}

function buildTitlePrompt(source: string): string {
  const clipped =
    source.length > TITLE_PROMPT_MAX_CHARS ? source.slice(0, TITLE_PROMPT_MAX_CHARS) : source;
  return `请为下面的用户消息生成会话标题（只输出标题）：\n\n${clipped}`;
}

function requestTitle(prompt: string): Promise<string | undefined> {
  return requestShortTitle({ instructions: TITLE_INSTRUCTIONS, prompt });
}

/**
 * 用 mini 模型把首条用户消息摘要成短标题。
 * 若输出像原文开头，再请求一次；仍失败则返回 undefined，保留已落盘的规则标题。
 */
export async function generateChatTitle(userText: string): Promise<string | undefined> {
  const source = getLlmTitleSource(userText);
  if (!source) return undefined;

  try {
    const first = await requestTitle(buildTitlePrompt(source));
    if (first && !isWeakTitle(first, source)) return first;

    const retry = await requestTitle(
      `上一份标题没有概括用户正文中的具体对象，只复述了技能。请结合正文重新出标题。\n\n${buildTitlePrompt(source)}`,
    );
    if (retry && !isWeakTitle(retry, source)) return retry;

    return undefined;
  } catch (error) {
    console.error('[generate-title] 标题生成失败，回退规则标题', error);
    return undefined;
  }
}

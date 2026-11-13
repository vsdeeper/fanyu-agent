import 'server-only';

import {
  requestShortTitle,
  SHORT_TITLE_MAX_CJK_CHARS,
  SHORT_TITLE_MAX_EN_WORDS,
} from '@/app/api/chat/_server/short-title';
import { listMarkdownHeadings } from './answer-outline';

/** 送入模型的答案开头字数；多数答案能整篇送入 */
const ANSWER_HEAD_MAX_CHARS = 3000;
/** 答案超长时附带的标题大纲上限，让模型看到截断之后讲了什么 */
const OUTLINE_MAX_HEADINGS = 30;
const OUTLINE_MAX_CHARS = 600;
/** 提问只作参考，截短即可 */
const QUESTION_MAX_CHARS = 300;

const TITLE_INSTRUCTIONS = `你是知识库的标题生成器。知识库收录的是助手的回答，标题要概括这份回答讲了什么。
硬性规则：
- 只输出标题，不要解释、不要引号、不要「标题：」前缀
- 以回答内容为准；用户提问只作参考，它可能只是「继续」「展开说说」这类追问
- 输出名词短语，不要写成问句
- 用自己的话概括，不要照抄回答开头的客套话（如「好的，以下是……」）
- 中文不得超过 ${SHORT_TITLE_MAX_CJK_CHARS} 个字，英文不得超过 ${SHORT_TITLE_MAX_EN_WORDS} 个单词`;

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 答案超过开头上限时，列出全文标题大纲；否则返回空串。 */
function buildOutline(content: string): string {
  if (content.length <= ANSWER_HEAD_MAX_CHARS) return '';
  const lines: string[] = [];
  let length = 0;
  for (const heading of listMarkdownHeadings(content).slice(0, OUTLINE_MAX_HEADINGS)) {
    const line = `- ${heading}`;
    if (length + line.length > OUTLINE_MAX_CHARS) break;
    lines.push(line);
    length += line.length + 1;
  }
  return lines.join('\n');
}

/** 拼装提示词：提问在前作参考，答案开头为主，超长时附标题大纲。 */
function buildTitlePrompt(question: string, content: string): string {
  const sections: string[] = [];
  const q = question.replace(/\s+/g, ' ').trim();
  if (q) sections.push(`【用户提问（仅供参考）】\n${clip(q, QUESTION_MAX_CHARS)}`);
  sections.push(`【助手回答】\n${clip(content, ANSWER_HEAD_MAX_CHARS)}`);
  const outline = buildOutline(content);
  if (outline) sections.push(`【回答全文的标题大纲】\n${outline}`);
  return `请为下面这份助手回答生成知识库标题（只输出标题）：\n\n${sections.join('\n\n')}`;
}

/**
 * 用 mini 模型概括助手回答，生成知识库标题。须在 runWithChatSettings 内调用。
 * 回答为空、模型失败或输出无效时返回 undefined，由调用方保留规则标题。
 */
export async function generateKnowledgeTitle(
  question: string,
  content: string,
): Promise<string | undefined> {
  const answer = content.trim();
  if (!answer) return undefined;
  try {
    return await requestShortTitle({
      instructions: TITLE_INSTRUCTIONS,
      prompt: buildTitlePrompt(question, answer),
    });
  } catch (error) {
    console.error('[knowledge] 标题生成失败，回退规则标题', error);
    return undefined;
  }
}

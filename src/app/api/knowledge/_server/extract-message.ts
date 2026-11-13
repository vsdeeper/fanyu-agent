import 'server-only';

import { readFileSync } from 'fs';
import type { UIMessage } from 'ai';
import {
  extractReferenceLinks,
  stripReferenceSection,
} from '@/app/api/chat/_shared/reference-section';
import { normalizeImageAssets } from '@/app/api/chat/_server/tools/catalog/legacy-output';
import { chatExists, loadChat } from '@/app/api/chats/_server/store';
import { getDesignDoc, getDesignDocFilePath } from '@/app/api/docs/_server/assets';
import { getAsset, readAssetBytes } from '@/app/api/images/_server/assets';
import { KNOWLEDGE_DEFAULT_TITLE_CHARS, KNOWLEDGE_TITLE_MAX_CHARS } from '../_shared/constants';
import type { KnowledgeSource } from '../_shared/types';
import { listMarkdownHeadings } from './answer-outline';
import type { EngineEntryInput, EngineUploadAsset } from './client';

export class KnowledgeSourceNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KnowledgeSourceNotFoundError';
  }
}

export class KnowledgeEmptyMessageError extends Error {
  constructor() {
    super('message has no content');
    this.name = 'KnowledgeEmptyMessageError';
  }
}

type Part = UIMessage['parts'][number] & Record<string, unknown>;

/** 从一条消息里收集到的内容，附件只有 id，还没读文件 */
export type CollectedMessage = {
  content: string;
  question: string;
  sources: KnowledgeSource[];
  imageAssetIds: string[];
  docAssetIds: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function partsOf(message: UIMessage): Part[] {
  return (message.parts ?? []) as Part[];
}

function textOf(message: UIMessage): string {
  return partsOf(message)
    .filter((part) => part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('');
}

/** 来源链接：正文「参考来源」段优先，其次 source-url part，最后 web_search 结果。 */
function collectSources(parts: Part[], rawText: string): KnowledgeSource[] {
  const byUrl = new Map<string, KnowledgeSource>();
  const add = (url: unknown, title: unknown) => {
    if (typeof url !== 'string' || !isHttpUrl(url) || byUrl.has(url)) return;
    byUrl.set(url, { url, title: typeof title === 'string' && title ? title : url });
  };

  const referenceLinks = extractReferenceLinks(rawText);
  if (referenceLinks.length) {
    for (const link of referenceLinks) add(link.url, link.title);
  } else if (parts.some((part) => part.type === 'source-url')) {
    for (const part of parts) {
      if (part.type === 'source-url') add(part.url, part.title);
    }
  } else {
    for (const part of parts) {
      if (part.type !== 'tool-web_search' || part.state !== 'output-available') continue;
      if (!isRecord(part.output) || !Array.isArray(part.output.results)) continue;
      for (const row of part.output.results) {
        if (isRecord(row)) add(row.link, row.title);
      }
    }
  }
  return Array.from(byUrl.values());
}

function successOutput(part: Part): Record<string, unknown> | null {
  if (part.state !== 'output-available' || !isRecord(part.output)) return null;
  return part.output.ok === true ? part.output : null;
}

/**
 * 在会话消息里找到这条助手消息，收集正文、提问、来源和附件 id。
 * 找不到或不是助手消息时抛 KnowledgeSourceNotFoundError。
 */
export function collectMessageContent(messages: UIMessage[], messageId: string): CollectedMessage {
  const index = messages.findIndex((message) => message.id === messageId);
  const message = index >= 0 ? messages[index] : undefined;
  if (!message || message.role !== 'assistant') {
    throw new KnowledgeSourceNotFoundError('消息不存在');
  }

  const parts = partsOf(message);
  const rawText = textOf(message);
  const imageAssetIds: string[] = [];
  const docAssetIds: string[] = [];
  for (const part of parts) {
    const output = successOutput(part);
    if (!output) continue;
    if (part.type === 'tool-generate_image') {
      for (const asset of normalizeImageAssets(output)) imageAssetIds.push(asset.assetId);
    } else if (part.type === 'tool-save_design_md' && typeof output.assetId === 'string') {
      docAssetIds.push(output.assetId);
    }
  }

  let question = '';
  for (let i = index - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      question = textOf(messages[i]).trim();
      break;
    }
  }

  return {
    content: stripReferenceSection(rawText).trim(),
    question,
    sources: collectSources(parts, rawText),
    imageAssetIds: [...new Set(imageAssetIds)],
    docAssetIds: [...new Set(docAssetIds)],
  };
}

function truncate(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, max).join('')}…`;
}

/** 「好的，以下是……：」「当然！」这类开场白，不能当标题 */
const PLEASANTRY_RE =
  /^(?:(?:好的|好呀|当然|没问题|可以|收到|以下是|下面是?|这是)[^\n]*[:：]|(?:好的|好呀|当然|没问题|可以|收到)[！!。，,~～]*)$/;

/** 正文第一行实质内容：跳过代码块与开场白，去掉 Markdown 前缀符号。 */
function firstContentLine(content: string): string | undefined {
  let inFence = false;
  for (const raw of content.split('\n')) {
    if (/^\s*(```|~~~)/.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const line = raw.replace(/^[\s#>*\-`]+/, '').trim();
    if (line && !PLEASANTRY_RE.test(line)) return line;
  }
  return undefined;
}

/**
 * 规则标题，模型不可用或失败时使用。收录的是答案，所以以答案为主：
 * 答案第一个标题 → 答案第一行实质内容 → 提问 → 第一个附件名 → 「未命名」。
 */
export function deriveKnowledgeTitle(
  question: string,
  content: string,
  fallbackFileName?: string,
): string {
  const heading = listMarkdownHeadings(content)[0];
  if (heading) return truncate(heading, KNOWLEDGE_DEFAULT_TITLE_CHARS);

  const firstLine = firstContentLine(content);
  if (firstLine) return truncate(firstLine, KNOWLEDGE_DEFAULT_TITLE_CHARS);

  const fromQuestion = question.replace(/\s+/g, ' ').trim();
  if (fromQuestion) return truncate(fromQuestion, KNOWLEDGE_DEFAULT_TITLE_CHARS);

  return truncate(fallbackFileName || '未命名', KNOWLEDGE_TITLE_MAX_CHARS);
}

function readImageAssets(ids: string[]): EngineUploadAsset[] {
  const assets: EngineUploadAsset[] = [];
  for (const id of ids) {
    const record = getAsset(id);
    if (!record) continue;
    try {
      assets.push({
        kind: 'image',
        fileName: record.fileName,
        mediaType: record.mimeType,
        description: record.prompt,
        bytes: readAssetBytes(record),
      });
    } catch (err) {
      console.warn('[knowledge] skip missing image file', id, err);
    }
  }
  return assets;
}

function readDocAssets(chatId: string, ids: string[]): EngineUploadAsset[] {
  const assets: EngineUploadAsset[] = [];
  for (const id of ids) {
    const record = getDesignDoc(chatId, id);
    if (!record) continue;
    try {
      assets.push({
        kind: 'document',
        fileName: record.fileName,
        mediaType: 'text/markdown',
        description: '',
        bytes: new Uint8Array(readFileSync(getDesignDocFilePath(record))),
      });
    } catch (err) {
      console.warn('[knowledge] skip missing doc file', id, err);
    }
  }
  return assets;
}

/**
 * 读出会话里这条助手消息的正文和附件文件，组装成引擎入参。
 * 会话或消息不存在抛 KnowledgeSourceNotFoundError；正文和附件都没有抛 KnowledgeEmptyMessageError。
 */
export async function extractMessageForKnowledge(
  chatId: string,
  messageId: string,
): Promise<EngineEntryInput> {
  if (!(await chatExists(chatId))) {
    throw new KnowledgeSourceNotFoundError('会话不存在');
  }
  const chat = await loadChat(chatId);
  const collected = collectMessageContent(chat.messages, messageId);
  const assets = [
    ...readImageAssets(collected.imageAssetIds),
    ...readDocAssets(chatId, collected.docAssetIds),
  ];
  if (!collected.content && assets.length === 0) {
    throw new KnowledgeEmptyMessageError();
  }

  return {
    title: deriveKnowledgeTitle(collected.question, collected.content, assets[0]?.fileName),
    content: collected.content,
    question: collected.question,
    sources: collected.sources,
    chatId,
    messageId,
    assets,
  };
}

import type { SourceListItem } from '@/app/chat/_components/AuxiliaryPanel/types';
import {
  GENERIC_TOOL_INTERRUPTED_ERROR,
  IMAGE_TOOL_INTERRUPTED_ERROR,
} from '@/app/api/chat/_shared/tool-errors';
import { isHttpUrl } from '@/app/chat/_components/SourceFavicon/utils';

export type MessagePart = { type: string; [key: string]: unknown };

export type AiBubbleContentProps = {
  streaming: boolean;
  /** 用户已停止且回复未完成；未收尾的工具调用按中断展示，避免标题和占位图继续转 */
  stopped?: boolean;
  messageParts: ReadonlyArray<MessagePart> | undefined;
};

/** 气泡内容块：按 parts 顺序交错排布，正文/思考相邻同类合并，工具调用独立成块 */
export type ContentBlock =
  | {
      kind: 'text' | 'reasoning';
      /** React key：块内首个 part 在 parts 中的下标（parts 只追加不重排，同条消息内稳定唯一） */
      key: string;
      text: string;
      /** 块内最后一个 part 是否仍在流式 */
      streaming: boolean;
    }
  | {
      kind: 'tool';
      key: string;
      part: MessagePart;
    };

/** 工具调用 part（AI SDK 静态工具 part 形如 `tool-generate_image`） */
function isToolPart(part: MessagePart): boolean {
  return part.type.startsWith('tool-');
}

/**
 * 按 parts 顺序把连续的同类 text / reasoning part 聚成块，并让工具调用按原位成块，
 * 供气泡逐块渲染「思考-正文-工具-思考-正文」。
 * - text / reasoning 同类相邻合并；两者之外的 part 一律结束当前块，故工具调用即分步边界
 * - 工具调用自身成块（原来被丢弃，导致每步的工具调用在界面上零痕迹）
 * - step-start 透明：它自身无内容，且网关会在首个 step 前塞一条「当前执行模型: xxx」的 reasoning
 *   横幅，按 step-start 切断会让该横幅单独成一个只有一行的思考块
 * - 全空白块丢弃，避免渲染空 Markdown / 空思考条
 * - streaming 取块内最后一个 part 的状态：存在 [reasoning(streaming), reasoning(done)] 这种尾 part 已 done
 *   的组合，用 some() 会让该块一直显示「思考中」
 */
export function getContentBlocks(
  messageParts: ReadonlyArray<MessagePart> | undefined,
): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const parts = messageParts ?? [];
  // 当前块的 blocks 下标；-1 表示已被工具调用等打断，后续同类 part 要另起一块
  let currentIndex = -1;

  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];

    if (part.type !== 'text' && part.type !== 'reasoning') {
      if (part.type === 'step-start') continue;
      currentIndex = -1;
      if (isToolPart(part)) {
        blocks.push({ kind: 'tool', key: `${part.type}:${index}`, part });
      }
      continue;
    }

    const text = typeof part.text === 'string' ? part.text : '';
    const streaming = part.state === 'streaming';
    const current = currentIndex >= 0 ? blocks[currentIndex] : undefined;

    if (current?.kind === part.type) {
      current.text += text;
      current.streaming = streaming;
      continue;
    }

    blocks.push({ kind: part.type, key: `${part.type}:${index}`, text, streaming });
    currentIndex = blocks.length - 1;
  }

  return blocks.filter((block) => block.kind === 'tool' || block.text.trim() !== '');
}

/** 「参考来源」标题在正文中的起始位置（取最后一个匹配） */
type ReferenceSectionStart = { lineIndex: number; col: number };

const MD_LINK_LINE_RE = /^\s*(?:[-*]|\d+\.)?\s*\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)\s*$/;

/**
 * 定位全文最后一个「参考来源」标题的起始位置。
 * 与 stripReferenceSection 共用同一套标题识别规则。
 */
function findReferenceSectionStart(text: string): ReferenceSectionStart | null {
  const lines = text.split('\n');
  let cutIndex = -1;
  let cutCol = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const normalized = line.replace(/[#*>`\s：:]/g, '').trim();
    if (normalized === '参考来源') {
      cutIndex = i;
      cutCol = 0;
      continue;
    }
    const trailing = /[*#>`_\s]*参考来源[*#>`_：:\s]*$/.exec(line);
    if (trailing && trailing.index != null) {
      cutIndex = i;
      cutCol = trailing.index;
    }
  }

  if (cutIndex === -1) return null;
  return { lineIndex: cutIndex, col: cutCol };
}

/**
 * 从「参考来源」标题之后抽取连续 Markdown 链接行（空行可跳过，遇非链接正文即停）。
 */
function extractMarkdownLinksFromReferenceSection(
  text: string,
): Array<{ title: string; url: string }> {
  const start = findReferenceSectionStart(text);
  if (!start) return [];

  const lines = text.split('\n');
  const links: Array<{ title: string; url: string }> = [];

  for (let i = start.lineIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    const match = MD_LINK_LINE_RE.exec(line);
    if (!match) break;

    links.push({ title: match[1] || match[2], url: match[2] });
  }

  return links;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

type WebSearchExtra = {
  title?: string;
  snippet?: string;
  publishDate?: string;
  siteName?: string;
  siteIcon?: string;
};

function readText(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

/**
 * 从 tool-web_search.output.results 按 URL 抽出卡片字段。
 * 短摘要优先 snippet（DeepSeek）；没有则用 content，兼容已落盘的智谱结果。
 */
function collectWebSearchExtras(
  messageParts: ReadonlyArray<MessagePart> | undefined,
): Map<string, WebSearchExtra> {
  const extras = new Map<string, WebSearchExtra>();
  for (const part of messageParts ?? []) {
    if (part.type !== 'tool-web_search' || part.state !== 'output-available') continue;
    if (!isRecord(part.output) || !Array.isArray(part.output.results)) continue;
    for (const row of part.output.results) {
      if (!isRecord(row) || typeof row.link !== 'string' || !row.link) continue;
      extras.set(row.link, {
        title: readText(row.title),
        snippet: readText(row.snippet) ?? readText(row.content),
        publishDate: readText(row.publishDate),
        siteName: readText(row.siteName),
        siteIcon: readText(row.siteIcon),
      });
    }
  }
  return extras;
}

/** 把检索摘要、日期和站点信息合并进已去重的来源列表 */
function enrichSourceItems(
  items: SourceListItem[],
  extras: Map<string, WebSearchExtra>,
): SourceListItem[] {
  if (extras.size === 0) return items;
  return items.map((item) => {
    const extra = extras.get(item.url);
    if (!extra) return item;
    return {
      ...item,
      snippet: extra.snippet,
      publishDate: extra.publishDate,
      siteName: extra.siteName,
      siteIcon: extra.siteIcon,
    };
  });
}

/** 是否存在可展示的 source-url part */
function hasSourceUrlPart(messageParts: ReadonlyArray<MessagePart>): boolean {
  return messageParts.some(
    (part) => part.type === 'source-url' && typeof part.url === 'string' && part.url,
  );
}

/** 从 tool-web_search.output.results 收集列表项（桥接缺失时的兼容路径） */
function addWebSearchResultLinks(
  messageParts: ReadonlyArray<MessagePart>,
  add: (url: string, title?: string, key?: string) => void,
): void {
  for (const part of messageParts) {
    if (part.type !== 'tool-web_search' || part.state !== 'output-available') continue;
    if (!isRecord(part.output) || !Array.isArray(part.output.results)) continue;
    for (const row of part.output.results) {
      if (!isRecord(row) || typeof row.link !== 'string' || !row.link) continue;
      add(row.link, typeof row.title === 'string' ? row.title : undefined);
    }
  }
}

/**
 * 从消息 parts / 正文「参考来源」区块收集可展示来源；tool 结果按 URL 补摘要、日期与站点信息。
 * 有 source-url 时不把 results 并进列表，避免拆掉桥接的域名去重。
 */
export function getSourceItems(
  messageParts: ReadonlyArray<MessagePart> | undefined,
  text: string,
): SourceListItem[] {
  if (!messageParts?.length && !text) return [];

  const byUrl = new Map<string, SourceListItem>();

  const add = (url: string, title?: string, key?: string) => {
    if (!url || !isHttpUrl(url) || byUrl.has(url)) return;
    byUrl.set(url, {
      key: key ?? url,
      title: title || url,
      url,
    });
  };

  const hasReferenceSection = findReferenceSectionStart(text) != null;
  const parts = messageParts ?? [];

  if (hasReferenceSection) {
    for (const link of extractMarkdownLinksFromReferenceSection(text)) {
      add(link.url, link.title);
    }
  } else if (hasSourceUrlPart(parts)) {
    for (const part of parts) {
      if (part.type === 'source-url' && typeof part.url === 'string') {
        add(
          part.url,
          typeof part.title === 'string' ? part.title : undefined,
          String(part.sourceId ?? part.url),
        );
      }
    }
  } else {
    addWebSearchResultLinks(parts, add);
  }

  return enrichSourceItems(Array.from(byUrl.values()), collectWebSearchExtras(messageParts));
}

/** memo 比较用：仅序列化 parts 中的引用相关字段，不扫描正文 Markdown */
export function sourcePartsKey(messageParts: ReadonlyArray<MessagePart> | undefined): string {
  if (!messageParts?.length) return '';

  const keys: string[] = [];
  for (const part of messageParts) {
    if (part.type === 'source-url' && typeof part.url === 'string') {
      keys.push(`u:${String(part.sourceId ?? part.url)}:${part.url}`);
    }
    if (part.type === 'tool-web_search') {
      keys.push(`w:${String(part.state ?? '')}:${JSON.stringify(part.output ?? null)}`);
    }
  }
  return keys.join('|');
}

/** memo 比较用：tool-generate_image 状态与输出 */
export function imagePartsKey(messageParts: ReadonlyArray<MessagePart> | undefined): string {
  if (!messageParts?.length) return '';

  const keys: string[] = [];
  for (const part of messageParts) {
    if (part.type === 'tool-generate_image') {
      keys.push(`g:${String(part.state ?? '')}:${JSON.stringify(part.output ?? null)}`);
    }
  }
  return keys.join('|');
}

/** memo 比较用：tool-save_design_md 状态与输出 */
export function designMdPartsKey(messageParts: ReadonlyArray<MessagePart> | undefined): string {
  if (!messageParts?.length) return '';

  const keys: string[] = [];
  for (const part of messageParts) {
    if (part.type === 'tool-save_design_md') {
      keys.push(`d:${String(part.state ?? '')}:${JSON.stringify(part.output ?? null)}`);
    }
  }
  return keys.join('|');
}

/**
 * memo 比较用：按序序列化 text / reasoning part（类型 + 状态 + 文本长度）。
 * 聚合串相同但切分不同（块结构变化）也要能被感知；且「某步只有思考、正文尚未到达」时
 * 聚合 text 不变，state 由 streaming 转 done 只能靠这里触发重渲染，否则自动收起静默失效。
 */
export function contentPartsKey(messageParts: ReadonlyArray<MessagePart> | undefined): string {
  if (!messageParts?.length) return '';

  const keys: string[] = [];
  for (const part of messageParts) {
    if (part.type !== 'text' && part.type !== 'reasoning') continue;
    const length = typeof part.text === 'string' ? part.text.length : 0;
    keys.push(`${part.type}:${String(part.state ?? '')}:${length}`);
  }
  return keys.join('|');
}

/**
 * memo 比较用：按序序列化工具调用的类型 / 状态 / 入参。
 * 工具块要展示 model 流式产出的入参（如生图 prompt 逐字到达），
 * 现有 imagePartsKey / designMdPartsKey 只覆盖两者的 output，其余工具连 state 都不比较。
 */
export function toolPartsKey(messageParts: ReadonlyArray<MessagePart> | undefined): string {
  if (!messageParts?.length) return '';

  const keys: string[] = [];
  for (const part of messageParts) {
    if (!part.type.startsWith('tool-')) continue;
    keys.push(`${part.type}:${String(part.state ?? '')}:${JSON.stringify(part.input ?? null)}`);
  }
  return keys.join('|');
}

/**
 * 停止后把仍停在传参/执行中的工具调用收成失败结果。
 * 服务端落盘会做同样的收尾，但 abort 不会把结果推回当前流，客户端 part 会一直 pending。
 */
export function settleStoppedToolParts(
  messageParts: ReadonlyArray<MessagePart> | undefined,
): ReadonlyArray<MessagePart> | undefined {
  if (!messageParts?.length) return messageParts;

  let changed = false;
  const next = messageParts.map((part) => {
    if (!part.type.startsWith('tool-')) return part;
    if (part.state !== 'input-streaming' && part.state !== 'input-available') return part;

    changed = true;
    return {
      ...part,
      state: 'output-available',
      output:
        part.type === 'tool-generate_image'
          ? { ok: false, error: IMAGE_TOOL_INTERRUPTED_ERROR }
          : { ok: false, error: GENERIC_TOOL_INTERRUPTED_ERROR },
    };
  });

  return changed ? next : messageParts;
}

export function getGenerateImageParts(
  messageParts: ReadonlyArray<MessagePart> | undefined,
): MessagePart[] {
  return (messageParts ?? []).filter((part) => part.type === 'tool-generate_image');
}

export function getDesignMdParts(
  messageParts: ReadonlyArray<MessagePart> | undefined,
): MessagePart[] {
  return (messageParts ?? []).filter((part) => part.type === 'tool-save_design_md');
}

/**
 * 裁切正文末尾的「参考来源」区块。
 * 模型受 prompt 引导在回答末尾附加 Markdown 链接形式的引用列表，
 * 该区块由来源条统一展示，正文中不应重复渲染。
 *
 * 不用正则精确匹配标题格式（实测模型输出 `**参考来源：**`，冒号在加粗标记内）。
 * 整行归一化后恰好是「参考来源」，或标题粘在行尾（如「尽量减少**参考来源：**」），都从该处切开。
 * 只裁最后一个标题及之后内容，防止正文中间误现该词时误删主文。
 */
export function stripReferenceSection(text: string): string {
  const start = findReferenceSectionStart(text);
  if (!start) return text;

  const lines = text.split('\n');
  const kept = lines.slice(0, start.lineIndex);
  const prefix = lines[start.lineIndex]
    .slice(0, start.col)
    .replace(/[\s\-*>#]+$/u, '')
    .trimEnd();
  if (prefix) kept.push(prefix);
  return kept.join('\n').trimEnd();
}

export function aiBubbleContentPropsAreEqual(
  prev: AiBubbleContentProps,
  next: AiBubbleContentProps,
): boolean {
  return (
    prev.streaming === next.streaming &&
    prev.stopped === next.stopped &&
    contentPartsKey(prev.messageParts) === contentPartsKey(next.messageParts) &&
    toolPartsKey(prev.messageParts) === toolPartsKey(next.messageParts) &&
    imagePartsKey(prev.messageParts) === imagePartsKey(next.messageParts) &&
    designMdPartsKey(prev.messageParts) === designMdPartsKey(next.messageParts)
  );
}

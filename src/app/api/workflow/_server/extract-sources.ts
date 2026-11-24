import 'server-only';

import type { WorkflowSource } from '../_shared/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readText(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

/**
 * 本地 web_search 工具结果 → 参考来源。
 * output 形如 { ok:true, results: Array<{ title, link, snippet, publishDate }> }；
 * 仅在缺链接时丢弃；标题缺失用链接兜底（避免空标题导致整条来源丢失），
 * 摘要、日期缺失时不带对应字段。
 */
export function extractSourcesFromToolOutput(output: unknown): WorkflowSource[] {
  if (!isRecord(output) || output.ok !== true || !Array.isArray(output.results)) return [];
  const sources: WorkflowSource[] = [];
  for (const item of output.results) {
    if (!isRecord(item)) continue;
    const url = readText(item.link);
    if (!url) continue;
    const source: WorkflowSource = { title: readText(item.title) ?? url, url };
    const blurb = readText(item.snippet);
    const publishedAt = readText(item.publishDate);
    if (blurb) source.blurb = blurb;
    if (publishedAt) source.publishedAt = publishedAt;
    sources.push(source);
  }
  return sources;
}

/**
 * ark 原生 source part → 参考来源。
 * 仅处理 sourceType='url'；无链接返回 null，缺标题时退回用 url 作标题。
 */
export function sourceFromUrlPart(part: unknown): WorkflowSource | null {
  if (!isRecord(part) || part.type !== 'source' || part.sourceType !== 'url') return null;
  const url = readText(part.url);
  if (!url) return null;
  return { title: readText(part.title) ?? url, url };
}

/**
 * 参考来源收集器：跨多次 tool 调用 / source part 累积，按 url 去重，
 * 保留条目首次出现的顺序（即检索排名顺序）。
 */
export class WorkflowSourceCollector {
  private readonly seenUrls = new Set<string>();
  private readonly collected: WorkflowSource[] = [];

  add(source: WorkflowSource | null): void {
    if (!source || this.seenUrls.has(source.url)) return;
    this.seenUrls.add(source.url);
    this.collected.push(source);
  }

  addMany(sources: WorkflowSource[]): void {
    for (const source of sources) this.add(source);
  }

  get values(): WorkflowSource[] {
    return this.collected;
  }
}

/**
 * 数字脚注 [n](url)。锚文本必须是纯数字，捕获组 1 为序号、组 2 为 url。
 * 前面的 ! 是图片，不认作脚注。
 * URL 允许一层成对括号，否则维基式地址会在第一个 ) 被截断，对不上检索结果。
 * 若放宽成任意锚文本，会从选项 JSON 的数组 `[` 匹配进 detail 里的链接，把选项块拆坏。
 */
function footnotePattern(): RegExp {
  return /(?<!!)\[(\d+)\]\(\s*(https?:\/\/(?:[^()\s]+|\([^()\s]*\))+)\s*\)/g;
}

/** 已闭合围栏，或未闭合时从 ``` 直到文末。选项 JSON 在围栏里，不能当脚注重写。 */
function fencePattern(): RegExp {
  return /```[\s\S]*?```|```[\s\S]*$/g;
}

/**
 * 围栏整段原样保留，只把围栏外的正文交给 transform。
 * 可见正文的脚注因此从 1 连续编号，围栏内的引用不占序号。
 */
function mapOutsideFences(text: string, transform: (chunk: string) => string): string {
  let cursor = 0;
  let output = '';
  for (const fence of text.matchAll(fencePattern())) {
    const start = fence.index ?? 0;
    output += transform(text.slice(cursor, start));
    output += fence[0];
    cursor = start + fence[0].length;
  }
  output += transform(text.slice(cursor));
  return output;
}

/**
 * 提取正文 Markdown 数字脚注里的链接（形如 [n](url)），按出现顺序去重。
 * 只看围栏外的 http/https 链接，用于让参考来源对齐可见正文的实际引用。
 */
export function extractCitedUrls(text: string): string[] {
  const cited: string[] = [];
  const seen = new Set<string>();
  mapOutsideFences(text, (chunk) => {
    for (const match of chunk.matchAll(footnotePattern())) {
      const url = match[2];
      if (!url || seen.has(url)) continue;
      seen.add(url);
      cited.push(url);
    }
    return chunk;
  });
  return cited;
}

/**
 * 按链接首次出现顺序给围栏外的数字脚注重新连续编号。
 * 同一 url 的所有引用共用其首次出现的序号，与参考来源一一对应。
 * 描述性链接、图片和围栏内原文保持不动。无脚注时原样返回。
 */
export function renumberCitations(text: string): string {
  const numberByUrl = new Map<string, number>();
  for (const url of extractCitedUrls(text)) {
    numberByUrl.set(url, numberByUrl.size + 1);
  }
  if (numberByUrl.size === 0) return text;
  return mapOutsideFences(text, (chunk) =>
    chunk.replace(footnotePattern(), (full, _index: string, rawUrl: string) => {
      const url = rawUrl.trim();
      const number = numberByUrl.get(url);
      if (!number) return full;
      return `[${number}](${url})`;
    }),
  );
}

/**
 * 归一化时需要剔除的跟踪参数（小写匹配）。
 * from / for / ch 是内容参数，删掉会把不同页面合成同一条来源。
 */
const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_name',
  'spm',
  'spm_id',
  'isappinstalled',
  'wfr',
  'share_source',
  'share_id',
  '_trans',
]);

/**
 * 把链接归一化为匹配键（不用于展示）：协议统一为 https、host 小写并去 www. 前缀、
 * 去掉 fragment 与末尾斜杠、剔除跟踪参数并将查询参数排序。
 * 解析失败时退回小写的原始字符串，保证不会抛错。
 */
export function normalizeSourceUrl(input: string): string {
  const raw = input.trim();
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return raw.toLowerCase();
  }
  let host = parsed.host.toLowerCase();
  if (host.startsWith('www.')) host = host.slice(4);
  let pathname = parsed.pathname;
  if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.slice(0, -1);
  const params = [...parsed.searchParams.entries()]
    .filter(([key]) => !TRACKING_PARAMS.has(key.toLowerCase()))
    .sort(([keyA], [keyB]) => keyA.localeCompare(keyB));
  const search = params.length
    ? `?${params.map(([key, value]) => `${key}=${value}`).join('&')}`
    : '';
  return `https://${host}${pathname}${search}`;
}

/**
 * 按正文引用顺序对齐参考来源：每个被引用的 url 都产出一条，数量与正文引用严格一致。
 * 归一化后能在收集结果中找到的，用其标题/摘要/日期丰富（url 以正文脚注为准）；
 * 找不到的用 url 自身兜底，不会因空标题或链接细微差异而少条目。
 */
export function alignSourcesWithCitations(
  sources: WorkflowSource[],
  citedUrls: string[],
): WorkflowSource[] {
  const byNormalized = new Map<string, WorkflowSource>();
  for (const source of sources) {
    const key = normalizeSourceUrl(source.url);
    if (!byNormalized.has(key)) byNormalized.set(key, source);
  }
  return citedUrls.map((url) => {
    const match = byNormalized.get(normalizeSourceUrl(url));
    if (match) return { ...match, url };
    return { title: url, url };
  });
}

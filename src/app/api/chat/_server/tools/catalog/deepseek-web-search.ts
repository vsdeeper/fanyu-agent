import { tool } from 'ai';
import { z } from 'zod';

import { resolveCredentialFromSettings } from '@/app/api/chat/_server/request-settings';
import type { AgentToolDefinition } from '../types';

/**
 * web_search 工具：调 DeepSeek Search API 联网检索，结果回喂主模型作答。
 * 仅「主模型无原生联网搜索」的 Provider 链路注册（ark 走 SDK 原生 server tool）。
 */

/** DeepSeek Search 的 query 上限（Unicode 字符） */
const QUERY_MAX_LENGTH = 128;

/** 回喂模型时说明分数刻度，避免模型把数字当成无单位的排名 */
const SCORE_LEGEND =
  'rerank_score 为 0～3，大于等于 1.5 是优质结果；authority 为 0～4，-1 表示未知，大于等于 3 是极权威。';

/** 单条搜索结果：content 喂模型，snippet / 站点字段给来源卡片 */
export type DeepseekWebSearchResult = {
  title: string;
  link: string;
  content: string;
  snippet?: string;
  siteName?: string;
  siteIcon?: string;
  publishDate?: string;
  rerankScore?: number;
  authority?: number;
};

export type DeepseekWebSearchToolResult =
  { ok: true; results: DeepseekWebSearchResult[] } | { ok: false; error: string };

type DeepseekSearchHit = {
  rerank_score?: unknown;
  title?: unknown;
  url?: unknown;
  snippet?: unknown;
  summary?: unknown;
  site_name?: unknown;
  site_icon?: unknown;
  date?: unknown;
  authority?: unknown;
};

/** 拼 Search 端点。对话 Base URL 可能已带 /v1，避免再拼出 /v1/v1 */
export function buildDeepseekSearchUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/v1')) return `${trimmed}/tools/search`;
  return `${trimmed}/v1/tools/search`;
}

/** 截到接口允许的最长 query；按 Unicode 码位计，避免把代理对截断 */
export function clampDeepseekSearchQuery(query: string): string {
  const chars = Array.from(query);
  if (chars.length <= QUERY_MAX_LENGTH) return query;
  return chars.slice(0, QUERY_MAX_LENGTH).join('');
}

function readText(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function readNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** 把 Search 响应收成工具结果；无标题或链接的条目丢弃 */
export function mapDeepseekSearchResults(payload: unknown): DeepseekWebSearchResult[] {
  const hits = isSearchPayload(payload) ? payload.results : undefined;
  const results: DeepseekWebSearchResult[] = [];
  for (const item of hits ?? []) {
    const title = readText(item?.title);
    const link = readText(item?.url);
    if (!title || !link) continue;
    const result: DeepseekWebSearchResult = {
      title,
      link,
      content: readText(item.summary) ?? '',
    };
    const snippet = readText(item.snippet);
    const siteName = readText(item.site_name);
    const siteIcon = readText(item.site_icon);
    const publishDate = readText(item.date);
    const rerankScore = readNumber(item.rerank_score);
    const authority = readNumber(item.authority);
    if (snippet) result.snippet = snippet;
    if (siteName) result.siteName = siteName;
    if (siteIcon) result.siteIcon = siteIcon;
    if (publishDate) result.publishDate = publishDate;
    if (rerankScore !== undefined) result.rerankScore = rerankScore;
    if (authority !== undefined) result.authority = authority;
    results.push(result);
  }
  return results;
}

function isSearchPayload(value: unknown): value is { results?: DeepseekSearchHit[] } {
  return typeof value === 'object' && value !== null;
}

/** 把检索结果压成回喂主模型的文本，附上优质 / 权威刻度 */
export function formatDeepseekSearchForModel(results: DeepseekWebSearchResult[]): string {
  const lines = results.map((item, index) => {
    const date = item.publishDate ? `（${item.publishDate}）` : '';
    const relevance = item.rerankScore === undefined ? '未知' : String(item.rerankScore);
    const authority = item.authority === undefined ? '未知' : String(item.authority);
    return `[${index + 1}] ${item.title}${date}\n链接：${item.link}\n相关度：${relevance}；权威性：${authority}\n摘要：${item.content}`;
  });
  return `搜索到 ${results.length} 条结果。${SCORE_LEGEND}\n\n${lines.join('\n\n')}`;
}

/** 联网搜索工具使用规则（始终拼入 baseInstructions） */
function getWebSearchHint(): string {
  return `联网搜索工具使用规则：
- 涉及时效性信息（近期新闻、天气、赛事、价格、版本发布等）或不确定的事实而训练数据可能过时时，先调用 web_search 再回答；纯常识、代码、数学推导勿调用
- query 用 1-2 个简短中文关键词短语，避免整句疑问；需要多个主题时分开多次调用
- 回答时在对应结论后以 Markdown 数字脚注标注来源，格式为 [1](链接)，并在文中自然引用检索到的信息；未检索到的内容不要编造来源
- 工具返回失败时如实告知未能联网获取，不要凭旧知识冒充最新信息`;
}

/** 调 DeepSeek Search API；失败上抛由工具 execute 层统一兜底文案 */
async function searchDeepseekWeb(
  query: string,
  abortSignal?: AbortSignal,
): Promise<DeepseekWebSearchResult[]> {
  const creds = resolveCredentialFromSettings('deepseek');
  const response = await fetch(buildDeepseekSearchUrl(creds.baseUrl), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: clampDeepseekSearchQuery(query),
      need_content: false,
    }),
    signal: abortSignal,
  });

  if (!response.ok) {
    throw new Error(`[deepseek] Search API HTTP ${response.status}`);
  }

  return mapDeepseekSearchResults(await response.json());
}

/** 创建 web_search：出站调 DeepSeek Search，长摘要与分数回喂主模型 */
function createDeepseekWebSearchTool() {
  return tool({
    description: '联网搜索实时网页信息（新闻/天气/价格等时效性内容），返回标题、链接与摘要列表。',
    inputSchema: z.object({
      query: z.string().min(1).describe('搜索关键词短语（简短、具体）'),
    }),
    execute: async ({ query }, { abortSignal }): Promise<DeepseekWebSearchToolResult> => {
      try {
        const results = await searchDeepseekWeb(query, abortSignal);
        if (results.length === 0) {
          return { ok: false, error: '没有搜索到相关结果' };
        }
        return { ok: true, results };
      } catch (err) {
        console.error('[web_search]', err);
        return { ok: false, error: '联网搜索服务暂不可用，请稍后重试' };
      }
    },
    toModelOutput: ({ output }) => {
      if (!output.ok) {
        return { type: 'text', value: `联网搜索失败：${output.error}` };
      }
      return { type: 'text', value: formatDeepseekSearchForModel(output.results) };
    },
  });
}

export const deepseekWebSearch: AgentToolDefinition = {
  id: 'web_search',
  // 主模型自带原生联网的 Provider（ark）已由 SDK server tool 提供同等能力，本地工具与之互斥
  requiresNoNativeWebSearch: true,
  create: () => createDeepseekWebSearchTool(),
  getHint: getWebSearchHint,
};

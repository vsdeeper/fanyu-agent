import { tool } from 'ai';
import { z } from 'zod';

import { resolveCredentialFromSettings } from '@/app/api/chat/_server/request-settings';
import type { AgentToolDefinition } from '../types';

/**
 * 智谱 web_search：调智谱独立 Web Search API（POST {baseURL}/web_search）。
 *
 * 为何不用内置 web_search 工具（tools 数组注入形态）：实测 glm-5.3-flash 在
 * tools 里存在任何 function 工具时内置搜索完全不触发（放首位、改顶层参数均无效），
 * 而主对话必须常驻注册 generate_image 等本地工具，故联网检索改为
 * 本地 function tool 显式调用本 API（search_std 引擎 0.01 元/次）。
 *
 * 当前主对话与长文调研不再注册本工具，保留实现供切回。
 */

/** 单条搜索结果（对齐响应 search_result[] 字段，仅保留喂给主模型所需部分） */
type ZhipuWebSearchResult = {
  title: string;
  link: string;
  content: string;
  media?: string;
  publishDate?: string;
};

type ZhipuWebSearchToolResult =
  { ok: true; results: ZhipuWebSearchResult[] } | { ok: false; error: string };

type ZhipuWebSearchResponse = {
  search_result?: Array<{
    title?: string;
    link?: string;
    content?: string;
    media?: string;
    publish_date?: string;
  }>;
};

/** 默认基础版自研引擎，0.01 元/次性价比最高；结果不足时再考虑 search_pro */
const SEARCH_ENGINE = 'search_std';
/** 返回条数：给主模型留足挑选余地又不撑爆工具结果 */
const RESULT_COUNT = 5;

function resolveZhipuWebCreds(): { apiKey: string; baseURL: string } {
  const creds = resolveCredentialFromSettings('zhipu');
  return { apiKey: creds.apiKey, baseURL: creds.baseUrl.replace(/\/$/, '') };
}

/** 调智谱 Web Search API 检索；失败上抛由工具 execute 层统一兜底文案 */
async function searchZhipuWeb(
  query: string,
  abortSignal?: AbortSignal,
): Promise<ZhipuWebSearchResult[]> {
  const { apiKey, baseURL } = resolveZhipuWebCreds();
  const response = await fetch(`${baseURL}/web_search`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      search_engine: SEARCH_ENGINE,
      search_query: query,
      count: RESULT_COUNT,
    }),
    signal: abortSignal,
  });

  if (!response.ok) {
    throw new Error(`[zhipu] Web Search API HTTP ${response.status}`);
  }

  const payload = (await response.json()) as ZhipuWebSearchResponse;
  const results: ZhipuWebSearchResult[] = [];
  for (const item of payload.search_result ?? []) {
    // 无标题或链接的条目对「脚注 + 来源链接」展示无意义，直接丢弃
    if (!item?.title || !item?.link) continue;
    results.push({
      title: item.title,
      link: item.link,
      content: typeof item.content === 'string' ? item.content : '',
      media: typeof item.media === 'string' ? item.media : undefined,
      publishDate: typeof item.publish_date === 'string' ? item.publish_date : undefined,
    });
  }
  return results;
}

/** 联网搜索工具使用规则（始终拼入 baseInstructions） */
function getWebSearchHint(): string {
  return `联网搜索工具使用规则：
- 涉及时效性信息（近期新闻、天气、赛事、价格、版本发布等）或不确定的事实而训练数据可能过时时，先调用 web_search 再回答；纯常识、代码、数学推导勿调用
- query 用 1-2 个简短中文关键词短语，避免整句疑问；需要多个主题时分开多次调用
- 回答时在对应结论后以 Markdown 数字脚注标注来源，格式为 [1](链接)，并在文中自然引用检索到的信息；未检索到的内容不要编造来源
- 工具返回失败时如实告知未能联网获取，不要凭旧知识冒充最新信息`;
}

/** 创建 web_search：出站调智谱 Web Search API 并压缩条目回喂 */
function createWebSearchTool() {
  return tool({
    description: '联网搜索实时网页信息（新闻/天气/价格等时效性内容），返回标题、链接与摘要列表。',
    inputSchema: z.object({
      query: z.string().min(1).describe('搜索关键词短语（简短、具体）'),
    }),
    execute: async ({ query }, { abortSignal }): Promise<ZhipuWebSearchToolResult> => {
      try {
        const results = await searchZhipuWeb(query, abortSignal);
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
      const lines = output.results.map(
        (item: ZhipuWebSearchResult, index: number) =>
          `[${index + 1}] ${item.title}${item.publishDate ? `（${item.publishDate}）` : ''}\n链接：${item.link}\n摘要：${item.content.slice(0, 300)}`,
      );
      return {
        type: 'text',
        value: `搜索到 ${output.results.length} 条结果：\n${lines.join('\n\n')}`,
      };
    },
  });
}

export const zhipuWebSearch: AgentToolDefinition = {
  id: 'web_search',
  // 主模型自带原生联网的 Provider（ark）已由 SDK server tool 提供同等能力，本地工具与之互斥
  requiresNoNativeWebSearch: true,
  create: () => createWebSearchTool(),
  getHint: getWebSearchHint,
};

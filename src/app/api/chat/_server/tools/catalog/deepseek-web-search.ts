import {
  createDeepseekWebSearchTool,
  getDeepseekWebSearchHint,
} from '@/lib/model/server/web-search';

import type { AgentToolDefinition } from '../types';

/**
 * 对话轮次的 web_search 注册项。检索实现在模型内核；这里只适配对话 tool 注册表。
 * ark 走 SDK 原生 server tool，本地工具与之互斥。
 */
export const deepseekWebSearch: AgentToolDefinition = {
  id: 'web_search',
  requiresNoNativeWebSearch: true,
  create: () => createDeepseekWebSearchTool(),
  getHint: getDeepseekWebSearchHint,
};

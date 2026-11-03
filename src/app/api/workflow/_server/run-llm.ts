import 'server-only';

import { stepCountIs, streamText, type ToolSet } from 'ai';
import {
  findCredential,
  type ChatProviderId,
  type ChatSettingsPayload,
  type ProviderCredential,
} from '@/app/api/chat/_shared/chat-settings';
import { getChatProviderRuntimeFor } from '@/app/api/chat/_server/providers/resolve';
import { runWithChatSettings } from '@/app/api/chat/_server/request-settings';
import { deepseekWebSearch } from '@/app/api/chat/_server/tools/catalog/deepseek-web-search';
import { hasApproximatePlace } from '@/app/api/geo/_shared/place';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import { MISSING_CREDENTIAL_MESSAGE, MODEL_FAILED_MESSAGE } from '../_shared/constants';
import { WorkflowAbortedError, WorkflowExecutionError } from '../_shared/execute';

/**
 * ChatSettingsPayload 的生图字段是必填类型，这条链路只调用对话模型，不会读取它们。
 * 放一份合法占位，避免为了工作流去改对话设置的类型。
 */
const UNUSED_IMAGE = {
  provider: 'ark',
  modelId: 'doubao-seedream-4-5-251128',
  size: '2K',
} as const;

/** 单节点联网步数上限：一次搜索后还要能写出回答，又不能无限循环。 */
const WORKFLOW_LLM_MAX_STEPS = 8;

/**
 * 按节点上的供应商和模型调用大模型。
 * 密钥只从本次请求带上的全局 providerConfigs 取，不读对话页选中的模型档位。
 * 定位和联网由节点开关决定；没有城市时不注入位置。
 */
export async function runWorkflowLlm(args: {
  nodeId: string;
  provider: ChatProviderId;
  modelId: string;
  system: string;
  user: string;
  useLocation: boolean;
  webSearch: boolean;
  userLocation?: UserLocation;
  providerConfigs: ProviderCredential[];
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
}): Promise<string> {
  if (!findCredential(args.providerConfigs, args.provider)) {
    throw new WorkflowExecutionError(MISSING_CREDENTIAL_MESSAGE);
  }

  const location =
    args.useLocation && hasApproximatePlace(args.userLocation) ? args.userLocation : undefined;

  const settings: ChatSettingsPayload = {
    providerConfigs: args.providerConfigs,
    chatProvider: args.provider,
    chatModels: {
      modelPro: args.modelId,
      modelLite: args.modelId,
      modelMini: args.modelId,
    },
    reasoningEffort: 'high',
    generateImage: UNUSED_IMAGE,
    editImage: UNUSED_IMAGE,
  };

  try {
    return await runWithChatSettings(settings, async () => {
      const runtime = getChatProviderRuntimeFor(args.provider);
      const capabilities = runtime.getCapabilities();
      const system = args.system.trim();
      const searchHint =
        args.webSearch && !capabilities.usesSdkWebSearchTool ? deepseekWebSearch.getHint() : '';
      // 留空就保持为空；只有联网提示时只发联网提示，不再补「使用中文简体回答。」
      const baseInstructions = [system, searchHint].filter(Boolean).join('\n\n');
      const instructions = runtime.getInstructions({
        userLocation: location,
        baseInstructions,
        convertedMessages: [],
      });
      const tools: ToolSet | undefined = args.webSearch
        ? capabilities.usesSdkWebSearchTool
          ? { web_search: runtime.getClient().tools.webSearch(runtime.getWebSearchArgs(location)) }
          : { web_search: deepseekWebSearch.create({ chatId: 'workflow' }) }
        : undefined;
      // 浏览器的 run 请求只有开始节点输入。拼好的提示词在服务端才能看到，密钥不打印。
      console.info('[workflow] llm call', {
        nodeId: args.nodeId,
        provider: args.provider,
        modelId: args.modelId,
        useLocation: Boolean(location),
        webSearch: args.webSearch,
      });
      console.info(`[workflow] llm instructions\n${instructions}`);
      console.info(`[workflow] llm user\n${args.user}`);

      const result = streamText({
        model: runtime.getMainModel(args.modelId),
        instructions,
        messages: [{ role: 'user', content: args.user }],
        abortSignal: args.signal,
        ...(tools ? { tools, stopWhen: stepCountIs(WORKFLOW_LLM_MAX_STEPS) } : {}),
        providerOptions: {
          openai: {
            ...(capabilities.needsOpenaiStoreFalse ? { store: false } : {}),
            ...runtime.getOpenAIOptions(),
          },
        },
      });

      let accumulated = '';
      for await (const delta of result.textStream) {
        accumulated += delta;
        args.onDelta(delta);
      }
      const finalText = await result.text;
      return finalText || accumulated;
    });
  } catch (err) {
    if (args.signal?.aborted || err instanceof WorkflowAbortedError) {
      throw new WorkflowAbortedError();
    }
    if (err instanceof WorkflowExecutionError) throw err;
    console.error('[workflow] llm failed', err);
    throw new WorkflowExecutionError(MODEL_FAILED_MESSAGE);
  }
}

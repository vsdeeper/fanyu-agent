import 'server-only';

import { stepCountIs, streamText, type ToolSet } from 'ai';
import type { ChatProviderId, ModelRuntimeSettings, ProviderCredential } from '@/lib/model/types';
import { findCredential } from '@/lib/model/settings';
import { getChatProviderRuntimeFor } from '@/lib/model/server/providers/resolve';
import { runWithModelSettings } from '@/lib/model/server/request-settings';
import {
  createDeepseekWebSearchTool,
  getDeepseekWebSearchHint,
} from '@/lib/model/server/web-search';
import { hasApproximatePlace } from '@/app/api/geo/_shared/place';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import {
  MISSING_CREDENTIAL_MESSAGE,
  MODEL_FAILED_MESSAGE,
  WORKFLOW_CHOICES_TRIGGER,
} from '../_shared/constants';
import { parseWorkflowChoices, type WorkflowChoice } from '../_shared/choices';
import { WorkflowAbortedError, WorkflowExecutionError } from '../_shared/execute';
import type { WorkflowSource } from '../_shared/types';
import { extractWorkflowChoices } from './extract-choices';
import {
  alignSourcesWithCitations,
  extractCitedUrls,
  extractSourcesFromToolOutput,
  renumberCitations,
  sourceFromUrlPart,
  WorkflowSourceCollector,
} from './extract-sources';

/** 旧工作流把「输出可选项」整段写进提示词，这句用来压住正文里的 JSON。 */
const PROSE_WITHOUT_CHOICES = '只写给读者看的正文。不要输出 JSON、代码块或选项清单。';

/**
 * 模型运行配置的生图字段是必填类型，这条链路只调用对话模型，不会读取它们。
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
}): Promise<{ text: string; sources: WorkflowSource[]; choices: WorkflowChoice[] }> {
  if (!findCredential(args.providerConfigs, args.provider)) {
    throw new WorkflowExecutionError(MISSING_CREDENTIAL_MESSAGE);
  }

  const location =
    args.useLocation && hasApproximatePlace(args.userLocation) ? args.userLocation : undefined;

  const settings: ModelRuntimeSettings = {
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
    return await runWithModelSettings(settings, async () => {
      const runtime = getChatProviderRuntimeFor(args.provider);
      const capabilities = runtime.getCapabilities();
      const system = args.system.trim();
      const asksForChoices = args.system.includes(WORKFLOW_CHOICES_TRIGGER);
      const searchHint =
        args.webSearch && !capabilities.usesSdkWebSearchTool ? getDeepseekWebSearchHint() : '';
      // 留空就保持为空；只有联网提示时只发联网提示，不再补「使用中文简体回答。」
      const baseInstructions = [system, searchHint, asksForChoices ? PROSE_WITHOUT_CHOICES : '']
        .filter(Boolean)
        .join('\n\n');
      const instructions = runtime.getInstructions({
        userLocation: location,
        baseInstructions,
        convertedMessages: [],
      });
      const tools: ToolSet | undefined = args.webSearch
        ? capabilities.usesSdkWebSearchTool
          ? { web_search: runtime.getClient().tools.webSearch(runtime.getWebSearchArgs(location)) }
          : { web_search: createDeepseekWebSearchTool() }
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

      const providerOptions = {
        openai: {
          ...(capabilities.needsOpenaiStoreFalse ? { store: false as const } : {}),
          ...runtime.getOpenAIOptions(),
        },
      };
      const model = runtime.getMainModel(args.modelId);
      const result = streamText({
        model,
        instructions,
        messages: [{ role: 'user', content: args.user }],
        abortSignal: args.signal,
        ...(tools ? { tools, stopWhen: stepCountIs(WORKFLOW_LLM_MAX_STEPS) } : {}),
        providerOptions,
      });

      const sourceCollector = new WorkflowSourceCollector();
      let accumulated = '';
      // 同一条 full stream 内既取正文增量，又从原生 source part / 本地工具结果收集参考来源
      for await (const part of result.stream) {
        if (part.type === 'text-delta') {
          accumulated += part.text;
          args.onDelta(part.text);
        } else if (part.type === 'source') {
          sourceCollector.add(sourceFromUrlPart(part));
        } else if (part.type === 'tool-result' && part.toolName === 'web_search') {
          sourceCollector.addMany(extractSourcesFromToolOutput(part.output));
        }
      }
      const finalText = await result.text;
      // 统一重编号：正文脚注按链接首次出现连续编号，与参考来源序号一一对应
      const text = renumberCitations(finalText || accumulated);
      // 参考来源严格对齐正文脚注：每个引用都产出一条（含兜底），未引用的剔除；无脚注时退回全量（兼容原生 source）
      const citedUrls = extractCitedUrls(text);
      const sources =
        citedUrls.length > 0
          ? alignSourcesWithCitations(sourceCollector.values, citedUrls)
          : sourceCollector.values;
      let choices: WorkflowChoice[] = [];
      if (asksForChoices) {
        choices = await extractWorkflowChoices({
          model,
          providerOptions,
          article: text,
          signal: args.signal,
        });
        // 提取失败时正文里可能仍有旧提示词写出的选项 JSON，不能让确认卡空着。
        if (choices.length === 0) choices = parseWorkflowChoices(text);
      }
      return { text, sources, choices };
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

import 'server-only';

import {
  generateText,
  NoObjectGeneratedError,
  Output,
  extractJsonMiddleware,
  wrapLanguageModel,
  type LanguageModel,
} from 'ai';
import { z } from 'zod';

import {
  normalizeWorkflowChoices,
  parseWorkflowChoices,
  type WorkflowChoice,
} from '../_shared/choices';
import { WorkflowAbortedError } from '../_shared/execute';

/**
 * summary 也必须必填。
 * DeepSeek 的 json_schema 要求 required 覆盖对象的全部属性；
 * 把 summary 标成 optional 会在出结果前被拒，确认卡就一直是空的。
 */
export const choiceSchema = z.object({
  options: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      summary: z.string(),
      detail: z.string(),
    }),
  ),
});

/**
 * 条目数、摘要长度和 detail 写全这些约束只给这次提取调用。
 * 正文那一次不再附 JSON，避免坏代码块出现在查看弹窗里。
 */
const CHOICE_EXTRACT_INSTRUCTIONS = `从下面这篇正文里抽出供人工确认的选项，用 JSON 对象返回，不要写正文。

对象形如 {"options":[{"id":"1","title":"一句话标题","summary":"120 字以内的摘要","detail":"该项的完整内容"}]}。
给出 3～5 项，id 用短字符串且不重复。title 是一句可点选的标题。summary 只用于确认卡展示：提炼 2～3 条核心要点并保留关键数字，不超过 120 字，禁止照抄原文整句，也不要写“数据翔实”“逻辑清晰”这类空泛评价。detail 写该项的完整内容，结构按正文已有组织，不要套固定栏目；summary 再短也不能压缩 detail。`;

const NOTE_LIMIT = 800;

type ChoiceModel = Parameters<typeof wrapLanguageModel>[0]['model'];

export async function extractWorkflowChoices(args: {
  model: LanguageModel;
  providerOptions: { openai: Record<string, unknown> };
  article: string;
  signal?: AbortSignal;
}): Promise<WorkflowChoice[]> {
  if (!args.article.trim()) return [];
  const first = await requestOnce(args);
  if (first.choices.length > 0) {
    logExtract(first.choices.length);
    return first.choices;
  }
  const second = await requestOnce(args, first.error);
  logExtract(second.choices.length, second.choices.length === 0 ? second.error : undefined);
  return second.choices;
}

function logExtract(count: number, error?: string): void {
  console.info('[workflow] choice extract', count === 0 && error ? { count, error } : { count });
}

function instructionsFor(note?: string): string {
  if (!note) return CHOICE_EXTRACT_INSTRUCTIONS;
  return `${CHOICE_EXTRACT_INSTRUCTIONS}\n\n上次输出无法使用：${note.slice(0, NOTE_LIMIT)}\n请重新给出合法选项。`;
}

/**
 * 要一次结构化选项。
 * 模型外包 markdown 围栏时由 extractJsonMiddleware 剥掉；仍然解析失败就按条修原文。
 * 修不好不抛错，把原因交回去，由调用方决定要不要再试一次。
 */
async function requestOnce(
  args: {
    model: LanguageModel;
    providerOptions: { openai: Record<string, unknown> };
    article: string;
    signal?: AbortSignal;
  },
  note?: string,
): Promise<{ choices: WorkflowChoice[]; error?: string }> {
  try {
    const result = await generateText({
      model: wrapLanguageModel({
        // LanguageModel 还包含旧的模型 id 字符串，工作流这里拿到的是供应商模型实例。
        model: args.model as ChoiceModel,
        middleware: extractJsonMiddleware(),
      }),
      output: Output.object({ schema: choiceSchema, name: 'workflow_choices' }),
      instructions: instructionsFor(note),
      prompt: args.article,
      abortSignal: args.signal,
      // ai 包未导出 ProviderOptions，对象与正文那次 streamText 相同。
      providerOptions: args.providerOptions as never,
    });
    const choices = normalizeWorkflowChoices(result.output.options);
    if (choices.length > 0) return { choices };
    return { choices: [], error: '没有合法选项' };
  } catch (err) {
    if (args.signal?.aborted) throw new WorkflowAbortedError();
    const repaired = choicesFromRepair(err);
    if (repaired.length > 0) return { choices: repaired };
    return { choices: [], error: failureNote(err) };
  }
}

/**
 * 结构化调用没交出对象时，按条收下原文里的合法项。
 * 数字 id 或某一项缺字段不能把旁边已经合法的项一起丢掉。
 */
function choicesFromRepair(err: unknown): WorkflowChoice[] {
  if (!NoObjectGeneratedError.isInstance(err) || !err.text) return [];
  return parseWorkflowChoices(unwrapFence(err.text));
}

function unwrapFence(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return (fenced?.[1] ?? text).trim();
}

function failureNote(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  return '输出无法解析';
}

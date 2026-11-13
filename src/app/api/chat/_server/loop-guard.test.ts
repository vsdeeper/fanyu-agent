import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildLoopGuard } from './loop-guard';

const HINT =
  '工具循环提示：你已多次以完全相同参数调用同一工具且均失败。请停止重试该调用，向用户说明失败原因，或改用其它可行方式完成，不要继续重复。';

type ToolResult = {
  type: 'tool-result' | 'tool-error';
  toolName: string;
  input: unknown;
  output?: unknown;
  error?: unknown;
};

function step(result: ToolResult) {
  return { toolResults: [result] };
}

function failed(toolName: string, input: unknown): ToolResult {
  return {
    type: 'tool-result',
    toolName,
    input,
    output: { ok: false, error: '失败' },
  };
}

function run(
  guard: ReturnType<typeof buildLoopGuard>,
  steps: Array<{ toolResults: ToolResult[] }>,
  instructions: unknown = '基础指令',
): { activeTools?: string[]; instructions?: unknown } | undefined {
  const result = guard({ steps, instructions } as never);
  if (!result || typeof (result as { then?: unknown }).then === 'function') return undefined;
  return result as { activeTools?: string[]; instructions?: unknown };
}

describe('buildLoopGuard', () => {
  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  it('同一工具相同入参只失败一次时不干预', () => {
    const guard = buildLoopGuard(['generate_image', 'web_search']);
    expect(run(guard, [step(failed('generate_image', { prompt: '猫' }))])).toBeUndefined();
  });

  it('同一入参失败两次后剔除该工具并追加收尾指令', () => {
    const guard = buildLoopGuard(['generate_image', 'web_search', 'save_design_md']);
    const result = run(guard, [
      step(failed('generate_image', { prompt: '猫' })),
      step(failed('generate_image', { prompt: '猫' })),
    ]);
    expect(result?.activeTools).toEqual(['web_search', 'save_design_md']);
    expect(result?.instructions).toBe(`基础指令\n\n${HINT}`);
  });

  it('入参不同或结果成功时不累计', () => {
    const guard = buildLoopGuard(['generate_image', 'web_search']);
    const differentInput = run(guard, [
      step(failed('generate_image', { prompt: '猫' })),
      step(failed('generate_image', { prompt: '狗' })),
    ]);
    expect(differentInput).toBeUndefined();

    const success = run(buildLoopGuard(['generate_image']), [
      step({
        type: 'tool-result',
        toolName: 'generate_image',
        input: { prompt: '猫' },
        output: { ok: true },
      }),
      step({
        type: 'tool-result',
        toolName: 'generate_image',
        input: { prompt: '猫' },
        output: { ok: true },
      }),
    ]);
    expect(success).toBeUndefined();
  });

  it('工具抛错也计入失败', () => {
    const guard = buildLoopGuard(['web_search', 'generate_image']);
    const error = (input: unknown): ToolResult => ({
      type: 'tool-error',
      toolName: 'web_search',
      input,
      error: new Error('boom'),
    });
    const result = run(guard, [step(error({ q: '茶' })), step(error({ q: '茶' }))]);
    expect(result?.activeTools).toEqual(['generate_image']);
    expect(result?.instructions).toContain(HINT);
  });

  it('同一工具的收尾指令只注入一次', () => {
    const guard = buildLoopGuard(['generate_image', 'web_search']);
    const steps = [
      step(failed('generate_image', { prompt: '猫' })),
      step(failed('generate_image', { prompt: '猫' })),
    ];
    const first = run(guard, steps);
    expect(first?.instructions).toContain(HINT);
    expect(run(guard, steps)).toBeUndefined();
  });

  it('指令不是字符串时仍剔除工具但不拼接提示', () => {
    const guard = buildLoopGuard(['generate_image', 'web_search']);
    const instructions = [{ type: 'text', text: '结构化指令' }];
    const result = run(
      guard,
      [
        step(failed('generate_image', { prompt: '猫' })),
        step(failed('generate_image', { prompt: '猫' })),
      ],
      instructions,
    );
    expect(result?.activeTools).toEqual(['web_search']);
    expect(result?.instructions).toBe(instructions);
  });
});

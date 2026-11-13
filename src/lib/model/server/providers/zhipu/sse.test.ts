import { describe, expect, it } from 'vitest';

import { normalizeZhipuSseEventJson, type ThinkTagState } from './sse';

function parseSseData(chunks: string[]): unknown[] {
  return chunks.map((chunk) => {
    const line = chunk.trim().replace(/^data:\s*/, '');
    return JSON.parse(line) as unknown;
  });
}

describe('normalizeZhipuSseEventJson', () => {
  it('reasoning_content 包进 think 标签，并跨事件延续', () => {
    const state: ThinkTagState = { phase: 'idle' };
    const first = parseSseData(
      normalizeZhipuSseEventJson(
        JSON.stringify({
          choices: [{ index: 0, delta: { reasoning_content: '思考中' } }],
        }),
        state,
      ),
    ) as Array<{ choices: Array<{ delta: { content?: string; reasoning_content?: string } }> }>;
    expect(state.phase).toBe('thinking');
    expect(first[0]?.choices[0]?.delta.content).toBe('<think>思考中');
    expect(first[0]?.choices[0]?.delta.reasoning_content).toBeUndefined();

    const second = parseSseData(
      normalizeZhipuSseEventJson(
        JSON.stringify({
          choices: [{ index: 0, delta: { content: '答案' } }],
        }),
        state,
      ),
    ) as Array<{ choices: Array<{ delta: { content?: string } }> }>;
    expect(state.phase).toBe('answer');
    expect(second[0]?.choices[0]?.delta.content).toBe('</think>答案');
  });

  it('思考未闭合却收到 finish_reason 时先补闭标签', () => {
    const state: ThinkTagState = { phase: 'thinking' };
    const events = parseSseData(
      normalizeZhipuSseEventJson(
        JSON.stringify({
          choices: [{ index: 0, finish_reason: 'stop', delta: { content: null } }],
        }),
        state,
      ),
    ) as Array<{ choices: Array<{ delta: { content?: string }; finish_reason?: string | null }> }>;
    expect(state.phase).toBe('answer');
    expect(events[0]?.choices[0]?.delta.content).toBe('</think>');
    expect(events[1]?.choices[0]?.finish_reason).toBe('stop');
  });

  it('空 content 键被剥掉', () => {
    const state: ThinkTagState = { phase: 'idle' };
    const events = parseSseData(
      normalizeZhipuSseEventJson(
        JSON.stringify({
          choices: [{ index: 0, delta: { role: 'assistant', content: null } }],
        }),
        state,
      ),
    ) as Array<{ choices: Array<{ delta: Record<string, unknown> }> }>;
    expect(events[0]?.choices[0]?.delta).toEqual({ role: 'assistant' });
  });

  it('非法 JSON 原样包成 data 行', () => {
    expect(normalizeZhipuSseEventJson('not-json', { phase: 'idle' })).toEqual([
      'data: not-json\n\n',
    ]);
  });
});

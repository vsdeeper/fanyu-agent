import { describe, expect, it } from 'vitest';

import { normalizeDeepseekSseEventJson } from './sse';

function parseSseData(chunks: string[]): unknown[] {
  return chunks.map((chunk) => {
    const line = chunk.trim().replace(/^data:\s*/, '');
    return JSON.parse(line) as unknown;
  });
}

describe('normalizeDeepseekSseEventJson', () => {
  it('reasoning_text.delta 映射为 reasoning_summary_text.delta', () => {
    const state = {};
    const events = parseSseData(
      normalizeDeepseekSseEventJson(
        JSON.stringify({
          type: 'response.reasoning_text.delta',
          delta: '先想一步',
        }),
        state,
      ),
    );
    expect(events).toEqual([
      {
        type: 'response.reasoning_summary_text.delta',
        item_id: 'reasoning_0',
        summary_index: 0,
        delta: '先想一步',
      },
    ]);
  });

  it('缺 item_id 时沿用已跟踪的 reasoning id', () => {
    const state = { activeReasoningItemId: 'rsn_42' };
    const events = parseSseData(
      normalizeDeepseekSseEventJson(
        JSON.stringify({ type: 'response.reasoning_text.done' }),
        state,
      ),
    );
    expect(events).toEqual([
      {
        type: 'response.reasoning_summary_part.done',
        item_id: 'rsn_42',
        summary_index: 0,
      },
    ]);
  });

  it('output_item.added 且为 reasoning 时写入 activeReasoningItemId', () => {
    const state: { activeReasoningItemId?: string } = {};
    const chunks = normalizeDeepseekSseEventJson(
      JSON.stringify({
        type: 'response.output_item.added',
        item: { type: 'reasoning', id: 'rsn_7' },
      }),
      state,
    );
    expect(state.activeReasoningItemId).toBe('rsn_7');
    expect(parseSseData(chunks)[0]).toMatchObject({
      type: 'response.output_item.added',
      item: { type: 'reasoning', id: 'rsn_7' },
    });
  });

  it('非法 JSON 原样包成 data 行', () => {
    expect(normalizeDeepseekSseEventJson('not-json', {})).toEqual(['data: not-json\n\n']);
  });
});

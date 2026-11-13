import { describe, expect, it } from 'vitest';

import { normalizeArkResponseJsonBody, normalizeArkSseEventJson } from './sse';

function parseSseData(chunks: string[]): unknown[] {
  return chunks.map((chunk) => {
    const line = chunk.trim().replace(/^data:\s*/, '');
    return JSON.parse(line) as unknown;
  });
}

describe('normalizeArkSseEventJson', () => {
  it('annotation.added 缺索引时补 0', () => {
    const seen = new Set<string>();
    const chunks = normalizeArkSseEventJson(
      JSON.stringify({
        type: 'response.output_text.annotation.added',
        annotation: { type: 'url_citation', url: 'https://a.example', title: 'A' },
      }),
      seen,
    );
    expect(parseSseData(chunks)).toEqual([
      {
        type: 'response.output_text.annotation.added',
        annotation: {
          type: 'url_citation',
          url: 'https://a.example',
          title: 'A',
          start_index: 0,
          end_index: 0,
        },
      },
    ]);
    expect(seen.has('https://a.example')).toBe(true);
  });

  it('output_item.done 抽出引用并注入 annotation.added', () => {
    const seen = new Set<string>();
    const chunks = normalizeArkSseEventJson(
      JSON.stringify({
        type: 'response.output_item.done',
        item: {
          type: 'message',
          content: [
            {
              type: 'output_text',
              annotations: [{ type: 'url_citation', url: 'https://b.example', title: 'B' }],
            },
          ],
        },
      }),
      seen,
    );
    const events = parseSseData(chunks) as Array<{ type: string; annotation?: { url: string } }>;
    expect(events[0]).toMatchObject({
      type: 'response.output_text.annotation.added',
      annotation: { url: 'https://b.example', title: 'B', start_index: 0, end_index: 0 },
    });
    expect(events[1]?.type).toBe('response.output_item.done');
  });

  it('response.completed 抽出引用；同一 URL 不重复注入', () => {
    const seen = new Set<string>(['https://c.example']);
    const chunks = normalizeArkSseEventJson(
      JSON.stringify({
        type: 'response.completed',
        response: {
          output: [
            {
              type: 'message',
              content: [
                {
                  annotations: [
                    { type: 'url_citation', url: 'https://c.example' },
                    { type: 'url_citation', url: 'https://d.example', title: 'D' },
                  ],
                },
              ],
            },
          ],
        },
      }),
      seen,
    );
    const events = parseSseData(chunks) as Array<{ type: string; annotation?: { url: string } }>;
    expect(
      events.filter((event) => event.type === 'response.output_text.annotation.added'),
    ).toEqual([
      {
        type: 'response.output_text.annotation.added',
        annotation: {
          type: 'url_citation',
          url: 'https://d.example',
          title: 'D',
          start_index: 0,
          end_index: 0,
        },
      },
    ]);
    expect(events.at(-1)?.type).toBe('response.completed');
  });

  it('非法 JSON 原样包成 data 行', () => {
    expect(normalizeArkSseEventJson('not-json', new Set())).toEqual(['data: not-json\n\n']);
  });
});

describe('normalizeArkResponseJsonBody', () => {
  it('为缺省的 annotations 补空数组', () => {
    const raw = JSON.stringify({
      output: [
        { type: 'reasoning', summary: [] },
        {
          type: 'message',
          content: [{ type: 'output_text', text: '画面有一只猫' }],
        },
      ],
    });

    const normalized = JSON.parse(normalizeArkResponseJsonBody(raw)) as {
      output: Array<{ content?: Array<{ annotations?: unknown; text?: string }> }>;
    };

    expect(normalized.output[1].content?.[0].annotations).toEqual([]);
    expect(normalized.output[1].content?.[0].text).toBe('画面有一只猫');
  });

  it('已有 annotations 时不覆盖', () => {
    const raw = JSON.stringify({
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: 'hi',
              annotations: [{ type: 'url_citation', url: 'https://a.example' }],
            },
          ],
        },
      ],
    });

    const normalized = JSON.parse(normalizeArkResponseJsonBody(raw)) as {
      output: Array<{ content?: Array<{ annotations?: unknown[] }> }>;
    };

    expect(normalized.output[0].content?.[0].annotations).toEqual([
      { type: 'url_citation', url: 'https://a.example' },
    ]);
  });

  it('非法 JSON 原样返回', () => {
    expect(normalizeArkResponseJsonBody('not-json')).toBe('not-json');
  });
});

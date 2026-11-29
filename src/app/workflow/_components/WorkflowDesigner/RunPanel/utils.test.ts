import { describe, expect, it } from 'vitest';
import { entriesFromOutputs, runBodyMode, runStatusSuffix, buildConfirmCards } from './utils';

describe('entriesFromOutputs', () => {
  it('大模型和确认把正文放进 text，其余节点用 outputs', () => {
    const entries = entriesFromOutputs(
      {
        start: { input: '题目' },
        llm: { text: '调研' },
        confirm: { text: '选定' },
        condition: { branch: 'else' },
        end: { result: '成稿' },
      },
      {
        start: 'start',
        llm: 'llm',
        confirm: 'confirm',
        condition: 'condition',
        end: 'end',
      },
    );
    expect(entries).toEqual([
      { nodeId: 'start', status: 'done', text: '', outputs: { input: '题目' } },
      { nodeId: 'llm', status: 'done', text: '调研' },
      { nodeId: 'confirm', status: 'done', text: '选定' },
      { nodeId: 'condition', status: 'done', text: '', outputs: { branch: 'else' } },
      { nodeId: 'end', status: 'done', text: '', outputs: { result: '成稿' } },
    ]);
  });

  it('图里已经删掉的节点不再出现', () => {
    const entries = entriesFromOutputs(
      { gone: { text: '旧' }, llm: { text: '留' } },
      { llm: 'llm' },
    );
    expect(entries.map((entry) => entry.nodeId)).toEqual(['llm']);
  });

  it('大模型节点保留选项与参考来源 JSON', () => {
    const sourcesJson = JSON.stringify([{ title: '来源', url: 'https://s.test' }]);
    const entries = entriesFromOutputs(
      {
        llm: {
          text: '正文',
          optionsJson: '{"options":[]}',
          sourcesJson,
        },
      },
      { llm: 'llm' },
    );
    expect(entries).toEqual([
      {
        nodeId: 'llm',
        status: 'done',
        text: '正文',
        outputs: { optionsJson: '{"options":[]}', sourcesJson },
      },
    ]);
  });
});

describe('runBodyMode', () => {
  it('模型节点和结束节点只留状态，正文看弹框', () => {
    expect(runBodyMode('llm')).toBe('modal');
    expect(runBodyMode('end')).toBe('modal');
    expect(runBodyMode('voiceRead')).toBe('modal');
  });

  it('确认卡不进查看弹框', () => {
    expect(runBodyMode('confirm')).toBe('confirm');
  });

  it('开始和条件保持短字段', () => {
    expect(runBodyMode('start')).toBe('plain');
    expect(runBodyMode('condition')).toBe('plain');
    expect(runBodyMode(undefined)).toBe('plain');
  });
});

describe('runStatusSuffix', () => {
  it('大模型和声音朗读带运行中、已完成或失败', () => {
    expect(runStatusSuffix('llm', 'running')).toBe(' · 运行中');
    expect(runStatusSuffix('llm', 'done')).toBe(' · 已完成');
    expect(runStatusSuffix('llm', 'failed')).toBe(' · 运行失败');
    expect(runStatusSuffix('llm', undefined)).toBe('');
    expect(runStatusSuffix('voiceRead', 'running')).toBe(' · 运行中');
    expect(runStatusSuffix('voiceRead', 'done')).toBe(' · 已完成');
  });

  it('开始、确认、条件和结束不标状态', () => {
    expect(runStatusSuffix('start', 'done')).toBe('');
    expect(runStatusSuffix('confirm', 'done')).toBe('');
    expect(runStatusSuffix('condition', 'done')).toBe('');
    expect(runStatusSuffix('end', 'done')).toBe('');
    expect(runStatusSuffix(undefined, 'done')).toBe('');
  });
});

describe('buildConfirmCards', () => {
  it('已完成的确认卡按上游 optionsJson 重算选项，当前暂停补在最后', () => {
    const cards = buildConfirmCards(
      [
        { id: 'c1', mode: 'choice' },
        { id: 'c2', mode: 'choice' },
      ],
      [
        { source: 'llm1', target: 'c1' },
        { source: 'llm2', target: 'c2' },
      ],
      [
        {
          nodeId: 'llm1',
          text: '说明',
          outputs: {
            optionsJson: JSON.stringify({
              options: [{ id: 'a', title: '晨起', detail: '脖子' }],
            }),
          },
        },
        { nodeId: 'c1', text: '晨起\n\n脖子' },
      ],
      {
        nodeId: 'c2',
        mode: 'choice',
        preview: '',
        choices: [{ id: 'b', title: '思路', summary: '', detail: '展开' }],
      },
    );
    expect(cards.map((card) => card.nodeId)).toEqual(['c1', 'c2']);
    expect(cards[0]?.choices[0]?.id).toBe('a');
    expect(cards[0]?.savedText).toBe('晨起\n\n脖子');
    expect(cards[0]?.active).toBe(false);
    expect(cards[1]?.active).toBe(true);
    expect(cards[1]?.choices[0]?.id).toBe('b');
  });

  it('当前暂停已经在记录里时不重复出卡', () => {
    const cards = buildConfirmCards(
      [{ id: 'c1', mode: 'text' }],
      [{ source: 'llm1', target: 'c1' }],
      [{ nodeId: 'c1', text: '' }],
      { nodeId: 'c1', mode: 'text', preview: '预览', choices: [] },
    );
    expect(cards).toEqual([
      { nodeId: 'c1', mode: 'text', choices: [], savedText: '预览', active: true },
    ]);
  });
});

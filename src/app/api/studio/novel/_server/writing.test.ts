import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type {
  NovelCast,
  NovelPlan,
  NovelSection,
  NovelTopicCard,
  NovelWritingRequest,
} from '../_shared/types';
import { parsePolishBody, parseWritingBody } from './parse-request';
import { buildWritingPrompt } from './prompt';

const topic: NovelTopicCard = {
  id: 'topic-1',
  title: '停电之夜',
  genreVolume: '现实 · 网文长篇',
  why: '人物关系集中',
  core: '一家人在停电夜说出旧事',
};

const cast: NovelCast = {
  characters: [
    {
      id: 'c1',
      name: '李夏',
      role: 'protagonist',
      gender: 'female',
      origin: '供电所临时工',
      trait: '不肯把话说完',
    },
  ],
  relations: [],
};

const worldview: NovelSection[] = [
  { id: 'w1', title: '县城', blocks: [{ title: '地图', body: '夏天，老院子' }] },
];

const plan: NovelPlan = {
  sections: [{ id: 'v1', title: '县城', blocks: [{ title: '核心冲突', body: '家里人不肯说' }] }],
  threads: [{ id: 't1', name: '旧信', core: '一封没寄出的信' }],
  ending: '信被说开',
  theme: '隐瞒比停电更黑',
};

const writingBody: NovelWritingRequest = {
  unitId: 'ch-5',
  worldview,
  topic,
  plan,
  cast,
  previousChapters: [
    {
      title: '夜路',
      scene: '巷口',
      event: '听见脚步',
      hook: '有人跟着',
      body: '更早章节的全文不应进入提示。',
    },
    {
      title: '雨停',
      scene: '廊檐下',
      event: '等人散去',
      hook: '灯还亮着',
      body: '这是倒数第三章全文。',
    },
    {
      title: '钥匙',
      scene: '旧屋门口',
      event: '拿到钥匙',
      hook: '门锁响了一声',
      body: '这是倒数第二章全文。',
    },
    {
      title: '旧信',
      scene: '抽屉里',
      event: '拆开信封',
      hook: '没有落款',
      body: '这是紧挨着的上一章全文。',
    },
  ],
  chapter: {
    title: '旧址',
    scene: '旧屋客厅',
    event: '找到旧信',
    hook: '信上没有落款',
  },
  nextChapter: { title: '来客', hook: '陌生人登门' },
};

describe('parseWritingBody', () => {
  it('接受带此前全文和下一章边界的写作请求', () => {
    expect(parseWritingBody(writingBody)).toEqual(writingBody);
  });

  it('旧方案里的分卷、逐卷推进和本卷结果仍能解析', () => {
    const parsed = parseWritingBody({
      ...writingBody,
      plan: {
        threads: [
          {
            id: 't1',
            name: '旧信',
            core: '一封没寄出的信',
            advances: [{ volumeId: 'v1', text: '信被找到' }],
          },
        ],
        volumes: [
          {
            id: 'v1',
            title: '县城',
            geography: '九十年代县城',
            conflict: '家里人不肯说',
            outcome: '信被说开',
            targetChars: 20000,
          },
        ],
      },
    });
    expect(parsed?.plan.sections.map((section) => section.id)).toEqual(['v1']);
    expect(parsed?.plan.sections[0]?.blocks.find((block) => block.title === '卷末钩子')?.body).toBe(
      '信被说开',
    );
    expect(parsed?.plan.threads?.[0]).toEqual({ id: 't1', name: '旧信', core: '一封没寄出的信' });
  });

  it('白名单模型可以覆盖对话设置，名单外的模型整单拒绝', () => {
    expect(parseWritingBody({ ...writingBody, modelId: 'deepseek-flash' })?.modelId).toBe(
      'deepseek-flash',
    );
    expect(
      parseWritingBody({ ...writingBody, modelId: 'doubao-seed-2-1-pro-260915' })?.modelId,
    ).toBe('doubao-seed-2-1-pro-260915');
    expect(parseWritingBody({ ...writingBody, modelId: 'gpt-4' })).toBeNull();
  });

  it('润色同样只接受白名单模型，不传则保持原请求', () => {
    const polish = { body: '她把信折好。' };
    expect(parsePolishBody(polish)).toEqual(polish);
    expect(parsePolishBody({ ...polish, modelId: 'doubao-seed-2-1-lite-260915' })?.modelId).toBe(
      'doubao-seed-2-1-lite-260915',
    );
    expect(parsePolishBody({ ...polish, modelId: 'deepseek-chat' })).toBeNull();
  });

  it('拒绝缺场景的当前章', () => {
    expect(
      parseWritingBody({
        ...writingBody,
        chapter: { title: '旧址', scene: '', event: '找到旧信', hook: '信上没有落款' },
      }),
    ).toBeNull();
  });
});

describe('buildWritingPrompt', () => {
  it('带上世界观章节、完整方案、最近三章全文，以及下一章的标题和钩子', () => {
    const prompt = buildWritingPrompt(writingBody);
    expect(prompt).toContain('【世界观章节】');
    expect(prompt).toContain('夏天，老院子');
    expect(prompt).toContain('【创作方案】');
    expect(prompt).toContain('【角色设定】');
    expect(prompt).toContain('第1章 夜路');
    expect(prompt).toContain('场景：巷口');
    expect(prompt).toContain('这是倒数第三章全文。');
    expect(prompt).toContain('这是倒数第二章全文。');
    expect(prompt).toContain('这是紧挨着的上一章全文。');
    expect(prompt).not.toContain('更早章节的全文不应进入提示。');
    expect(prompt).toContain('最近至多 3 章附全文');
    expect(prompt).toContain('【下一章边界】');
    expect(prompt).toContain('钩子：陌生人登门');
    expect(prompt).not.toContain('节拍');
  });
});

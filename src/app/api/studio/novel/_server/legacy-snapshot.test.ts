import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/app/api/studio/_server/rewrite-legacy-asset-urls', () => ({
  rewriteLegacyStudioAssetUrls: (value: unknown) => value,
}));

import type { NovelTaskDetail, NovelTaskListData } from '../_shared/task-types';
import {
  mergeLegacyCompletedKeys,
  mergeLegacyNovelDetail,
  withLegacyListKeys,
} from './legacy-snapshot';

const DETAIL: NovelTaskDetail = {
  id: 'task-1',
  name: '南山血羽',
  workflowVersion: 4,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  steps: {
    write: {
      stepKey: 'write',
      snapshotVersion: 1,
      data: { styleSelections: { pace: '快' }, chapters: [] },
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
  },
};

const BIBLE = {
  characters: [
    {
      id: 'c1',
      name: '姜墟',
      role: 'protagonist',
      identity: '山中少年',
      desire: '寻兄',
      flaw: '执念',
    },
    {
      id: 'c2',
      name: '青黎',
      role: 'supporting',
      origin: '鹤群',
      trait: '冷清',
    },
  ],
  relations: [{ fromId: 'c1', toId: 'c2', label: '旧识' }],
  voiceFocus: { narrate: '冷峻' },
};

describe('mergeLegacyNovelDetail', () => {
  it('有 bible 且无 cast 时映射角色，并把叙述写进 write', () => {
    const next = mergeLegacyNovelDetail(DETAIL, [
      {
        taskId: 'task-1',
        stepKey: 'bible',
        snapshotVersion: 2,
        data: JSON.stringify(BIBLE),
        updatedAt: '2026-01-01T12:00:00.000Z',
      },
    ]);

    expect(next.steps.cast).toMatchObject({
      stepKey: 'cast',
      snapshotVersion: 2,
      data: {
        characters: [
          {
            id: 'c1',
            name: '姜墟',
            role: 'protagonist',
            origin: '山中少年',
            trait: '寻兄；执念',
          },
          {
            id: 'c2',
            name: '青黎',
            role: 'supporting',
            origin: '鹤群',
            trait: '冷清',
          },
        ],
        relations: [{ fromId: 'c1', toId: 'c2', label: '旧识' }],
      },
    });
    expect(next.steps.write?.data).toMatchObject({
      styleSelections: { narrate: '冷峻', pace: '快' },
    });
  });

  it('bible 非法 JSON 或无角色时不改动', () => {
    const invalid = mergeLegacyNovelDetail(DETAIL, [
      {
        taskId: 'task-1',
        stepKey: 'bible',
        snapshotVersion: 1,
        data: '{',
        updatedAt: '2026-01-01T12:00:00.000Z',
      },
    ]);
    expect(invalid.steps.cast).toBeUndefined();

    const empty = mergeLegacyNovelDetail(DETAIL, [
      {
        taskId: 'task-1',
        stepKey: 'bible',
        snapshotVersion: 1,
        data: JSON.stringify({ characters: [] }),
        updatedAt: '2026-01-01T12:00:00.000Z',
      },
    ]);
    expect(empty.steps.cast).toBeUndefined();
  });
});

describe('mergeLegacyCompletedKeys / withLegacyListKeys', () => {
  const listBase: NovelTaskListData = {
    items: [
      {
        id: 'task-1',
        name: '南山血羽',
        workflowVersion: 4,
        completedStepKeys: ['worldview'],
        createdAt: 't',
        updatedAt: 't',
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
  };

  it('bible 能映射角色时，列表与详情都有 cast', () => {
    const rows = [
      {
        taskId: 'task-1',
        stepKey: 'bible',
        snapshotVersion: 1,
        data: JSON.stringify(BIBLE),
        updatedAt: 't',
      },
    ];
    expect(mergeLegacyCompletedKeys('task-1', ['worldview'], rows)).toEqual(['worldview', 'cast']);
    expect(withLegacyListKeys(listBase, rows).items[0]?.completedStepKeys).toEqual([
      'worldview',
      'cast',
    ]);
    expect(mergeLegacyNovelDetail(DETAIL, rows).steps.cast).toBeDefined();
  });

  it('bible 空快照时列表与详情都不补 cast', () => {
    const rows = [
      {
        taskId: 'task-1',
        stepKey: 'bible',
        snapshotVersion: 1,
        data: '{}',
        updatedAt: 't',
      },
    ];
    expect(mergeLegacyCompletedKeys('task-1', ['worldview'], rows)).toEqual(['worldview']);
    expect(withLegacyListKeys(listBase, rows).items[0]?.completedStepKeys).toEqual(['worldview']);
    expect(mergeLegacyNovelDetail(DETAIL, rows).steps.cast).toBeUndefined();
  });
});

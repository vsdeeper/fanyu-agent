import { describe, expect, it } from 'vitest';
import {
  allocateSnapshotName,
  collectDirectionWarnings,
  nameMatcher,
  newerDbSide,
  pickPrunableSnapshots,
  pickSnapshotName,
  snapshotFileName,
} from './sync-data.mjs';

const at = (hours, minutes, seconds) => new Date(2026, 10, 6, hours, minutes, seconds);

describe('snapshotFileName', () => {
  it('用本地时间写成 app-YYYYMMDD-HHmm.db', () => {
    expect(snapshotFileName(at(20, 0, 12))).toBe('app-20261106-2000.db');
  });

  it('同一分钟再推时带上秒', () => {
    expect(snapshotFileName(at(20, 0, 12), true)).toBe('app-20261106-200012.db');
  });

  it('知识库用 knowledge 前缀', () => {
    expect(snapshotFileName(at(20, 0, 12), false, 'knowledge')).toBe('knowledge-20261106-2000.db');
  });
});

describe('pickSnapshotName', () => {
  it('忽略 app.db 和云盘冲突副本，取时间最新的快照', () => {
    expect(
      pickSnapshotName([
        'app.db',
        'app(1).db',
        'app(2).db',
        'app-20261106-1959.db',
        'app-20261106-2000.db',
        'local-config.json',
      ]),
    ).toBe('app-20261106-2000.db');
  });

  it('带秒的快照晚于同分钟的分钟名，早于下一分钟', () => {
    expect(
      pickSnapshotName(['app-20261106-2000.db', 'app-20261106-200050.db', 'app-20261106-2001.db']),
    ).toBe('app-20261106-2001.db');
    expect(pickSnapshotName(['app-20261106-2000.db', 'app-20261106-200050.db'])).toBe(
      'app-20261106-200050.db',
    );
  });

  it('没有快照时返回 null', () => {
    expect(pickSnapshotName(['app.db', 'app(1).db'])).toBeNull();
  });

  it('按前缀区分应用库与知识库快照', () => {
    const names = ['app-20261106-2100.db', 'knowledge-20261106-2000.db', 'knowledge.db'];
    expect(pickSnapshotName(names, 'knowledge')).toBe('knowledge-20261106-2000.db');
    expect(pickSnapshotName(names)).toBe('app-20261106-2100.db');
  });
});

describe('pickPrunableSnapshots', () => {
  it('超过 3 份时返回最旧的几份', () => {
    expect(
      pickPrunableSnapshots([
        'app-20261106-2003.db',
        'app-20261106-2000.db',
        'app-20261106-2004.db',
        'app-20261106-2001.db',
        'app-20261106-2002.db',
      ]),
    ).toEqual(['app-20261106-2001.db', 'app-20261106-2000.db']);
  });

  it('不足 3 份时不删', () => {
    expect(pickPrunableSnapshots(['app-20261106-2000.db', 'app-20261106-2001.db'])).toEqual([]);
  });

  it('只看同前缀，忽略旧位置的库和云盘冲突副本', () => {
    const names = [
      'app.db',
      'app(1).db',
      'app-20261106-2000.db',
      'app-20261106-2001.db',
      'app-20261106-2002.db',
      'knowledge-20261106-1900.db',
      'knowledge-20261106-1901.db',
      'knowledge-20261106-1902.db',
      'knowledge-20261106-1903.db',
    ];
    expect(pickPrunableSnapshots(names)).toEqual([]);
    expect(pickPrunableSnapshots(names, 'knowledge')).toEqual(['knowledge-20261106-1900.db']);
  });
});

describe('allocateSnapshotName', () => {
  it('分钟名空着就用分钟名', () => {
    expect(allocateSnapshotName(at(20, 0, 12), () => false)).toBe('app-20261106-2000.db');
  });

  it('分钟名已占用则改用带秒的名字', () => {
    const taken = new Set(['app-20261106-2000.db']);
    expect(allocateSnapshotName(at(20, 0, 12), (name) => taken.has(name))).toBe(
      'app-20261106-200012.db',
    );
  });

  it('整分整秒时带秒的名字和分钟名排序键相同，改加序号', () => {
    const taken = new Set(['app-20261106-2000.db']);
    expect(allocateSnapshotName(at(20, 0, 0), (name) => taken.has(name))).toBe(
      'app-20261106-200000-2.db',
    );
  });
});

describe('newerDbSide', () => {
  const info = (mtimeMs) => ({ path: 'x.db', mtimeMs, size: 1 });

  it('比较两侧 mtime', () => {
    expect(newerDbSide(info(2), info(1))).toBe('local');
    expect(newerDbSide(info(1), info(2))).toBe('remote');
    expect(newerDbSide(info(1), info(1))).toBe('same');
  });

  it('缺一侧时返回有文件的一侧', () => {
    expect(newerDbSide(info(1), null)).toBe('local');
    expect(newerDbSide(null, info(1))).toBe('remote');
    expect(newerDbSide(null, null)).toBe('unknown');
  });
});

describe('collectDirectionWarnings', () => {
  const comparison = (newer, localMs = 1, remoteMs = 2) => ({
    kind: { label: '应用库' },
    local: { path: 'local.db', mtimeMs: localMs, size: 1 },
    remote: { path: 'remote.db', mtimeMs: remoteMs, size: 1 },
    newer,
  });

  it('push 时云盘更新要提示', () => {
    const warnings = collectDirectionWarnings('push', [comparison('remote', 1, 2)]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('云盘侧更新');
  });

  it('pull 时本地更新要提示', () => {
    const warnings = collectDirectionWarnings('pull', [comparison('local', 2, 1)]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('本地侧更新');
  });

  it('方向与时间一致时不提示', () => {
    expect(collectDirectionWarnings('push', [comparison('local', 2, 1)])).toEqual([]);
    expect(collectDirectionWarnings('pull', [comparison('remote', 1, 2)])).toEqual([]);
    expect(collectDirectionWarnings('push', [comparison('same', 1, 1)])).toEqual([]);
  });
});

describe('nameMatcher', () => {
  const skip = nameMatcher([
    'knowledge.db',
    'knowledge.db-journal',
    'knowledge-*.db',
    'knowledge-*.db-*',
  ]);

  it('命中知识库本身与快照', () => {
    expect(skip('knowledge.db')).toBe(true);
    expect(skip('knowledge.db-journal')).toBe(true);
    expect(skip('knowledge-20261106-2000.db')).toBe(true);
    expect(skip('knowledge-20261106-2000.db-journal')).toBe(true);
  });

  it('不命中附件目录和其他文件', () => {
    expect(skip('assets')).toBe(false);
    expect(skip('knowledge.dbx')).toBe(false);
    expect(skip('report.pdf')).toBe(false);
  });
});

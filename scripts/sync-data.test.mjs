import { describe, expect, it } from 'vitest';
import { allocateSnapshotName, pickSnapshotName, snapshotFileName } from './sync-data.mjs';

const at = (hours, minutes, seconds) => new Date(2026, 10, 6, hours, minutes, seconds);

describe('snapshotFileName', () => {
  it('用本地时间写成 app-YYYYMMDD-HHmm.db', () => {
    expect(snapshotFileName(at(20, 0, 12))).toBe('app-20261106-2000.db');
  });

  it('同一分钟再推时带上秒', () => {
    expect(snapshotFileName(at(20, 0, 12), true)).toBe('app-20261106-200012.db');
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

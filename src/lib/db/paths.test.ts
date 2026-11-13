import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveAppDbPath } from './paths';

describe('resolveAppDbPath', () => {
  it('把数据目录解析成绝对路径下的 app.db', () => {
    expect(resolveAppDbPath('./data')).toBe(path.resolve('./data', 'app.db'));
  });

  it('已是绝对路径时仍落在该目录的 app.db', () => {
    const dir = path.resolve('tmp', 'fanyu-data');
    expect(resolveAppDbPath(dir)).toBe(path.join(dir, 'app.db'));
  });
});

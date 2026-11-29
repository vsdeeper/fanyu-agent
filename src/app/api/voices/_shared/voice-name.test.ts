import { describe, expect, it } from 'vitest';
import { nextVoiceName } from './voice-name';

describe('nextVoiceName', () => {
  it('没有音色时从音色1开始', () => {
    expect(nextVoiceName([])).toBe('音色1');
  });

  it('按已有序号加一，跳过自定义名称', () => {
    expect(nextVoiceName(['音色1', '旁白', '音色3'])).toBe('音色4');
  });
});

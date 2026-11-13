import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { matchSkillsByIntent, scoreSkill } from './match-intent';
import { getSkill } from './registry';

describe('matchSkillsByIntent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('命中一个激活词达到 High 并激活', () => {
    const brandkit = getSkill('brandkit')!;
    expect(scoreSkill('做一张品牌规范板', brandkit)).toBeGreaterThanOrEqual(0.7);

    const matches = matchSkillsByIntent('做一张品牌规范板', [], { log: false });
    const hit = matches.find((item) => item.id === 'brandkit');
    expect(hit).toMatchObject({ band: 'high', activated: true, reason: 'high' });
  });

  it('只有描述辅分时低于 High，不激活', () => {
    const matches = matchSkillsByIntent('今天天气怎么样', [], { log: false });
    expect(matches.every((item) => item.activated === false)).toBe(true);
    expect(matches.every((item) => item.band !== 'high')).toBe(true);
  });

  it('sticky 短追问降阈，长句或新领域意图不降', () => {
    const follow = matchSkillsByIntent('改成暖色', ['brandkit'], { log: false });
    expect(follow.find((item) => item.id === 'brandkit')).toMatchObject({
      activated: true,
      reason: 'sticky-followup',
    });

    const long = '改成暖色'.padEnd(41, '啊');
    const tooLong = matchSkillsByIntent(long, ['brandkit'], { log: false });
    expect(tooLong.find((item) => item.id === 'brandkit')?.activated).toBe(false);

    const switched = matchSkillsByIntent('帮我做落地页', ['brandkit'], { log: false });
    expect(switched.find((item) => item.id === 'web-design')).toMatchObject({
      activated: true,
      reason: 'high',
    });
    expect(switched.find((item) => item.id === 'brandkit')?.reason).toBe('below-threshold');
  });

  it('默认把匹配结果打到日志', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    matchSkillsByIntent('品牌规范板', []);
    expect(info).toHaveBeenCalledWith('[skills] intent-match', expect.any(Array));
  });
});

import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { gptImageEditFieldName, isGptImageModel } from './openai-images';

describe('isGptImageModel', () => {
  it('集合内为 true，其它模型为 false', () => {
    expect(isGptImageModel('gpt-image-2.5-flare')).toBe(true);
    expect(isGptImageModel('gpt-image-2.5-web')).toBe(true);
    expect(isGptImageModel('gemini-3.1-flash-image')).toBe(false);
    expect(isGptImageModel('doubao-seedream-4-5-251128')).toBe(false);
  });
});

describe('gptImageEditFieldName', () => {
  it('网页版与官逆用 image，官转用 image[]', () => {
    expect(gptImageEditFieldName('gpt-image-2.5-web')).toBe('image');
    expect(gptImageEditFieldName('gpt-image-2.5-flare-vip')).toBe('image');
    expect(gptImageEditFieldName('gpt-image-2.5-flare')).toBe('image[]');
  });
});

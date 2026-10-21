import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { gptImageEditFieldName } from './openai-images';

describe('gptImageEditFieldName', () => {
  it('网页版与官逆用 image，官转用 image[]', () => {
    expect(gptImageEditFieldName('gpt-image-2.5-web')).toBe('image');
    expect(gptImageEditFieldName('gpt-image-2.5-flare-vip')).toBe('image');
    expect(gptImageEditFieldName('gpt-image-2.5-flare')).toBe('image[]');
  });
});

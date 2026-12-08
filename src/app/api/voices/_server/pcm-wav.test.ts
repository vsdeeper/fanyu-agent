import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { decodePcm16Wav, encodePcm16Wav } from './pcm-wav';

describe('pcm-wav', () => {
  it('编解码 round-trip 保留采样与声道', () => {
    const encoded = encodePcm16Wav(Float32Array.from([0.5, -0.5, 0, 0.25]), 16000, 1);
    const decoded = decodePcm16Wav(encoded);
    expect(decoded?.sampleRate).toBe(16000);
    expect(decoded?.channels).toBe(1);
    expect(decoded?.samples.length).toBe(4);
    expect(decoded?.samples[0]).toBeCloseTo(0.5, 2);
    expect(decoded?.samples[1]).toBeCloseTo(-0.5, 2);
    expect(decoded?.samples[3]).toBeCloseTo(0.25, 2);
  });
});

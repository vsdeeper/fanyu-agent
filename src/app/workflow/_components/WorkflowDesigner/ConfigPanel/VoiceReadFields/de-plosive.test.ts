import { describe, expect, it } from 'vitest';
import { DE_PLOSIVE_CUTOFF_HZ, suppressPlosives } from './de-plosive';

function rms(samples: Float32Array, from = 0): number {
  let sum = 0;
  let count = 0;
  for (let index = from; index < samples.length; index += 1) {
    const sample = samples[index] ?? 0;
    sum += sample * sample;
    count += 1;
  }
  return Math.sqrt(sum / Math.max(1, count));
}

function tone(
  frequency: number,
  sampleRate: number,
  seconds: number,
  amplitude = 0.4,
): Float32Array {
  const count = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  }
  return samples;
}

describe('suppressPlosives', () => {
  it('明显压低喷麦频段，保留人声中频', () => {
    const sampleRate = 48000;
    const skip = Math.floor(sampleRate * 0.05);
    const rumble = suppressPlosives(tone(40, sampleRate, 0.4, 0.5), sampleRate);
    const voice = suppressPlosives(tone(800, sampleRate, 0.4, 0.5), sampleRate);
    expect(rms(rumble, skip)).toBeLessThan(0.05);
    expect(rms(voice, skip)).toBeGreaterThan(0.35);
  });

  it('默认截止频率用于抑制喷麦', () => {
    expect(DE_PLOSIVE_CUTOFF_HZ).toBe(100);
  });
});

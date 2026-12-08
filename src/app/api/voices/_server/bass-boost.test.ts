import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { encodePcmWav } from '@/app/workflow/_components/WorkflowDesigner/ConfigPanel/VoiceReadFields/wav';
import { boostWavBass } from './bass-boost';

function tone(
  frequency: number,
  sampleRate: number,
  seconds: number,
  amplitude: number,
): Float32Array {
  const count = Math.floor(sampleRate * seconds);
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * frequency * index) / sampleRate);
  }
  return samples;
}

function readSamples(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = (bytes.byteLength - 44) / 2;
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    samples[index] = view.getInt16(44 + index * 2, true) / 0x8000;
  }
  return samples;
}

function rms(samples: Float32Array, from: number): number {
  let sum = 0;
  let count = 0;
  for (let index = from; index < samples.length; index += 1) {
    const sample = samples[index] ?? 0;
    sum += sample * sample;
    count += 1;
  }
  return Math.sqrt(sum / count);
}

describe('boostWavBass', () => {
  it('抬低真正的低频，人声中段和高频大致不动', () => {
    const sampleRate = 24000;
    const low = encodePcmWav(tone(80, sampleRate, 0.4, 0.05), sampleRate);
    const body = encodePcmWav(tone(1000, sampleRate, 0.4, 0.05), sampleRate);
    const high = encodePcmWav(tone(6000, sampleRate, 0.4, 0.2), sampleRate);
    const boostedLow = boostWavBass(low);
    const boostedBody = boostWavBass(body);
    const boostedHigh = boostWavBass(high);

    expect(String.fromCharCode(...boostedLow.subarray(0, 4))).toBe('RIFF');
    expect(new DataView(boostedLow.buffer).getUint16(34, true)).toBe(16);
    const skip = Math.floor(sampleRate * 0.05);
    const lowRatio = rms(readSamples(boostedLow), skip) / rms(readSamples(low), skip);
    expect(lowRatio).toBeGreaterThan(4);
    expect(lowRatio).toBeLessThan(9);
    const bodyRatio = rms(readSamples(boostedBody), skip) / rms(readSamples(body), skip);
    expect(bodyRatio).toBeGreaterThan(0.85);
    expect(bodyRatio).toBeLessThan(1.4);
    const highRatio = rms(readSamples(boostedHigh), skip) / rms(readSamples(high), skip);
    expect(highRatio).toBeGreaterThan(0.9);
    expect(highRatio).toBeLessThan(1.1);
  });

  it('data 长度大于文件时仍然处理', () => {
    const sampleRate = 24000;
    const wav = encodePcmWav(tone(80, sampleRate, 0.2, 0.05), sampleRate);
    const patched = new Uint8Array(wav);
    const view = new DataView(patched.buffer);
    view.setUint32(4, 0x7fffffbf, true);
    view.setUint32(40, 0x7fffff9b, true);
    const boosted = boostWavBass(patched);
    const skip = Math.floor(sampleRate * 0.05);
    const ratio = rms(readSamples(boosted), skip) / rms(readSamples(wav), skip);
    expect(ratio).toBeGreaterThan(4);
    expect(ratio).toBeLessThan(9);
  });

  it('不是 16-bit PCM WAV 时原样返回', () => {
    const raw = new Uint8Array([1, 2, 3, 4]);
    expect(boostWavBass(raw)).toBe(raw);
  });
});

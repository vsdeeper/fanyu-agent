import { describe, expect, it } from 'vitest';
import { encodePcmWav } from './wav';

describe('encodePcmWav', () => {
  it('写出 16-bit 单声道 WAV 头', () => {
    const wav = encodePcmWav(new Float32Array([0, 1, -1]), 16000);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(wav.byteLength).toBe(44 + 6);
  });
});

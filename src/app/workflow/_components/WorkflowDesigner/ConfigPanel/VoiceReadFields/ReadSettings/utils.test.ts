import { describe, expect, it } from 'vitest';
import {
  formatSpeechPitch,
  formatSpeechRate,
  formatSpeechVolume,
  offsetToVolume,
  toStoredReadSettings,
  volumeToOffset,
} from './utils';

describe('朗读音量偏移', () => {
  it('50 显示成 0，向左为负，向右为正', () => {
    expect(volumeToOffset(50)).toBe(0);
    expect(volumeToOffset(0)).toBe(-50);
    expect(volumeToOffset(100)).toBe(50);
    expect(volumeToOffset(80)).toBe(30);
  });

  it('偏移写回接口音量后，0 仍是原音色', () => {
    expect(offsetToVolume(0)).toBe(50);
    expect(offsetToVolume(-50)).toBe(0);
    expect(offsetToVolume(20)).toBe(70);
  });
});

describe('toStoredReadSettings', () => {
  const formValues = {
    rate: 1.02,
    pitch: 0,
    volume: 0,
    style: 'default' as const,
    bassBoost: true,
    format: 'wav' as const,
    sampleRate: 44100 as const,
  };

  it('界面音量 0 写回接口音量 50', () => {
    expect(toStoredReadSettings(formValues).volume).toBe(50);
    expect(toStoredReadSettings({ ...formValues, volume: -12 }).volume).toBe(38);
  });

  it('输出不是 WAV 时写回关掉低音增强', () => {
    expect(toStoredReadSettings({ ...formValues, format: 'mp3' }).bassBoost).toBe(false);
    expect(toStoredReadSettings(formValues).bassBoost).toBe(true);
  });
});

describe('朗读滑块读数', () => {
  it('读数使用英文字符单位', () => {
    expect(formatSpeechRate(1)).toBe('1.00x');
    expect(formatSpeechRate(1.2)).toBe('1.20x');
    expect(formatSpeechRate(1.25)).toBe('1.25x');
    expect(formatSpeechPitch(-6)).toBe('-6st');
    expect(formatSpeechPitch(0)).toBe('0st');
    expect(formatSpeechVolume(0)).toBe('0dB');
    expect(formatSpeechVolume(-12)).toBe('-12dB');
  });
});

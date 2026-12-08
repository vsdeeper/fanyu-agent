import { DEFAULT_SPEECH_VOLUME } from '@/app/api/voices/_shared/constants';
import type {
  SpeechAudioFormat,
  SpeechSampleRate,
  SpeechStyleId,
} from '@/app/api/voices/_shared/types';
import { SPEECH_PITCH_UNIT, SPEECH_RATE_UNIT, SPEECH_VOLUME_UNIT } from './constants';

export type ReadSettingsValues = {
  rate: number;
  pitch: number;
  /** 节点上是接口音量。表单里同一字段存的是相对 0 的偏移。 */
  volume: number;
  style: SpeechStyleId;
  bassBoost: boolean;
  format: SpeechAudioFormat;
  sampleRate: SpeechSampleRate;
};

/** 滑块上要显示的数。表单还没挂上时用打开弹窗时的值。 */
export function shownNumber(current: number | undefined, fallback: number): number {
  return typeof current === 'number' && Number.isFinite(current) ? current : fallback;
}

/**
 * 节点存的是接口音量，50 表示原音色。
 * 界面以 0 为原点，向左减小、向右增大，所以先减掉 50。
 */
export function volumeToOffset(volume: number): number {
  return volume - DEFAULT_SPEECH_VOLUME;
}

/** 把界面上的音量偏移写回接口音量。0 回到 50，原音色大小不变。 */
export function offsetToVolume(offset: number): number {
  return offset + DEFAULT_SPEECH_VOLUME;
}

/**
 * 弹窗里的当前值收成节点上的朗读参数。
 * 表单音量是偏移，这里加回接口音量。输出不是 WAV 时关掉低音增强。
 */
export function toStoredReadSettings(values: ReadSettingsValues): ReadSettingsValues {
  const format = values.format;
  return {
    ...values,
    format,
    volume: offsetToVolume(values.volume),
    bassBoost: format === 'wav' && Boolean(values.bassBoost),
  };
}

/** 语速读数，单位是 x。固定两位小数，和滑块步长 0.01 一致。 */
export function formatSpeechRate(value: number): string {
  return `${value.toFixed(2)}${SPEECH_RATE_UNIT}`;
}

/** 音调读数，单位是半音 st。 */
export function formatSpeechPitch(value: number): string {
  return `${Math.round(value)}${SPEECH_PITCH_UNIT}`;
}

/** 音量读数，单位是 dB。0dB 是原音色，负数更小，正数更大。 */
export function formatSpeechVolume(offset: number): string {
  return `${Math.round(offset)}${SPEECH_VOLUME_UNIT}`;
}

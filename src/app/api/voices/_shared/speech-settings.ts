import {
  SPEECH_AUDIO_FORMATS,
  SPEECH_SAMPLE_RATES,
  SPEECH_STYLES,
  SPEECH_STYLE_IDS,
} from './constants';
import type { SpeechAudioFormat, SpeechSampleRate, SpeechStyleId } from './types';

/** 把节点上的半音换成合成接口的 pitch。-12 对应 0.5，0 对应 1，12 对应 2。 */
export function semitonesToSpeechPitch(semitones: number): number {
  return 2 ** (semitones / 12);
}

/** 风格对应的 instruction。默认风格不传指令，返回 undefined。 */
export function speechStyleInstruction(style: SpeechStyleId): string | undefined {
  const found = SPEECH_STYLES.find((item) => item.id === style);
  if (!found?.instruction) return undefined;
  return found.instruction;
}

/** 字符串是否是已登记的朗读风格。 */
export function isSpeechStyleId(value: string): value is SpeechStyleId {
  return (SPEECH_STYLE_IDS as readonly string[]).includes(value);
}

/** 字符串是否是开放的输出格式。 */
export function isSpeechAudioFormat(value: string): value is SpeechAudioFormat {
  return (SPEECH_AUDIO_FORMATS as readonly string[]).includes(value);
}

/** 数值是否是开放的采样率。 */
export function isSpeechSampleRate(value: number): value is SpeechSampleRate {
  return (SPEECH_SAMPLE_RATES as readonly number[]).includes(value);
}

/** 采样率在界面上的写法，例如 22050 显示为 22.05 kHz。 */
export function speechSampleRateLabel(rate: SpeechSampleRate): string {
  return `${rate / 1000} kHz`;
}

import {
  SPEECH_PITCH_MAX,
  SPEECH_PITCH_MIN,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';
import type { SpeechAudioFormat } from '@/app/api/voices/_shared/types';

export const READ_SETTINGS_LABEL = '朗读设置';

export const READ_SETTINGS_ACTION = '设置';

export const READ_SECTION_SPEECH = '朗读';

export const READ_SECTION_EFFECT = '效果';

export const READ_SECTION_OUTPUT = '音频输出';

export const SPEECH_RATE_REQUIRED_MESSAGE = '请填写语速';

export const SPEECH_RATE_RANGE_MESSAGE = `语速范围为 ${SPEECH_RATE_MIN} 到 ${SPEECH_RATE_MAX}`;

export const SPEECH_VOLUME_REQUIRED_MESSAGE = '请填写音量';

export const SPEECH_VOLUME_RANGE_MESSAGE = `音量范围为 ${SPEECH_VOLUME_MIN} 到 ${SPEECH_VOLUME_MAX}`;

export const SPEECH_PITCH_REQUIRED_MESSAGE = '请填写音调';

export const SPEECH_PITCH_RANGE_MESSAGE = `音调范围为 ${SPEECH_PITCH_MIN} 到 ${SPEECH_PITCH_MAX}`;

export const SPEECH_PITCH_TOOLTIP = '单位是半音';

export const SPEECH_STYLE_REQUIRED_MESSAGE = '请选择风格';

export const SPEECH_BASS_LABEL = '低音增强';

export const SPEECH_BASS_TOOLTIP = '只对 WAV 生效';

export const SPEECH_FORMAT_LABELS: Record<SpeechAudioFormat, string> = {
  mp3: 'MP3',
  wav: 'WAV',
};

export const SPEECH_FORMAT_REQUIRED_MESSAGE = '请选择输出格式';

export const SPEECH_SAMPLE_RATE_REQUIRED_MESSAGE = '请选择采样率';

export const SPEECH_SAMPLE_RATE_TOOLTIP = '越高越能保留高频，文件也越大';

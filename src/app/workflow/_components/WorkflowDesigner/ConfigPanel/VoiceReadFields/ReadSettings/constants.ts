import {
  DEFAULT_SPEECH_VOLUME,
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

export const READ_SETTINGS_AUDITION = '试听';

export const READ_SECTION_BASIC = '基础';

export const READ_SECTION_STYLE = '风格';

export const READ_SECTION_EFFECT = '效果';

export const READ_SECTION_OUTPUT = '音频输出';

export const SPEECH_RATE_REQUIRED_MESSAGE = '请填写语速';

export const SPEECH_RATE_RANGE_MESSAGE = `语速范围为 ${SPEECH_RATE_MIN} 到 ${SPEECH_RATE_MAX}`;

export const SPEECH_RATE_UNIT = 'x';

/** 界面音量。0 是原音色，左右相对接口音量 50 对称。 */
export const SPEECH_VOLUME_OFFSET_MIN = SPEECH_VOLUME_MIN - DEFAULT_SPEECH_VOLUME;

export const SPEECH_VOLUME_OFFSET_MAX = SPEECH_VOLUME_MAX - DEFAULT_SPEECH_VOLUME;

export const SPEECH_VOLUME_REQUIRED_MESSAGE = '请填写音量';

export const SPEECH_VOLUME_RANGE_MESSAGE = `音量范围为 ${SPEECH_VOLUME_OFFSET_MIN} 到 ${SPEECH_VOLUME_OFFSET_MAX}`;

/** 界面音量单位。数值仍是相对原音色的偏移，0dB 对应接口音量 50。 */
export const SPEECH_VOLUME_UNIT = 'dB';

export const SPEECH_VOLUME_TOOLTIP = '0dB 是原音色音量，向左减小，向右增大';

export const SPEECH_PITCH_REQUIRED_MESSAGE = '请填写音调';

export const SPEECH_PITCH_RANGE_MESSAGE = `音调范围为 ${SPEECH_PITCH_MIN} 到 ${SPEECH_PITCH_MAX}`;

export const SPEECH_PITCH_UNIT = 'st';

export const SPEECH_PITCH_TOOLTIP = '0st 是原调';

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

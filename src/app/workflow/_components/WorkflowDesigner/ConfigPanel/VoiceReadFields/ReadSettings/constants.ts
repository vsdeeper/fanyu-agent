import {
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';

export const READ_SETTINGS_LABEL = '朗读设置';

export const READ_SETTINGS_ACTION = '设置';

export const SPEECH_RATE_REQUIRED_MESSAGE = '请填写语速';

export const SPEECH_RATE_RANGE_MESSAGE = `语速范围为 ${SPEECH_RATE_MIN} 到 ${SPEECH_RATE_MAX}`;

export const SPEECH_VOLUME_REQUIRED_MESSAGE = '请填写音量';

export const SPEECH_VOLUME_RANGE_MESSAGE = `音量范围为 ${SPEECH_VOLUME_MIN} 到 ${SPEECH_VOLUME_MAX}`;

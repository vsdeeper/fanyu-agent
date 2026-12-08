/** 已接入声音复刻与合成的供应商。新增时在这里登记，并实现对应适配器。 */
export const SPEECH_PROVIDER_IDS = ['bailian'] as const;

export type SpeechProviderId = (typeof SPEECH_PROVIDER_IDS)[number];

/** 朗读风格。default 表示不向合成接口传 instruction。 */
export type SpeechStyleId =
  | 'default'
  | 'gentle'
  | 'steady'
  | 'lively'
  | 'announce'
  | 'confide'
  | 'narrative'
  | 'sincere'
  | 'melancholy';

/** 合成文件格式。接口还有 pcm、opus，产品只开放这两种。 */
export type SpeechAudioFormat = 'mp3' | 'wav';

/** 合成采样率。接口另有 12000 和 48000，产品不开放；32000 不在允许列表里。 */
export type SpeechSampleRate = 8000 | 16000 | 22050 | 24000 | 44100;

/** 字符串是否是已登记的声音供应商。 */
export function isSpeechProviderId(value: string): value is SpeechProviderId {
  return (SPEECH_PROVIDER_IDS as readonly string[]).includes(value);
}

export type SpeechModelOption = {
  id: string;
  label: string;
};

/** 选中了某个音色的工作流。 */
export type SpeechVoiceWorkflow = {
  id: string;
  name: string;
};

/** 设置试听返回的 WAV，base64 不含 data URI 前缀。不写入音色库。 */
export type SpeechAudition = {
  audio: string;
};

export type SpeechVoice = {
  id: string;
  provider: SpeechProviderId;
  modelId: string;
  name: string;
  voiceId: string;
  /** 已生成过试听时的本地音频地址。 */
  previewUrl: string | null;
  createdAt: string;
  /** 声音朗读选中了这个音色的工作流。同一条只出现一次。 */
  workflows: SpeechVoiceWorkflow[];
};

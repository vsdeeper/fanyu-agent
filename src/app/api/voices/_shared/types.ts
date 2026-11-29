/** 已接入声音复刻与合成的供应商。新增时在这里登记，并实现对应适配器。 */
export const SPEECH_PROVIDER_IDS = ['bailian'] as const;

export type SpeechProviderId = (typeof SPEECH_PROVIDER_IDS)[number];

/** 字符串是否是已登记的声音供应商。 */
export function isSpeechProviderId(value: string): value is SpeechProviderId {
  return (SPEECH_PROVIDER_IDS as readonly string[]).includes(value);
}

export type SpeechModelOption = {
  id: string;
  label: string;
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
  /** 已被任意工作流的声音朗读节点选中。 */
  used: boolean;
};

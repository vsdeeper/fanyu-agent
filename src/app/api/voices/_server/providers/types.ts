import type { SpeechAudioFormat, SpeechProviderId } from '@/app/api/voices/_shared/types';
import type { ProviderCredential } from '@/lib/model/types';

export type SpeechCredential = Pick<ProviderCredential, 'apiKey' | 'baseUrl'>;

/** 工作流、弹框和音色表只依赖这三个动作。各供应商的路径留在自己的目录。 */
export type SpeechProvider = {
  id: SpeechProviderId;
  /** 用一段参考音频复刻音色，返回供应商侧的 voice id。 */
  createVoice(args: {
    credential: SpeechCredential;
    modelId: string;
    /** data URI，浏览器已转成 16-bit WAV。 */
    audio: string;
  }): Promise<string>;
  /** 从供应商账号删掉音色。失败时不要删本地记录。 */
  deleteVoice(args: { credential: SpeechCredential; voiceId: string }): Promise<void>;
  /** 非流式合成，返回音频字节。调用方负责立刻落盘。 */
  synthesize(args: {
    credential: SpeechCredential;
    modelId: string;
    voiceId: string;
    text: string;
    rate: number;
    volume: number;
    /** 接口 pitch。1 是原调，由半音换算后传入。 */
    pitch: number;
    /** 有值时写入 input.instruction。 */
    instruction?: string;
    /** 正文含 SSML 停顿时为 true，写入 input.enable_ssml。 */
    enableSsml?: boolean;
    format: SpeechAudioFormat;
    sampleRate: number;
  }): Promise<Uint8Array>;
};

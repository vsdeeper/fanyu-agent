import type { ImageQualityValue, ImageSizeValue } from '@/lib/model/image-values';

export type { ImageQualityValue, ImageSizeValue };

export type ProviderKind = 'deepseek' | 'ark' | 'zhipu' | 'laozhang' | 'apiyi' | 'bailian';
export type ProviderCapability = 'chat' | 'generate' | 'edit' | 'speech';
export type ChatProviderId = 'deepseek' | 'ark' | 'zhipu';
/** 可出现在生图/改图设置里的供应商 */
export type ImageSettingsProvider = 'laozhang' | 'ark' | 'apiyi';

/** 生图/改图模型按供应商（须与 images registry / image-spec 同步） */
export type ImageModelOption = {
  id: string;
  label: string;
  /** 该模型可用尺寸档位，须与 image-spec size.presets 一致 */
  sizePresets: readonly ImageSizeValue[];
  /** 缺省尺寸，须与 image-spec size.default 一致 */
  defaultSize: ImageSizeValue;
  /** 是否支持上游 quality 档位（目前仅 GPT Image 系列） */
  supportsQuality?: boolean;
  /** 该模型可用 quality 子集；缺省=全量 IMAGE_QUALITY_VALUES */
  qualityPresets?: readonly ImageQualityValue[];
  /**
   * 缺省 quality。官转按 token，未指定时用 high，避免落到全局 xhigh。
   * 不填则仍用全局缺省（VIP 为 xhigh）。
   */
  defaultQuality?: ImageQualityValue;
};

export type ProviderCredential = {
  provider: ProviderKind;
  apiKey: string;
  baseUrl: string;
};

export type ChatModelsConfig = {
  modelPro: string;
  modelLite: string;
  modelMini: string;
};

export type ImageCapabilityConfig = {
  provider: ImageSettingsProvider;
  modelId: string;
  /** 尺寸档位；旧设置缺省时由解析回填模型默认 */
  size: ImageSizeValue;
  /** 仅 supportsQuality 的模型有值；不支持时省略 */
  quality?: ImageQualityValue;
};

/** 对话设置：这一轮用哪个供应商、哪档模型。不含凭据。 */
export type ChatSettings = {
  chatProvider: ChatProviderId;
  chatModels: ChatModelsConfig;
  reasoningEffort?: string;
  generateImage: ImageCapabilityConfig;
  editImage: ImageCapabilityConfig;
};

/**
 * 一次模型调用要带上的运行时配置。
 * JSON 仍是扁平对象：应用配置里的供应商凭据，加上对话设置。
 * 高德 Key 和本机目录不进这条链路。
 */
export type ModelRuntimeSettings = ChatSettings & {
  providerConfigs: ProviderCredential[];
};

export type ParseProviderConfigsResult =
  { ok: true; providerConfigs: ProviderCredential[] } | { ok: false; message: string };

export type ParseModelRuntimeResult =
  { ok: true; settings: ModelRuntimeSettings } | { ok: false; message: string };

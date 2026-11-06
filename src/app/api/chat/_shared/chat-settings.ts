/** 供应商、对话设置与模型运行配置的共用契约（Client + Server）。 */

export type ProviderKind = 'deepseek' | 'ark' | 'zhipu' | 'laozhang' | 'apiyi';
export type ProviderCapability = 'chat' | 'generate' | 'edit';
export type ChatProviderId = 'deepseek' | 'ark' | 'zhipu';
/** 可出现在生图/改图设置里的供应商 */
export type ImageSettingsProvider = 'laozhang' | 'ark' | 'apiyi';

export const PROVIDER_KINDS: ProviderKind[] = ['deepseek', 'ark', 'zhipu', 'laozhang', 'apiyi'];

export const PROVIDER_LABELS: Record<ProviderKind, string> = {
  deepseek: 'DeepSeek',
  ark: '方舟 Ark',
  zhipu: '智谱',
  laozhang: '老张',
  apiyi: 'API易',
};

/** 各供应商已接入能力（非用户勾选） */
export const PROVIDER_CAPABILITIES: Record<ProviderKind, readonly ProviderCapability[]> = {
  deepseek: ['chat'],
  ark: ['chat', 'generate', 'edit'],
  zhipu: ['chat'],
  laozhang: ['generate', 'edit'],
  apiyi: ['generate', 'edit'],
};

export const CHAT_PROVIDER_IDS: ChatProviderId[] = ['deepseek', 'ark', 'zhipu'];

/**
 * DeepSeek Responses API 的 reasoning.effort。
 * none 关闭思考；强度只有 low / high / max。
 * 勿改回 OpenAI SDK 的 minimal / medium / xhigh。
 */
export const DEEPSEEK_REASONING_EFFORTS = ['none', 'low', 'high', 'max'] as const;

export type DeepseekReasoningEffort = (typeof DEEPSEEK_REASONING_EFFORTS)[number];

/** 未填写，或本地仍存着 OpenAI 旧档位时的出站档。 */
export const DEFAULT_DEEPSEEK_REASONING_EFFORT: DeepseekReasoningEffort = 'high';

/** 曾按 OpenAI SDK 枚举写入本地设置、Responses API 不收的档位。 */
const LEGACY_DEEPSEEK_REASONING_EFFORTS = new Set(['minimal', 'medium', 'xhigh']);

export const ZHIPU_REASONING_EFFORTS = ['low', 'high', 'max'] as const;
export type ZhipuReasoningEffort = (typeof ZHIPU_REASONING_EFFORTS)[number];

/** 生图/改图质量档位（与 images IMAGE_QUALITY_VALUES 对齐；仅 supportsQuality 模型使用） */
export const IMAGE_QUALITY_VALUES = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ImageQualityValue = (typeof IMAGE_QUALITY_VALUES)[number];
/** 支持 quality 的模型缺省档；旧本地设置无该字段时回填 */
export const DEFAULT_IMAGE_QUALITY: ImageQualityValue = 'xhigh';

/** 生图/改图尺寸档位（与 image-spec size.presets 对齐；设置只存档位，不存自定义像素） */
export const IMAGE_SIZE_VALUES = ['1K', '2K', '4K'] as const;
export type ImageSizeValue = (typeof IMAGE_SIZE_VALUES)[number];
/** 多数模型缺省档；旧本地设置无 size 时按模型预设回填，本值只作未登记时的兜底 */
export const DEFAULT_IMAGE_SIZE: ImageSizeValue = '2K';

/** GPT Image / Gemini Flash 共用的 1K–4K 档位，默认 2K。 */
const SIZE_1K_TO_4K = {
  sizePresets: ['1K', '2K', '4K'] as const,
  defaultSize: '2K' as const,
};

/** Seedream 不支持 1K。 */
const SIZE_2K_TO_4K = {
  sizePresets: ['2K', '4K'] as const,
  defaultSize: '2K' as const,
};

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
   * 不填则仍用 DEFAULT_IMAGE_QUALITY（VIP 为 xhigh）。
   */
  defaultQuality?: ImageQualityValue;
};

/** 老张与 API易共用的 GPT Image 2.5。官转缺省 high，官逆 VIP 缺省 xhigh。 */
const GPT_IMAGE_2_5_MODEL_OPTIONS: ImageModelOption[] = [
  {
    id: 'gpt-image-2.5-flare',
    label: 'GPT Image 2.5 Flare（官转）',
    ...SIZE_1K_TO_4K,
    supportsQuality: true,
    defaultQuality: 'high',
  },
  {
    id: 'gpt-image-2.5-sunburst',
    label: 'GPT Image 2.5 Sunburst（官转）',
    ...SIZE_1K_TO_4K,
    supportsQuality: true,
    defaultQuality: 'high',
  },
  {
    id: 'gpt-image-2.5-flare-vip',
    label: 'GPT Image 2.5 Flare VIP（官逆）',
    ...SIZE_1K_TO_4K,
    supportsQuality: true,
  },
  {
    id: 'gpt-image-2.5-sunburst-vip',
    label: 'GPT Image 2.5 Sunburst VIP（官逆）',
    ...SIZE_1K_TO_4K,
    supportsQuality: true,
  },
];

/** 已下线模型 → 生图/改图回落。整份拒绝会让本地设置 hydrate 失败。 */
const RETIRED_IMAGE_MODEL_FALLBACK: Record<string, Record<'generate' | 'edit', string>> = {
  'gpt-image-2-vip': {
    generate: 'gpt-image-2.5-flare-vip',
    edit: 'gpt-image-2.5-sunburst-vip',
  },
};

export const IMAGE_MODELS_BY_PROVIDER: Record<ImageSettingsProvider, ImageModelOption[]> = {
  laozhang: [
    ...GPT_IMAGE_2_5_MODEL_OPTIONS,
    // 仅老张网页版，勿并进上面的共用列表（API易没有该 id）。
    {
      id: 'gpt-image-2.5-web',
      label: 'GPT Image 2.5 网页版',
      ...SIZE_1K_TO_4K,
      supportsQuality: true,
    },
    { id: 'gemini-3.1-flash-image', label: 'Gemini Flash Image', ...SIZE_1K_TO_4K },
    {
      id: 'gemini-3.1-flash-lite-image',
      label: 'Gemini Flash Lite Image',
      sizePresets: ['1K'],
      defaultSize: '1K',
    },
  ],
  apiyi: [...GPT_IMAGE_2_5_MODEL_OPTIONS],
  ark: [
    { id: 'doubao-seedream-4-5-251128', label: 'Seedream 4.5', ...SIZE_2K_TO_4K },
    { id: 'doubao-seedream-5-0-lite-260128', label: 'Seedream 5.0 Lite', ...SIZE_2K_TO_4K },
  ],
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

/** 从运行时配置里取出对话设置，丢掉供应商凭据。 */
export function toChatSettings(runtime: ModelRuntimeSettings): ChatSettings {
  return {
    chatProvider: runtime.chatProvider,
    chatModels: runtime.chatModels,
    ...(runtime.reasoningEffort ? { reasoningEffort: runtime.reasoningEffort } : {}),
    generateImage: runtime.generateImage,
    editImage: runtime.editImage,
  };
}

/** 按模型 id 查找生图选项 */
export function findImageModelOption(modelId: string): ImageModelOption | undefined {
  for (const list of Object.values(IMAGE_MODELS_BY_PROVIDER)) {
    const hit = list.find((item) => item.id === modelId);
    if (hit) return hit;
  }
  return undefined;
}

/** 该生图/改图模型是否支持 quality 档位 */
export function imageModelSupportsQuality(modelId: string): boolean {
  return Boolean(findImageModelOption(modelId)?.supportsQuality);
}

/** 模型可用 quality 档位；不支持时返回空数组 */
export function imageModelQualityPresets(modelId: string): readonly ImageQualityValue[] {
  const option = findImageModelOption(modelId);
  if (!option?.supportsQuality) return [];
  return option.qualityPresets ?? IMAGE_QUALITY_VALUES;
}

/**
 * 模型缺省 quality：选项上的 defaultQuality 优先（官转为 high）；
 * 未声明时以 DEFAULT_IMAGE_QUALITY 为基准，不在档位内再回落 high。
 */
export function defaultImageQualityForModel(modelId: string): ImageQualityValue {
  const option = findImageModelOption(modelId);
  const presets = imageModelQualityPresets(modelId);
  if (option?.defaultQuality && presets.includes(option.defaultQuality)) {
    return option.defaultQuality;
  }
  if (presets.includes(DEFAULT_IMAGE_QUALITY)) return DEFAULT_IMAGE_QUALITY;
  if (presets.includes('high')) return 'high';
  return presets[0] ?? DEFAULT_IMAGE_QUALITY;
}

/** 模型可用尺寸档位；未登记时返回空数组 */
export function imageModelSizePresets(modelId: string): readonly ImageSizeValue[] {
  return findImageModelOption(modelId)?.sizePresets ?? [];
}

/** 模型缺省尺寸：选项上的 defaultSize 优先，否则回落 2K 或该模型第一档 */
export function defaultImageSizeForModel(modelId: string): ImageSizeValue {
  const option = findImageModelOption(modelId);
  const presets = imageModelSizePresets(modelId);
  if (option?.defaultSize && presets.includes(option.defaultSize)) {
    return option.defaultSize;
  }
  if (presets.includes(DEFAULT_IMAGE_SIZE)) return DEFAULT_IMAGE_SIZE;
  return presets[0] ?? DEFAULT_IMAGE_SIZE;
}

export function providerHasCapability(kind: ProviderKind, capability: ProviderCapability): boolean {
  return PROVIDER_CAPABILITIES[kind].includes(capability);
}

export function filterProvidersByCapability(
  configs: readonly ProviderCredential[],
  capability: ProviderCapability,
): ProviderCredential[] {
  const seen = new Set<ProviderKind>();
  const out: ProviderCredential[] = [];
  for (const item of configs) {
    if (seen.has(item.provider)) continue;
    if (!providerHasCapability(item.provider, capability)) continue;
    seen.add(item.provider);
    out.push(item);
  }
  return out;
}

export function findCredential(
  configs: readonly ProviderCredential[],
  kind: ProviderKind,
): ProviderCredential | undefined {
  return configs.find((item) => item.provider === kind);
}

function isProviderKind(value: unknown): value is ProviderKind {
  return typeof value === 'string' && (PROVIDER_KINDS as string[]).includes(value);
}

function isChatProviderId(value: unknown): value is ChatProviderId {
  return typeof value === 'string' && (CHAT_PROVIDER_IDS as string[]).includes(value);
}

function isImageProvider(value: unknown): value is ImageSettingsProvider {
  return value === 'laozhang' || value === 'ark' || value === 'apiyi';
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export type ParseProviderConfigsResult =
  { ok: true; providerConfigs: ProviderCredential[] } | { ok: false; message: string };

export type ParseModelRuntimeResult =
  { ok: true; settings: ModelRuntimeSettings } | { ok: false; message: string };

/**
 * 校验供应商凭据列表。空数组合法（应用配置可以先清空）。
 * 同名供应商只保留第一条，与模型运行配置的解析一致。
 */
export function parseProviderConfigs(raw: unknown): ParseProviderConfigsResult {
  if (raw == null) return { ok: true, providerConfigs: [] };
  if (!Array.isArray(raw)) return { ok: false, message: '供应商配置无效' };

  const providerConfigs: ProviderCredential[] = [];
  const seen = new Set<ProviderKind>();
  for (const row of raw) {
    if (!row || typeof row !== 'object') {
      return { ok: false, message: '供应商配置无效' };
    }
    const record = row as Record<string, unknown>;
    if (!isProviderKind(record.provider)) {
      return { ok: false, message: '未知供应商' };
    }
    const apiKey = nonEmptyString(record.apiKey);
    const baseUrl = nonEmptyString(record.baseUrl);
    if (!apiKey || !baseUrl) {
      return {
        ok: false,
        message: `${PROVIDER_LABELS[record.provider]} 的密钥与 Base URL 不能为空`,
      };
    }
    if (seen.has(record.provider)) continue;
    seen.add(record.provider);
    providerConfigs.push({ provider: record.provider, apiKey, baseUrl });
  }
  return { ok: true, providerConfigs };
}

/** 校验并规范化模型运行配置；失败返回中文可读原因。 */
export function parseModelRuntimeSettings(raw: unknown): ParseModelRuntimeResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: '缺少模型配置' };
  }
  const body = raw as Record<string, unknown>;

  const parsedProviders = parseProviderConfigs(body.providerConfigs);
  if (!parsedProviders.ok) return parsedProviders;
  if (parsedProviders.providerConfigs.length === 0) {
    return { ok: false, message: '请至少配置一个供应商' };
  }
  const providerConfigs = parsedProviders.providerConfigs;

  if (!isChatProviderId(body.chatProvider)) {
    return { ok: false, message: '请选择对话供应商' };
  }
  if (!providerHasCapability(body.chatProvider, 'chat')) {
    return { ok: false, message: '所选供应商不支持对话' };
  }
  if (!findCredential(providerConfigs, body.chatProvider)) {
    return { ok: false, message: '对话供应商未在应用配置中填写' };
  }

  const chatModelsRaw =
    body.chatModels && typeof body.chatModels === 'object'
      ? (body.chatModels as Record<string, unknown>)
      : null;
  const modelPro = chatModelsRaw ? nonEmptyString(chatModelsRaw.modelPro) : null;
  const modelLite = chatModelsRaw ? nonEmptyString(chatModelsRaw.modelLite) : null;
  const modelMini = chatModelsRaw ? nonEmptyString(chatModelsRaw.modelMini) : null;
  if (!modelPro || !modelLite || !modelMini) {
    return { ok: false, message: '请填写对话三档模型' };
  }

  let reasoningEffort: string | undefined;
  if (body.reasoningEffort != null && body.reasoningEffort !== '') {
    if (typeof body.reasoningEffort !== 'string') {
      return { ok: false, message: '思考强度无效' };
    }
    const effort = body.reasoningEffort.trim();
    if (body.chatProvider === 'deepseek') {
      if ((DEEPSEEK_REASONING_EFFORTS as readonly string[]).includes(effort)) {
        reasoningEffort = effort;
      } else if (LEGACY_DEEPSEEK_REASONING_EFFORTS.has(effort)) {
        // 旧设置按 OpenAI 枚举存过 minimal/medium/xhigh；整份拒绝会让 hydrate 丢掉全部对话设置
        reasoningEffort = DEFAULT_DEEPSEEK_REASONING_EFFORT;
      } else {
        return { ok: false, message: 'DeepSeek 思考强度无效' };
      }
    } else if (body.chatProvider === 'zhipu') {
      if (!(ZHIPU_REASONING_EFFORTS as readonly string[]).includes(effort)) {
        return { ok: false, message: '智谱思考强度无效' };
      }
      reasoningEffort = effort;
    } else {
      reasoningEffort = effort;
    }
  }

  const generateImage = parseImageCapability(body.generateImage, 'generate', providerConfigs);
  if (!generateImage.ok) return generateImage;
  const editImage = parseImageCapability(body.editImage, 'edit', providerConfigs);
  if (!editImage.ok) return editImage;

  return {
    ok: true,
    settings: {
      providerConfigs,
      chatProvider: body.chatProvider,
      chatModels: { modelPro, modelLite, modelMini },
      ...(reasoningEffort ? { reasoningEffort } : {}),
      generateImage: generateImage.value,
      editImage: editImage.value,
    },
  };
}

function parseImageCapability(
  raw: unknown,
  capability: 'generate' | 'edit',
  configs: ProviderCredential[],
): { ok: true; value: ImageCapabilityConfig } | { ok: false; message: string } {
  const label = capability === 'generate' ? '生图' : '改图';
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: `请配置${label}` };
  }
  const record = raw as Record<string, unknown>;
  if (!isImageProvider(record.provider)) {
    return { ok: false, message: `${label}供应商无效` };
  }
  if (!providerHasCapability(record.provider, capability)) {
    return { ok: false, message: `所选供应商不支持${label}` };
  }
  if (!findCredential(configs, record.provider)) {
    return { ok: false, message: `${label}供应商未在应用配置中填写` };
  }
  const requestedModelId = nonEmptyString(record.modelId);
  if (!requestedModelId) {
    return { ok: false, message: `请填写${label}模型` };
  }
  const modelId = RETIRED_IMAGE_MODEL_FALLBACK[requestedModelId]?.[capability] ?? requestedModelId;
  const allowed = IMAGE_MODELS_BY_PROVIDER[record.provider].some((item) => item.id === modelId);
  if (!allowed) {
    return { ok: false, message: `${label}模型与供应商不匹配` };
  }
  const size = parseImageSize(record.size, modelId, label);
  if (!size.ok) return size;

  // 不支持 quality 的模型：忽略传入值，不写入 settings
  if (!imageModelSupportsQuality(modelId)) {
    return { ok: true, value: { provider: record.provider, modelId, size: size.value } };
  }
  const presets = imageModelQualityPresets(modelId);
  let quality = defaultImageQualityForModel(modelId);
  if (record.quality != null && record.quality !== '') {
    if (typeof record.quality !== 'string') {
      return { ok: false, message: `${label}质量档位无效` };
    }
    // 全局未知档位拒绝；已知但不在该模型子集内则回落模型默认（如 Image 2 + xhigh → high）
    if (!(IMAGE_QUALITY_VALUES as readonly string[]).includes(record.quality)) {
      return { ok: false, message: `${label}质量档位无效` };
    }
    if (presets.includes(record.quality as ImageQualityValue)) {
      quality = record.quality as ImageQualityValue;
    }
  }
  return { ok: true, value: { provider: record.provider, modelId, size: size.value, quality } };
}

/**
 * 解析尺寸档位：缺省回填模型默认；全局未知值拒绝；
 * 合法但不在该模型子集内则回落模型默认（如 Seedream + 1K → 2K）。
 */
function parseImageSize(
  raw: unknown,
  modelId: string,
  label: string,
): { ok: true; value: ImageSizeValue } | { ok: false; message: string } {
  const presets = imageModelSizePresets(modelId);
  let size = defaultImageSizeForModel(modelId);
  if (raw != null && raw !== '') {
    if (typeof raw !== 'string' || !(IMAGE_SIZE_VALUES as readonly string[]).includes(raw)) {
      return { ok: false, message: `${label}尺寸档位无效` };
    }
    if (presets.includes(raw as ImageSizeValue)) {
      size = raw as ImageSizeValue;
    }
  }
  return { ok: true, value: size };
}

import {
  CHAT_PROVIDER_IDS,
  DEFAULT_DEEPSEEK_REASONING_EFFORT,
  DEFAULT_IMAGE_QUALITY,
  DEFAULT_IMAGE_SIZE,
  DEEPSEEK_REASONING_EFFORTS,
  IMAGE_MODELS_BY_PROVIDER,
  IMAGE_QUALITY_VALUES,
  IMAGE_SIZE_VALUES,
  LEGACY_DEEPSEEK_REASONING_EFFORTS,
  PROVIDER_CAPABILITIES,
  PROVIDER_KINDS,
  PROVIDER_LABELS,
  RETIRED_IMAGE_MODEL_FALLBACK,
  ZHIPU_REASONING_EFFORTS,
} from '@/lib/model/constants';
import type {
  ChatProviderId,
  ChatSettings,
  ImageCapabilityConfig,
  ImageModelOption,
  ImageQualityValue,
  ImageSettingsProvider,
  ImageSizeValue,
  ModelRuntimeSettings,
  ParseModelRuntimeResult,
  ParseProviderConfigsResult,
  ProviderCapability,
  ProviderCredential,
  ProviderKind,
} from '@/lib/model/types';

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
  return typeof value === 'string' && (CHAT_PROVIDER_IDS as readonly string[]).includes(value);
}

function isImageProvider(value: unknown): value is ImageSettingsProvider {
  return value === 'laozhang' || value === 'ark' || value === 'apiyi';
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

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

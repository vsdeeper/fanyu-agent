import {
  CHAT_PROVIDER_IDS,
  DEEPSEEK_REASONING_EFFORTS,
  DEFAULT_DEEPSEEK_REASONING_EFFORT,
  IMAGE_MODELS_BY_PROVIDER,
  IMAGE_QUALITY_VALUES,
  IMAGE_SIZE_VALUES,
  PROVIDER_KINDS,
  PROVIDER_LABELS,
  ZHIPU_REASONING_EFFORTS,
  defaultImageQualityForModel,
  defaultImageSizeForModel,
  findCredential,
  imageModelQualityPresets,
  imageModelSizePresets,
  imageModelSupportsQuality,
  providerHasCapability,
  type ChatProviderId,
  type ImageCapabilityConfig,
  type ImageQualityValue,
  type ImageSettingsProvider,
  type ImageSizeValue,
  type ProviderCredential,
  type ProviderKind,
} from '@/app/api/chat/_shared/chat-settings';

import {
  EMPTY_PROVIDERS_COPY,
  EMPTY_PROVIDERS_PASTE,
  INVALID_JSON,
  INVALID_SHAPE,
  PASTE_EMPTY,
  SECTION_LABEL,
  sectionMismatch,
} from './constants';
import type { ChatClipboardValue, SettingsClipboardData, SettingsClipboardSection } from './types';

/** 剪贴板信封。分块标记用来拒绝把「对话」贴进「生图」。 */
const CLIPBOARD_KIND = 'fanyu-chat-settings';

/**
 * 与 chat-settings 里的旧档位一致。复制时回落 high，避免把 Responses API 不收的值带出去。
 */
const LEGACY_DEEPSEEK_REASONING_EFFORTS = new Set(['minimal', 'medium', 'xhigh']);

const IMAGE_SECTIONS = new Set<SettingsClipboardSection>(['generate', 'edit']);

type Intent = 'copy' | 'paste';

export type SerializeSettingsSectionResult =
  { ok: true; text: string } | { ok: false; message: string };

type ParseSettingsSectionResult<S extends SettingsClipboardSection> =
  { ok: true; section: S; value: SettingsClipboardData[S] } | { ok: false; message: string };

/**
 * 把当前这一块规范成可粘贴的 JSON。
 * 缩进两格：贴出去之前多半要先看一眼，紧凑单行没法读。
 */
export function serializeSettingsSection(
  section: SettingsClipboardSection,
  raw: unknown,
): SerializeSettingsSectionResult {
  if (section === 'providers') {
    const rows = readProviderRows(raw, 'copy');
    if (!rows.ok) return rows;
    return {
      ok: true,
      text: JSON.stringify({ kind: CLIPBOARD_KIND, section, data: rows.value }, null, 2),
    };
  }
  const normalized = normalizeSection(section, raw);
  if (!normalized.ok) return normalized;
  return {
    ok: true,
    text: JSON.stringify({ kind: CLIPBOARD_KIND, section, data: normalized.value }, null, 2),
  };
}

/**
 * 校验剪贴板文本是否能贴进目标分块。
 * 生图与改图结构相同，可以互相贴；贴进去时按目标分块重算模型是否可用。
 * providerConfigs 是粘贴目标页已经填好的供应商，用来确认对话/生图/改图引用的凭据还在。
 */
export function parseSettingsSectionPayload<S extends SettingsClipboardSection>(
  text: string,
  target: S,
  providerConfigs: readonly ProviderCredential[],
): ParseSettingsSectionResult<S> {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, message: PASTE_EMPTY };

  let raw: unknown;
  try {
    raw = JSON.parse(trimmed);
  } catch {
    return { ok: false, message: INVALID_JSON };
  }
  if (!isRecord(raw) || raw.kind !== CLIPBOARD_KIND || !('data' in raw)) {
    return { ok: false, message: INVALID_SHAPE };
  }
  if (!isSection(raw.section)) return { ok: false, message: INVALID_SHAPE };
  if (!sectionsCompatible(raw.section, target)) {
    return {
      ok: false,
      message: sectionMismatch(SECTION_LABEL[raw.section], SECTION_LABEL[target]),
    };
  }

  // 分块和数据是成对校验的；泛型参数收不窄，这里把配对结果交回调用方。
  return normalizeForPaste(target, raw.data, providerConfigs) as ParseSettingsSectionResult<S>;
}

function sectionsCompatible(source: SettingsClipboardSection, target: SettingsClipboardSection) {
  if (source === target) return true;
  return IMAGE_SECTIONS.has(source) && IMAGE_SECTIONS.has(target);
}

function normalizeForPaste(
  target: SettingsClipboardSection,
  raw: unknown,
  providerConfigs: readonly ProviderCredential[],
):
  | { ok: true; section: 'providers'; value: ProviderCredential[] }
  | { ok: true; section: 'chat'; value: ChatClipboardValue }
  | { ok: true; section: 'generate' | 'edit'; value: ImageCapabilityConfig }
  | { ok: false; message: string } {
  if (target === 'providers') {
    const rows = readProviderRows(raw, 'paste');
    if (!rows.ok) return rows;
    return {
      ok: true,
      section: 'providers',
      value: attachLocalApiKeys(rows.value, providerConfigs),
    };
  }
  if (target === 'chat') {
    const normalized = normalizeChat(raw, providerConfigs);
    if (!normalized.ok) return normalized;
    return { ok: true, section: 'chat', value: normalized.value };
  }
  const normalized = normalizeImage(target, raw, providerConfigs);
  if (!normalized.ok) return normalized;
  return { ok: true, section: target, value: normalized.value };
}

function normalizeSection(
  section: Exclude<SettingsClipboardSection, 'providers'>,
  raw: unknown,
):
  | { ok: true; value: SettingsClipboardData[SettingsClipboardSection] }
  | { ok: false; message: string } {
  if (section === 'chat') return normalizeChat(raw, undefined);
  return normalizeImage(section, raw, undefined);
}

type ProviderClipboardRow = { provider: ProviderKind; baseUrl: string };

/**
 * 供应商块只保留供应商和 Base URL。
 * 不读、不写 apiKey：复制不会把密钥放进剪贴板，粘贴也不采用剪贴板里自带的密钥。
 */
function readProviderRows(
  raw: unknown,
  intent: Intent,
): { ok: true; value: ProviderClipboardRow[] } | { ok: false; message: string } {
  if (raw == null || (Array.isArray(raw) && raw.length === 0)) {
    return {
      ok: false,
      message: intent === 'copy' ? EMPTY_PROVIDERS_COPY : EMPTY_PROVIDERS_PASTE,
    };
  }
  if (!Array.isArray(raw)) return { ok: false, message: '供应商配置无效' };

  const value: ProviderClipboardRow[] = [];
  const seen = new Set<ProviderKind>();
  for (const row of raw) {
    if (!isRecord(row)) return { ok: false, message: '供应商配置无效' };
    if (!isProviderKind(row.provider)) {
      return { ok: false, message: row.provider == null ? '请选择供应商' : '未知供应商' };
    }
    const baseUrl = nonEmptyString(row.baseUrl);
    if (!baseUrl) {
      return { ok: false, message: `${PROVIDER_LABELS[row.provider]} 的 Base URL 不能为空` };
    }
    if (seen.has(row.provider)) return { ok: false, message: '供应商不能重复' };
    seen.add(row.provider);
    value.push({ provider: row.provider, baseUrl });
  }
  return { ok: true, value };
}

/** 同一供应商沿用目标页已有的 Key；目标页没有的留空，等用户填写。 */
function attachLocalApiKeys(
  rows: readonly ProviderClipboardRow[],
  existing: readonly ProviderCredential[],
): ProviderCredential[] {
  return rows.map((row) => ({
    provider: row.provider,
    baseUrl: row.baseUrl,
    apiKey: nonEmptyString(findCredential(existing, row.provider)?.apiKey) ?? '',
  }));
}

/**
 * 对话块：供应商、三档模型，以及 DeepSeek / 智谱的思考强度。
 * 方舟没有思考强度，带进来的字段直接丢掉。
 * 仅粘贴时要求目标页已经配置了这个对话供应商。
 */
function normalizeChat(
  raw: unknown,
  providerConfigs: readonly ProviderCredential[] | undefined,
): { ok: true; value: ChatClipboardValue } | { ok: false; message: string } {
  if (!isRecord(raw)) return { ok: false, message: '对话配置无效' };
  if (!isChatProviderId(raw.chatProvider)) {
    return { ok: false, message: '请选择对话供应商' };
  }
  if (!providerHasCapability(raw.chatProvider, 'chat')) {
    return { ok: false, message: '所选供应商不支持对话' };
  }
  if (providerConfigs && !findCredential(providerConfigs, raw.chatProvider)) {
    return { ok: false, message: '对话供应商未在上方配置' };
  }

  const modelsRaw = isRecord(raw.chatModels) ? raw.chatModels : null;
  const modelPro = modelsRaw ? nonEmptyString(modelsRaw.modelPro) : null;
  const modelLite = modelsRaw ? nonEmptyString(modelsRaw.modelLite) : null;
  const modelMini = modelsRaw ? nonEmptyString(modelsRaw.modelMini) : null;
  if (!modelPro || !modelLite || !modelMini) {
    return { ok: false, message: '请填写对话三档模型' };
  }

  const reasoning = normalizeReasoning(raw.chatProvider, raw.reasoningEffort);
  if (!reasoning.ok) return reasoning;

  return {
    ok: true,
    value: {
      chatProvider: raw.chatProvider,
      chatModels: { modelPro, modelLite, modelMini },
      ...(reasoning.value ? { reasoningEffort: reasoning.value } : {}),
    },
  };
}

/** 生图 / 改图块。不支持质量的模型不写出 quality，避免贴回去又被保存逻辑丢掉。 */
function normalizeImage(
  section: 'generate' | 'edit',
  raw: unknown,
  providerConfigs: readonly ProviderCredential[] | undefined,
): { ok: true; value: ImageCapabilityConfig } | { ok: false; message: string } {
  const label = section === 'generate' ? '生图' : '改图';
  if (!isRecord(raw)) return { ok: false, message: `请配置${label}` };
  if (!isImageProvider(raw.provider)) {
    return { ok: false, message: `${label}供应商无效` };
  }
  if (!providerHasCapability(raw.provider, section)) {
    return { ok: false, message: `所选供应商不支持${label}` };
  }
  if (providerConfigs && !findCredential(providerConfigs, raw.provider)) {
    return { ok: false, message: `${label}供应商未在上方配置` };
  }

  const modelId = nonEmptyString(raw.modelId);
  if (!modelId) return { ok: false, message: `请填写${label}模型` };
  const allowed = IMAGE_MODELS_BY_PROVIDER[raw.provider].some((item) => item.id === modelId);
  if (!allowed) return { ok: false, message: `${label}模型与供应商不匹配` };

  const size = normalizeSize(raw.size, modelId, label);
  if (!size.ok) return size;

  if (!imageModelSupportsQuality(modelId)) {
    return { ok: true, value: { provider: raw.provider, modelId, size: size.value } };
  }

  const quality = normalizeQuality(raw.quality, modelId, label);
  if (!quality.ok) return quality;
  return {
    ok: true,
    value: { provider: raw.provider, modelId, size: size.value, quality: quality.value },
  };
}

function normalizeReasoning(
  provider: ChatProviderId,
  raw: unknown,
): { ok: true; value?: string } | { ok: false; message: string } {
  if (provider !== 'deepseek' && provider !== 'zhipu') return { ok: true };
  if (raw == null || raw === '') return { ok: true };
  if (typeof raw !== 'string') return { ok: false, message: '思考强度无效' };
  const effort = raw.trim();
  if (!effort) return { ok: true };
  if (provider === 'deepseek') {
    if ((DEEPSEEK_REASONING_EFFORTS as readonly string[]).includes(effort)) {
      return { ok: true, value: effort };
    }
    if (LEGACY_DEEPSEEK_REASONING_EFFORTS.has(effort)) {
      return { ok: true, value: DEFAULT_DEEPSEEK_REASONING_EFFORT };
    }
    return { ok: false, message: 'DeepSeek 思考强度无效' };
  }
  if (!(ZHIPU_REASONING_EFFORTS as readonly string[]).includes(effort)) {
    return { ok: false, message: '智谱思考强度无效' };
  }
  return { ok: true, value: effort };
}

/**
 * 尺寸档位：全局未知值拒绝；合法但不在该模型子集内则回落模型默认（如 Seedream + 1K → 2K）。
 * 与保存设置时的规则一致，避免复制出去的值保存时又被改掉。
 */
function normalizeSize(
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
    if (presets.includes(raw as ImageSizeValue)) size = raw as ImageSizeValue;
  }
  return { ok: true, value: size };
}

function normalizeQuality(
  raw: unknown,
  modelId: string,
  label: string,
): { ok: true; value: ImageQualityValue } | { ok: false; message: string } {
  const presets = imageModelQualityPresets(modelId);
  let quality = defaultImageQualityForModel(modelId);
  if (raw != null && raw !== '') {
    if (typeof raw !== 'string' || !(IMAGE_QUALITY_VALUES as readonly string[]).includes(raw)) {
      return { ok: false, message: `${label}质量档位无效` };
    }
    if (presets.includes(raw as ImageQualityValue)) quality = raw as ImageQualityValue;
  }
  return { ok: true, value: quality };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSection(value: unknown): value is SettingsClipboardSection {
  return typeof value === 'string' && value in SECTION_LABEL;
}

function isProviderKind(value: unknown): value is ProviderKind {
  return typeof value === 'string' && (PROVIDER_KINDS as readonly string[]).includes(value);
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

import {
  DEFAULT_IMAGE_QUALITY,
  DEFAULT_IMAGE_SIZE,
  IMAGE_QUALITY_VALUES,
  IMAGE_SIZE_VALUES,
} from '@/lib/model/image-values';
import type {
  ImageModelOption,
  ImageSettingsProvider,
  ProviderCapability,
  ProviderKind,
} from '@/lib/model/types';

export { DEFAULT_IMAGE_QUALITY, DEFAULT_IMAGE_SIZE, IMAGE_QUALITY_VALUES, IMAGE_SIZE_VALUES };

export const PROVIDER_KINDS: ProviderKind[] = [
  'deepseek',
  'ark',
  'zhipu',
  'laozhang',
  'apiyi',
  'bailian',
];

export const PROVIDER_LABELS: Record<ProviderKind, string> = {
  deepseek: 'DeepSeek',
  ark: '方舟 Ark',
  zhipu: '智谱',
  laozhang: '老张',
  apiyi: 'API易',
  bailian: '阿里百炼',
};

/** 各供应商已接入能力（非用户勾选） */
export const PROVIDER_CAPABILITIES: Record<ProviderKind, readonly ProviderCapability[]> = {
  deepseek: ['chat'],
  ark: ['chat', 'generate', 'edit'],
  zhipu: ['chat'],
  laozhang: ['generate', 'edit'],
  apiyi: ['generate', 'edit'],
  bailian: ['speech'],
};

export const CHAT_PROVIDER_IDS = ['deepseek', 'ark', 'zhipu'] as const;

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
export const LEGACY_DEEPSEEK_REASONING_EFFORTS = new Set(['minimal', 'medium', 'xhigh']);

export const ZHIPU_REASONING_EFFORTS = ['low', 'high', 'max'] as const;
export type ZhipuReasoningEffort = (typeof ZHIPU_REASONING_EFFORTS)[number];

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
export const RETIRED_IMAGE_MODEL_FALLBACK: Record<string, Record<'generate' | 'edit', string>> = {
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

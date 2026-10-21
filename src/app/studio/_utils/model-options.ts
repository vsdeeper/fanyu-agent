/**
 * 质量档位中文文案（前端展示用）。服务端档位串沿用 IMAGE_QUALITY_VALUES。
 */
export const QUALITY_LABEL: Record<string, string> = {
  low: '低质量',
  medium: '中等质量',
  high: '高质量',
  xhigh: '超高质量',
  max: '最高质量',
};

/**
 * 清晰度档位中文文案（前端展示用）。
 */
export const CLARITY_LABEL: Record<string, string> = {
  '1K': '标准',
  '2K': '高清',
  '4K': '超清',
};

/**
 * 工作台表单需要的模型能力投影。
 *
 * 须与 `app/api/images/_server/image-spec.ts` 的 `IMAGE_SPEC_BY_MODEL_ID` 以及
 * `app/api/images/_server/registry.ts` 的模型清单保持同步。即使暂时漂移，
 * 服务端 `generate-one.ts` 仍会用 `isValidImageSize` / `resolveImageQuality` 把
 * 非法档位归一为有效值（前端这里只做展示与默认值推算）。
 */
export type StudioModelCapability = {
  id: string;
  label: string;
  clarityOptions: string[];
  clarityDefault: string;
  qualityOptions?: string[];
  qualityDefault?: string;
};

export const MODEL_CAPABILITIES: StudioModelCapability[] = [
  {
    id: 'gpt-image-2.5-flare',
    label: 'GPT Image 2.5 Flare（官转）',
    clarityOptions: ['1K', '2K', '4K'],
    clarityDefault: '2K',
    qualityOptions: ['low', 'medium', 'high', 'xhigh', 'max'],
    qualityDefault: 'high',
  },
  {
    id: 'gpt-image-2.5-sunburst',
    label: 'GPT Image 2.5 Sunburst（官转）',
    clarityOptions: ['1K', '2K', '4K'],
    clarityDefault: '2K',
    qualityOptions: ['low', 'medium', 'high', 'xhigh', 'max'],
    qualityDefault: 'high',
  },
  {
    id: 'gpt-image-2.5-flare-vip',
    label: 'GPT Image 2.5 Flare VIP（官逆）',
    clarityOptions: ['1K', '2K', '4K'],
    clarityDefault: '2K',
    qualityOptions: ['low', 'medium', 'high', 'xhigh', 'max'],
    qualityDefault: 'xhigh',
  },
  {
    id: 'gpt-image-2.5-sunburst-vip',
    label: 'GPT Image 2.5 Sunburst VIP（官逆）',
    clarityOptions: ['1K', '2K', '4K'],
    clarityDefault: '2K',
    qualityOptions: ['low', 'medium', 'high', 'xhigh', 'max'],
    qualityDefault: 'xhigh',
  },
  {
    id: 'gpt-image-2.5-web',
    label: 'GPT Image 2.5 网页版',
    clarityOptions: ['1K', '2K', '4K'],
    clarityDefault: '2K',
    qualityOptions: ['low', 'medium', 'high', 'xhigh', 'max'],
    qualityDefault: 'xhigh',
  },
  {
    id: 'gemini-3.1-flash-image',
    label: 'Gemini Flash Image',
    clarityOptions: ['1K', '2K', '4K'],
    clarityDefault: '2K',
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Gemini Flash Lite Image',
    clarityOptions: ['1K'],
    clarityDefault: '1K',
  },
  {
    id: 'doubao-seedream-4-5-251128',
    label: 'Seedream 4.5',
    clarityOptions: ['2K', '4K'],
    clarityDefault: '2K',
  },
  {
    id: 'doubao-seedream-5-0-lite-260128',
    label: 'Seedream 5.0 Lite',
    clarityOptions: ['2K', '4K'],
    clarityDefault: '2K',
  },
];

/** 按模型 id 查找能力；未登记返回 undefined */
export function getModelCapability(id: string): StudioModelCapability | undefined {
  return MODEL_CAPABILITIES.find((item) => item.id === id);
}

/** 该模型是否支持质量档位（前端据此决定是否渲染质量字段） */
export function isQualitySupported(id: string): boolean {
  return Boolean(getModelCapability(id)?.qualityOptions?.length);
}

/** 模型可选质量下拉（不支持的模型返回空数组） */
export function toQualityOptions(id: string): { value: string; label: string }[] {
  return (
    getModelCapability(id)?.qualityOptions?.map((value) => ({
      value,
      label: QUALITY_LABEL[value] ?? value,
    })) ?? []
  );
}

/** 模型可选清晰度下拉 */
export function toClarityOptions(id: string): { value: string; label: string }[] {
  return (getModelCapability(id)?.clarityOptions ?? []).map((value) => ({
    value,
    label: `${value} ${CLARITY_LABEL[value] ?? ''}`.trim(),
  }));
}

/** 只在图文工作室下拉里出现，不进其它工作室的共用清单。 */
const IMAGE_TEXT_ONLY_MODEL_IDS = new Set(['gpt-image-2.5-web']);

/**
 * 模型下拉（仅 id + label）。
 * 不传 modelIds 时排除仅图文的模型；传入时按该范围过滤，供图文带上网页版。
 */
export function toModelOptions(modelIds?: readonly string[]): { value: string; label: string }[] {
  const allowed = modelIds ? new Set(modelIds) : null;
  return MODEL_CAPABILITIES.filter((item) =>
    allowed ? allowed.has(item.id) : !IMAGE_TEXT_ONLY_MODEL_IDS.has(item.id),
  ).map((item) => ({ value: item.id, label: item.label }));
}

/** 图文工作室可选模型：共用清单加上仅图文的网页版。 */
export function imageTextModelIds(): string[] {
  return MODEL_CAPABILITIES.map((item) => item.id);
}

/** 工作台生图数量档位 */
export const VISUAL_COUNT_OPTIONS = ['1', '2', '3', '4', '5'] as const;

export const VISUAL_COUNT_DEFAULT = '1';

/** 数量下拉（给 antd Select），带「N 张」文案 */
export function toCountOptions(): { value: string; label: string }[] {
  return VISUAL_COUNT_OPTIONS.map((value) => ({
    value,
    label: `${value} 张`,
  }));
}

/**
 * 工作室共用出图比例下拉（各产品左栏 / 配图槽位统一从此取）。
 * 产品可按需子集过滤，但新增比例只改这一处。
 */
export const IMAGE_ASPECT_RATIO_OPTIONS: { value: string; label: string }[] = [
  { value: '1:1', label: '1:1 方形' },
  { value: '3:4', label: '3:4 竖版' },
  { value: '3:2', label: '3:2 横版' },
  { value: '4:3', label: '4:3 横版' },
  { value: '9:16', label: '9:16 竖版' },
  { value: '16:9', label: '16:9 横版' },
  { value: '2.35:1', label: '2.35:1 横版' },
  { value: '1:2.35', label: '1:2.35 竖版' },
];

/** 出图规格字段：挂在 Form 的 spec / designSpec 等对象上。 */
export type GenerateSpecFields = {
  model: string;
  aspectRatio: string;
  quality: string;
  clarity: string;
  count: string;
};

/** 切换模型时优先保留当前清晰度；不可用则回落 1K，再回落模型默认。 */
export function resolveClarityForModel(model: string, clarity: string): string {
  const capability = getModelCapability(model);
  if (!capability) return clarity;
  if (capability.clarityOptions.includes(clarity)) return clarity;
  if (capability.clarityOptions.includes('1K')) return '1K';
  return capability.clarityDefault;
}

/** 切换模型时优先保留当前质量；模型不支持 quality 时原样带回；不可用则回模型默认档。 */
export function resolveQualityForModel(model: string, quality: string): string {
  const capability = getModelCapability(model);
  if (!capability?.qualityOptions?.length) return quality;
  if (capability.qualityOptions.includes(quality)) return quality;
  return capability.qualityDefault ?? quality;
}

/** 切换模型：当前清晰度 / 质量仍在新模型选项内则保留，否则回该模型默认档。 */
export function patchModel<T extends Pick<GenerateSpecFields, 'model' | 'clarity' | 'quality'>>(
  form: T,
  model: string,
): T {
  const capability = getModelCapability(model);
  if (!capability) return { ...form, model };
  return {
    ...form,
    model,
    clarity: resolveClarityForModel(model, form.clarity),
    quality: resolveQualityForModel(model, form.quality),
  };
}

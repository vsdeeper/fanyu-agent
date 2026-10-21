import type { ImageSpec } from './types';

/** 生图质量档位（对齐 OpenAI gpt-image 上游）；仅支持 quality 的模型（如 gpt-image-2.5-*）登记到 spec.quality */
export const IMAGE_QUALITY_VALUES = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

/** GPT Image 像素几何共用：K 档位只是 UI 语义，出站须换成符合官方约束的 WIDTHxHEIGHT。 */
const GPT_IMAGE_PIXEL_GEOMETRY = {
  size: { presets: ['1K', '2K', '4K'], default: '2K' },
  sizeInput: 'pixel' as const,
  tierLongEdges: { '1K': 1280, '2K': 2048, '4K': 3840 },
  dimensionMultiple: 16,
  maxAspectRatio: 3,
  minPixels: 655_360,
  maxPixels: 3840 * 2160,
};

/** GPT Image 2.5 官逆：全量 quality 档位，默认 xhigh。 */
const GPT_IMAGE_2_5_SPEC: ImageSpec = {
  ...GPT_IMAGE_PIXEL_GEOMETRY,
  quality: { presets: [...IMAGE_QUALITY_VALUES], default: 'xhigh' },
};

/** GPT Image 2.5 官转：档位与官逆相同，未指定时用 high，避免按 token 落到 xhigh。 */
const GPT_IMAGE_2_5_OFFICIAL_SPEC: ImageSpec = {
  ...GPT_IMAGE_PIXEL_GEOMETRY,
  quality: { presets: [...IMAGE_QUALITY_VALUES], default: 'high' },
};

/** 模型 ID → 生图输出规格。新增模型须同时改 registry 与本表，勿只改一处。 */
export const IMAGE_SPEC_BY_MODEL_ID: Record<string, ImageSpec> = {
  'gpt-image-2.5-flare': GPT_IMAGE_2_5_OFFICIAL_SPEC,
  'gpt-image-2.5-sunburst': GPT_IMAGE_2_5_OFFICIAL_SPEC,
  'gpt-image-2.5-flare-vip': GPT_IMAGE_2_5_SPEC,
  'gpt-image-2.5-sunburst-vip': GPT_IMAGE_2_5_SPEC,
  // 网页版按次，五档质量不改价，缺省 xhigh；尺寸沿用同一套像素约束。
  'gpt-image-2.5-web': GPT_IMAGE_2_5_SPEC,
  'gemini-3.1-flash-lite-image': {
    // 恒定 1K（实测 2K/4K 档位仍返回 1024×1024）。不配 minPixels/maxPixels：
    // Gemini native 只认 imageSize 档位串，配像素上下限会误宣传「支持自定义 WIDTHxHEIGHT」。
    size: { presets: ['1K'], default: '1K' },
    sizeInput: 'tier',
  },
  'gemini-3.1-flash-image': {
    // Gemini native generateContent 支持大写 imageSize 档位（1K/2K/4K），不是 WIDTHxHEIGHT。
    size: { presets: ['1K', '2K', '4K'], default: '2K' },
    sizeInput: 'tier',
  },
  'doubao-seedream-4-5-251128': {
    size: { presets: ['2K', '4K'], default: '2K' },
    sizeInput: 'pixel',
    minPixels: 3_686_400, // 1920×1920，Seedream 可出图下限
    maxPixels: 4096 * 4096,
    // 方舟 Seedream 4.5 不支持 `output_format`（png/jpeg），传则 400 InvalidParameter；
    // 不支持透明参数时，透明背景交由 prompt 后缀表达。
    supportsOutputFormat: false,
  },
  'doubao-seedream-5-0-lite-260128': {
    size: { presets: ['2K', '4K'], default: '2K' },
    sizeInput: 'pixel',
    minPixels: 3_686_400, // 1920×1920，Seedream 可出图下限
    maxPixels: 4096 * 4096,
  },
};

/** 生图宽高比：'auto' 表示交给模型自选（不传上游），其余为可用比例。 */
export const IMAGE_ASPECT_RATIO_AUTO = 'auto';
// 注意：本数组同时是 laozhang(Gemini) imageConfig.aspectRatio 的枚举白名单（providers/laozhang.ts），
// 新增值必须是 Gemini 官方支持的枚举，否则该值会被透传上游导致 400。
// Gemini 官方完整枚举（14 个）：1:1 / 1:4 / 1:8 / 2:3 / 3:2 / 3:4 / 4:1 / 4:3 / 4:5 / 5:4 / 8:1 / 9:16 / 16:9 / 21:9。
// 本数组收录其中 12 个实用值，唯独略去极端长宽比 1:8 / 8:1（整图过长过宽，电商/生图少见），需要时补回即可。
// 数组按「正方形→横→竖→特长特宽」分组。
export const IMAGE_ASPECT_RATIOS = [
  '1:1',
  '4:3',
  '3:2',
  '16:9',
  '21:9',
  '4:1',
  '3:4',
  '2:3',
  '9:16',
  '4:5',
  '5:4',
  '1:4',
] as const;

/** K 档位 → 标准基准分辨率。仅供按像素（WxH）入参的模型（Seedream / gpt-image 等）换算默认/档位尺寸。 */
export const K_SIZE_BY_TIER: Record<string, string> = {
  '1K': '1024x1024',
  '2K': '2048x2048',
  '4K': '4096x4096',
};

/**
 * 解析宽高比；auto 或非法值返回 null，由调用方决定是否回退默认比例。
 * 分子分母接受小数：2.35:1 这类比例不是整数比，仍要能换算成像素尺寸。
 */
export function parseAspectRatio(value: string | undefined): { w: number; h: number } | null {
  if (!value || value === IMAGE_ASPECT_RATIO_AUTO) return null;
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!m) return null;
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return { w, h };
}

/**
 * 取 IMAGE_ASPECT_RATIOS 中与给定比值最接近的一项（按对数距离，1:2 与 2:1 等距）。
 * 只认枚举比例的模型（Gemini native 的 imageConfig.aspectRatio）需要它，非枚举值会被上游拒绝。
 */
export function nearestSupportedAspectRatio(ratio: number): string {
  const target = Math.log(ratio);
  let best: string = IMAGE_ASPECT_RATIOS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of IMAGE_ASPECT_RATIOS) {
    const [candidateWidth, candidateHeight] = candidate.split(':').map(Number);
    const distance = Math.abs(Math.log(candidateWidth! / candidateHeight!) - target);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** 将尺寸向下对齐到模型要求的倍数，最小保留一个步长。 */
function floorToMultiple(value: number, multiple: number): number {
  return Math.max(multiple, Math.floor(value / multiple) * multiple);
}

/**
 * 按模型专属长边表把 K 档位换算为 WxH；用于 GPT Image 2.5 这类要求 16 倍数、长边封顶的模型。
 */
function tierToConstrainedPixelSize(
  tier: string,
  aspectRatio: string | undefined,
  spec: ImageSpec,
): string | undefined {
  const longEdge = spec.tierLongEdges?.[tier.toUpperCase()];
  if (!longEdge) return undefined;

  const multiple = spec.dimensionMultiple ?? 2;
  const ratio = parseAspectRatio(aspectRatio) ?? { w: 1, h: 1 };
  const longToShort = Math.max(ratio.w, ratio.h) / Math.min(ratio.w, ratio.h);
  if (spec.maxAspectRatio != null && longToShort > spec.maxAspectRatio) return undefined;

  let width = ratio.w >= ratio.h ? longEdge : (longEdge * ratio.w) / ratio.h;
  let height = ratio.h >= ratio.w ? longEdge : (longEdge * ratio.h) / ratio.w;
  width = floorToMultiple(width, multiple);
  height = floorToMultiple(height, multiple);

  const pixels = width * height;
  if (spec.maxPixels != null && pixels > spec.maxPixels) {
    const scale = Math.sqrt(spec.maxPixels / pixels);
    width = floorToMultiple(width * scale, multiple);
    height = floorToMultiple(height * scale, multiple);
  }

  if (spec.minPixels != null && width * height < spec.minPixels) return undefined;
  if (spec.maxPixels != null && width * height > spec.maxPixels) return undefined;
  return `${width}x${height}`;
}

/**
 * 把宽高比串（如 '3:2'）换算成模型可出站的 WIDTHxHEIGHT。
 * 在给定基准面积内按比例放缩、偶数对齐，并夹在 spec 的 [minPixels, maxPixels] 区间内；
 * 比例非法或超出上限返回 undefined（交回原 size）。
 * 方舟 / gpt-image 等上游只认 WIDTHxHEIGHT（不接受 '3:2' 这类比例串），故先在此换算出像素宽高。
 */
export function aspectRatioToSize(
  ratio: string,
  spec: ImageSpec,
  targetArea = spec.minPixels ?? 3_686_400,
): string | undefined {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(ratio.trim());
  if (!m) return undefined;
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return undefined;
  const minArea = spec.minPixels ?? 0;
  const maxArea = spec.maxPixels ?? Number.MAX_SAFE_INTEGER;
  const area = Math.min(Math.max(targetArea, minArea), maxArea);
  const scale = Math.sqrt(area / (w * h));
  let pw = Math.max(1, Math.round(w * scale));
  let ph = Math.max(1, Math.round(h * scale));
  if (pw % 2) pw += 1;
  if (ph % 2) ph += 1;
  if (pw * ph < area) {
    pw += 2;
    ph += 2;
  }
  if (spec.maxPixels != null && pw * ph > spec.maxPixels) {
    const maxScale = Math.sqrt(spec.maxPixels / (w * h));
    pw = Math.max(2, Math.floor(w * maxScale));
    ph = Math.max(2, Math.floor(h * maxScale));
    if (pw % 2) pw -= 1;
    if (ph % 2) ph -= 1;
    if (pw * ph > spec.maxPixels) return undefined;
  }
  return `${pw}x${ph}`;
}

/**
 * 解析按像素入参模型（Seedream / gpt-image 等）的可出站尺寸：把 size/defaultSize 的 K 档位先转成基准 WxH，
 * 无比例（'auto'/省略）直接返回基准 WxH，有比例则按基准面积 reshape。
 * 即「K 档位 → WxH → 结合比例」的统一入口；与 Gemini native 档位串直传路径（imageSize）不同。
 */
export function resolveImageSize(
  size: string | undefined,
  aspectRatio: string | undefined,
  spec: ImageSpec,
): string {
  const base = size?.trim() || spec.size.default;
  const matchedPreset = matchPreset(base, spec);
  const constrainedSize = matchedPreset
    ? tierToConstrainedPixelSize(matchedPreset, aspectRatio, spec)
    : undefined;
  if (constrainedSize) return constrainedSize;

  const baseDims = parsePixelSize(base);
  const baseSize = baseDims ? base : (K_SIZE_BY_TIER[base.toUpperCase()] ?? spec.size.default);
  const dims = parsePixelSize(baseSize);
  if (!aspectRatio || aspectRatio === IMAGE_ASPECT_RATIO_AUTO) {
    // 修复：无比例分支也做 min/max 边界校验，避免非法尺寸（低于 minPixels / 高于 maxPixels）在上游 400。
    // 复用 aspectRatioToSize 按基准比例裁剪到区间内（自带裁剪 + 偶数对齐）；合法值原样，越界则回退裁剪值。
    const safe =
      dims && (spec.minPixels != null || spec.maxPixels != null)
        ? aspectRatioToSize(`${dims.width}:${dims.height}`, spec, dims.width * dims.height)
        : undefined;
    return safe ?? baseSize;
  }
  if (!dims) return baseSize;
  return aspectRatioToSize(aspectRatio, spec, dims.width * dims.height) ?? baseSize;
}

/**
 * 解析原生支持档位串模型的 imageSize：仅接受登记过的 1K/2K/4K 等档位，自定义像素值回退默认档。
 */
export function resolveImageTier(size: string | undefined, spec: ImageSpec): string {
  if (!size) return spec.size.default;
  return matchPreset(size, spec) ?? spec.size.default;
}

/**
 * 按模型声明的上游尺寸格式解析出站尺寸：支持档位串则直传，不支持则把任意登记档位换算为 WxH。
 */
export function resolveOutboundImageSize(
  size: string | undefined,
  aspectRatio: string | undefined,
  spec: ImageSpec,
): string {
  return spec.sizeInput === 'tier'
    ? resolveImageTier(size, spec)
    : resolveImageSize(size, aspectRatio, spec);
}

/**
 * 按模型 ID 取生图输出规格。未登记则抛错，避免漏配时套用其他模型档位。
 */
export function getImageSpec(modelId: string): ImageSpec {
  const spec = IMAGE_SPEC_BY_MODEL_ID[modelId.trim()];
  if (!spec) {
    throw new Error(`未登记生图输出规格: ${modelId}`);
  }
  return spec;
}

/** 解析 WIDTHxHEIGHT；非法或非正整数返回 null */
export function parsePixelSize(value: string): { width: number; height: number } | null {
  const match = /^(\d+)x(\d+)$/i.exec(value.trim());
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

/** 匹配 spec 预设档位；大小写不敏感，返回 spec 中的规范写法 */
function matchPreset(value: string, spec: ImageSpec): string | undefined {
  const upper = value.trim().toUpperCase();
  return spec.size.presets.find((preset) => preset.toUpperCase() === upper);
}

/**
 * 校验 size 是否可出站：预设档位，或 spec 有像素上下限时落在区间内的 WxH。
 * 无像素区间的模型只接受预设，自定义 WxH 视为非法。
 */
export function isValidImageSize(value: string, spec: ImageSpec): boolean {
  const trimmed = value.trim();
  if (matchPreset(trimmed, spec)) return true;
  const dims = parsePixelSize(trimmed);
  if (!dims) return false;
  if (spec.minPixels == null || spec.maxPixels == null) return false;
  const pixels = dims.width * dims.height;
  return pixels >= spec.minPixels && pixels <= spec.maxPixels;
}

/** 生成工具 schema / HINT 用的尺寸说明文案 */
export function describeImageSize(spec: ImageSpec): string {
  const presets = spec.size.presets.join('、');
  if (spec.sizeInput === 'pixel' && spec.minPixels != null && spec.maxPixels != null) {
    return `可选尺寸：${presets}（默认 ${spec.size.default}），或自定义 WIDTHxHEIGHT（总像素 ${spec.minPixels} ~ ${spec.maxPixels}）`;
  }
  // 固定尺寸模型：仅单一档位、无像素区间（如 gemini-flash-lite 恒定 1K），size 实际不可选，可控的是宽高比。
  if (spec.size.presets.length <= 1) {
    return `尺寸固定为 ${spec.size.default}；构图控制请用宽高比（aspectRatio，如 3:2、16:9）`;
  }
  return `可选尺寸：${presets}（默认 ${spec.size.default}）`;
}

/** 生成工具 schema / HINT 用的质量说明文案；不支持 quality 的模型返回空串 */
export function describeImageQuality(spec: ImageSpec): string {
  if (!spec.quality) return '';
  return `生成质量：${spec.quality.presets.join('、')}（默认 ${spec.quality.default}）`;
}

/**
 * 校验 quality 是否可出站：须模型支持 quality，且落在其合法档位内。
 */
export function isValidImageQuality(value: string, spec: ImageSpec): boolean {
  return spec.quality ? spec.quality.presets.includes(value.trim()) : false;
}

/**
 * 解析出站质量档位：不支持 quality 的模型返回 undefined（不漏传上游）；
 * 非法或未指定回退到 spec 默认档。
 */
export function resolveImageQuality(
  quality: string | undefined,
  spec: ImageSpec,
): string | undefined {
  if (!spec.quality) return undefined;
  if (quality && spec.quality.presets.includes(quality.trim())) return quality.trim();
  return spec.quality.default;
}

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

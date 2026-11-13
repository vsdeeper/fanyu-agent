import type { ImageSettingsProvider } from '@/lib/model/types';
import { IMAGE_MODELS_BY_PROVIDER } from '@/lib/model/constants';
import { getModelSettings } from '@/lib/model/server/request-settings';
import { inheritEditSourceGeometry } from './edit-geometry';
import { apiyiProvider } from './providers/apiyi';
import { arkSeedreamProvider } from './providers/ark-seedream';
import { laozhangProvider } from './providers/laozhang';
import { getImageModelProfile } from './registry';
import type {
  ImageGenerateRequest,
  ImageGenerateResult,
  ImageProvider,
  ImageProviderId,
} from './types';

function getProvider(providerId: string): ImageProvider {
  if (providerId === 'ark') return arkSeedreamProvider;
  if (providerId === 'laozhang') return laozhangProvider;
  if (providerId === 'apiyi') return apiyiProvider;
  throw new Error(`未知生图 Provider: ${providerId}`);
}

function isImageSettingsProvider(value: string): value is ImageSettingsProvider {
  return value === 'laozhang' || value === 'ark' || value === 'apiyi';
}

/**
 * 生图供应商：本轮设置里的生图/改图供应商若登记了该模型，用它的凭据；
 * 否则回退 registry（四款 GPT Image 2.5 的回退是老张）。
 */
export function resolveImageProviderId(
  modelId: string,
  mode: 'generate' | 'edit',
): ImageProviderId {
  const settings = getModelSettings();
  const configured =
    mode === 'edit' ? settings?.editImage.provider : settings?.generateImage.provider;
  if (
    configured &&
    isImageSettingsProvider(configured) &&
    IMAGE_MODELS_BY_PROVIDER[configured].some((item) => item.id === modelId)
  ) {
    return configured;
  }
  const profile = getImageModelProfile(modelId);
  if (!profile) {
    throw new Error('不支持的生图模型');
  }
  return profile.provider;
}

/**
 * 主对话生图/改图模型：仅本轮 chat settings 的 generateImage / editImage。
 */
export function resolveImageModelId({ mode }: { mode: 'generate' | 'edit' }): string {
  const settings = getModelSettings();
  if (!settings) {
    throw new Error('缺少模型运行配置，无法解析生图模型');
  }
  return mode === 'edit' ? settings.editImage.modelId : settings.generateImage.modelId;
}

/**
 * 主对话生图/改图默认尺寸：仅本轮 chat settings 的档位（1K / 2K / 4K）。
 */
export function resolveImageSizeSetting({ mode }: { mode: 'generate' | 'edit' }): string {
  const settings = getModelSettings();
  if (!settings) {
    throw new Error('缺少模型运行配置，无法解析生图尺寸');
  }
  return mode === 'edit' ? settings.editImage.size : settings.generateImage.size;
}

/**
 * 主对话生图/改图默认质量：仅本轮 chat settings；不支持 quality 的模型可能无该字段。
 */
export function resolveImageQualitySetting({
  mode,
}: {
  mode: 'generate' | 'edit';
}): string | undefined {
  const settings = getModelSettings();
  if (!settings) {
    throw new Error('缺少模型运行配置，无法解析生图质量');
  }
  return mode === 'edit' ? settings.editImage.quality : settings.generateImage.quality;
}

export async function generateImageViaRouter(
  req: ImageGenerateRequest,
): Promise<ImageGenerateResult> {
  const profile = getImageModelProfile(req.modelId);
  if (!profile) {
    throw new Error('不支持的生图模型');
  }

  const hasReference = (req.referenceImageDataUrls?.length ?? 0) > 0;
  if ((req.mode === 'edit' || hasReference) && !profile.capabilities.includes('i2i')) {
    throw new Error(req.mode === 'edit' ? '当前模型不支持改图' : '当前模型不支持参考图');
  }

  // 改图未指定尺寸/比例时继承源图（详见 edit-geometry），生图与非改图请求不受影响
  const geometry = inheritEditSourceGeometry(req, profile.id);
  if (geometry.size || geometry.aspectRatio) {
    console.info('[images] 改图继承源图几何', {
      modelId: profile.id,
      size: geometry.size ?? '默认档位',
      aspectRatio: geometry.aspectRatio,
    });
  }

  const provider = getProvider(resolveImageProviderId(profile.id, req.mode));
  return provider.generate({ ...req, ...geometry, modelId: profile.id });
}

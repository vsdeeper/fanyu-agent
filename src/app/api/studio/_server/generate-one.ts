import 'server-only';

import {
  getImageSpec,
  isValidImageSize,
  resolveImageQuality,
} from '@/app/api/images/_server/image-spec';
import {
  isImageAbortError,
  isImageSafetyRejectedError,
} from '@/app/api/images/_server/image-utils';
import { resolveExplicitImageModelId } from '@/app/api/images/_server/registry';
import { generateImageViaRouter, resolveImageProviderId } from '@/app/api/images/_server/router';
import { GENERATE_TIMEOUT } from './constants';

export type GenerateOneResult = { ok: true; url: string } | { ok: false; error: string };

/**
 * 把生图字节编成 data URL，供工作台前端直接展示，不写 image_assets。
 */
function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}`;
}

/**
 * 单张生图（有参考图则 i2i，否则 t2i），结果以 data URL 返回。不经过 chat generate_image tool，不落盘。
 */
export async function generateStudioImage(input: {
  prompt: string;
  model: string;
  aspectRatio: string;
  clarity: string;
  quality: string;
  referenceImageDataUrls?: string[];
  abortSignal?: AbortSignal;
}): Promise<GenerateOneResult> {
  if (input.abortSignal?.aborted) {
    return { ok: false, error: '已取消' };
  }

  try {
    const modelId = resolveExplicitImageModelId(input.model);
    if (!modelId) {
      return { ok: false, error: '不支持的生图模型' };
    }
    const spec = getImageSpec(modelId);
    const resolvedSize =
      input.clarity && isValidImageSize(input.clarity, spec)
        ? input.clarity.trim()
        : spec.size.default;
    const resolvedQuality = resolveImageQuality(input.quality, spec);
    const refs = input.referenceImageDataUrls?.filter(Boolean) ?? [];
    console.info('[studio/generate] image-request', {
      requestedModelId: input.model,
      modelId,
      mode: 'generate',
      provider: resolveImageProviderId(modelId, 'generate'),
      clarity: input.clarity,
      resolvedSize,
      aspectRatio: input.aspectRatio,
      quality: resolvedQuality ?? '默认',
      refs: refs.length,
    });

    const result = await generateImageViaRouter({
      modelId,
      prompt: input.prompt,
      mode: 'generate',
      ...(refs.length > 0 ? { referenceImageDataUrls: refs } : {}),
      size: resolvedSize,
      quality: resolvedQuality,
      aspectRatio: input.aspectRatio,
      abortSignal: input.abortSignal,
    });

    if (input.abortSignal?.aborted) {
      return { ok: false, error: '已取消' };
    }

    const first = result.images[0];
    if (!first) {
      console.error('[studio/generate] empty images', { modelId });
      return { ok: false, error: '生图服务暂不可用' };
    }

    return { ok: true, url: bytesToDataUrl(first.bytes, first.mimeType) };
  } catch (err) {
    if (input.abortSignal?.aborted) {
      return { ok: false, error: '已取消' };
    }
    if (isImageAbortError(err)) {
      console.warn('[studio/generate] generateStudioImage timeout');
      return { ok: false, error: GENERATE_TIMEOUT };
    }
    if (isImageSafetyRejectedError(err)) {
      return { ok: false, error: err.message };
    }
    console.error('[studio/generate] generateStudioImage', err);
    return { ok: false, error: '生图服务暂不可用' };
  }
}

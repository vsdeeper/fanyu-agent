import {
  buildImagePrompt,
  createRequestAbortSignal,
  decodeBase64Image,
  downloadImage,
  ImageSafetyRejectedError,
  readImageDimensions,
  sniffImageMime,
} from '../image-utils';
import type { ImageGenerateRequest, ImageGenerateResult, ImageSpec } from '../types';
import {
  IMAGE_ASPECT_RATIO_AUTO,
  resolveImageQuality,
  resolveOutboundImageSize,
} from '../image-spec';

/** OpenAI images 通道的响应项：gpt-image 系列默认只回 b64_json，兼容 url。 */
type OpenAIImageItem = { b64_json?: string; url?: string };
type OpenAIImageResponse = {
  data?: OpenAIImageItem[];
  error?: { message?: string; code?: string };
};

/** 老张与 API易共用的 GPT Image 2.5，外加仅老张的网页版。官转不带 -vip。 */
const GPT_IMAGE_MODEL_IDS = new Set([
  'gpt-image-2.5-flare',
  'gpt-image-2.5-sunburst',
  'gpt-image-2.5-flare-vip',
  'gpt-image-2.5-sunburst-vip',
  'gpt-image-2.5-web',
]);

/** 是否走 OpenAI /v1/images/*，而不是 Gemini generateContent。 */
export function isGptImageModel(modelId: string): boolean {
  return GPT_IMAGE_MODEL_IDS.has(modelId);
}

/**
 * 改图 multipart 的图片字段名。
 * 官转按 OpenAI 的 image[] 收多图；官逆与网页版沿用重复的 image 字段。
 */
export function gptImageEditFieldName(modelId: string): string {
  return modelId.endsWith('-vip') || modelId === 'gpt-image-2.5-web' ? 'image' : 'image[]';
}

/** 上游 451 或 image_safety：图已生成但被安全策略丢掉，不是服务宕机。 */
function isSafetyRejection(status: number, code?: string, message?: string): boolean {
  if (status === 451 || code === 'image_safety') return true;
  return typeof message === 'string' && message.toLowerCase().includes('safety policy');
}

/** 参考图源 → { bytes, mimeType }：data URL 主路径解码，兜底下载外链。 */
async function toSourceBytes(source: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  // 修复：勿改回 (.+)$——贪婪量词跨多 MB base64 会撑爆 V8 正则栈（Maximum call stack size exceeded）。
  // 只匹配前缀，payload 用 slice 截取，避免跨超大 payload 做量词回溯。
  const m = /^data:([^;,]+)?;base64,/.exec(source);
  if (m)
    return { bytes: decodeBase64Image(source.slice(m[0].length)), mimeType: m[1] || 'image/jpeg' };
  return downloadImage(source);
}

/** 按 mime 取上传文件名后缀（openai edits 的 image 字段），默认 jpg。 */
function extFromMime(mimeType: string): string {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

/**
 * OpenAI Images 通道：生成走 /v1/images/generations，改图走 /v1/images/edits（multipart）。
 * 响应认 data[].b64_json / data[].url。不传 response_format（官转传了会 400）。
 * 多图按 imageField 重复 append（顺序即 prompt 中「图1/图2/…」），最多 16 张；勿降级丢参考。
 */
export async function generateOpenAIImage(
  req: ImageGenerateRequest,
  apiKey: string,
  baseURL: string,
  spec: ImageSpec,
  logPrefix: string,
): Promise<ImageGenerateResult> {
  // gpt-image 按模型声明走像素入参：不支持 *K 档位时统一转 WxH，并结合比例 reshape。
  const outboundSize = resolveOutboundImageSize(req.size, req.aspectRatio, spec);
  // 仅支持 quality 的模型（gpt-image）透传该档位；不支持时 resolveImageQuality 返回 undefined，payload 不带该字段。
  const quality = resolveImageQuality(req.quality, spec);
  // 有参考图才走 edits。生图的视觉参考也要附图，不能只认 mode === 'edit'，否则图被丢掉。
  const refs = (req.referenceImageDataUrls ?? []).filter(Boolean);
  const withReference = refs.length > 0;
  const imageField = gptImageEditFieldName(req.modelId);

  const buildPayload = async (sources: string[]) => {
    const prompt = buildImagePrompt(req.prompt, req.transparent);
    if (withReference) {
      // edits 为 multipart：多图重复同名字段；同样带 size，
      // 否则改图收不到尺寸、按模型默认比例（如 16:10）出图，表现为 size 失效。
      const form = new FormData();
      form.append('model', req.modelId);
      form.append('prompt', prompt);
      form.append('size', outboundSize);
      if (quality) form.append('quality', quality);
      for (let i = 0; i < sources.length; i++) {
        const { bytes, mimeType } = await toSourceBytes(sources[i]);
        // 复制到独立 ArrayBuffer 再喂 Blob：TS lib 的 BlobPart 只认 ArrayBufferView<ArrayBuffer>，
        // 不接受可能 SharedArrayBuffer 后备的 Uint8Array<ArrayBufferLike>（否则 type-check 失败）。
        const buffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(buffer).set(bytes);
        form.append(
          imageField,
          new Blob([buffer], { type: mimeType }),
          `ref-${i}.${extFromMime(mimeType)}`,
        );
      }
      return { body: form };
    }
    return {
      body: JSON.stringify({
        model: req.modelId,
        prompt,
        size: outboundSize,
        ...(quality ? { quality } : {}),
      }),
      contentType: 'application/json',
    };
  };

  const target = withReference ? `${baseURL}/images/edits` : `${baseURL}/images/generations`;

  const requestSignal = createRequestAbortSignal(req.abortSignal);
  const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
  const payloadBody = await buildPayload(refs);
  // multipart（FormData）由 fetch 自动带 boundary，勿手设 Content-Type；仅 JSON 分支设置。
  if (payloadBody.contentType) headers['Content-Type'] = payloadBody.contentType;
  const response = await fetch(target, {
    method: 'POST',
    headers,
    body: payloadBody.body,
    signal: requestSignal,
  });
  let payload: OpenAIImageResponse = {};
  try {
    payload = (await response.json()) as OpenAIImageResponse;
  } catch {
    payload = {};
  }

  const logFailure = (reason: string) => {
    console.error(`[${logPrefix}] ${reason}`, {
      modelId: req.modelId,
      status: response.status,
      size: outboundSize,
      aspectRatio: req.aspectRatio,
      payload,
    });
  };

  if (!response.ok) {
    logFailure('upstream error');
    if (isSafetyRejection(response.status, payload.error?.code, payload.error?.message)) {
      throw new ImageSafetyRejectedError();
    }
    throw new Error('生图服务暂不可用');
  }

  const items = payload.data ?? [];
  if (items.length === 0) {
    logFailure('未返回图片');
    throw new Error('生图未返回图片');
  }
  const images = await Promise.all(
    items.map(async (item) => {
      if (item.b64_json) {
        const bytes = decodeBase64Image(item.b64_json);
        return { bytes, mimeType: sniffImageMime(bytes) };
      }
      if (item.url) {
        return downloadImage(item.url, requestSignal);
      }
      throw new Error('生图结果格式无效');
    }),
  );
  console.info(`[${logPrefix}] gpt-image result`, {
    modelId: req.modelId,
    mode: req.mode,
    requestedSize: req.size ?? '默认',
    outboundSize,
    aspectRatio: req.aspectRatio ?? IMAGE_ASPECT_RATIO_AUTO,
    quality: quality ?? '默认',
    refs: refs.length,
    dimensions: images.map((image) => readImageDimensions(image.bytes) ?? null),
  });
  return { images };
}

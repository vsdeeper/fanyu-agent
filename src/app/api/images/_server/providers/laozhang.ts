import { resolveCredentialFromSettings } from '@/app/api/chat/_server/request-settings';
import {
  buildImagePrompt,
  createRequestAbortSignal,
  downloadImage,
  ImageSafetyRejectedError,
} from '../image-utils';
import type { ImageGenerateRequest, ImageGenerateResult, ImageProvider } from '../types';
import {
  getImageSpec,
  IMAGE_ASPECT_RATIO_AUTO,
  IMAGE_ASPECT_RATIOS,
  nearestSupportedAspectRatio,
  parseAspectRatio,
  resolveOutboundImageSize,
} from '../image-spec';
import { extractGeminiImage, type GeminiGenerateResponse } from './gemini-response';
import { generateOpenAIImage, isGptImageModel } from './openai-images';

/** Gemini generateContent 图片段：请求用 snake `inline_data`，响应可能回 camel `inlineData`，两种都认。 */
type GeminiRequestPart = { text?: string; inline_data?: { mime_type?: string; data?: string } };

/** Gemini imageConfig.aspectRatio 支持的枚举（白名单），枚举外的比例直接发送会 400。 */
const SUPPORTED_ASPECT_RATIOS = IMAGE_ASPECT_RATIOS as readonly string[];

/**
 * 请求比例 → Gemini 可接受的比例：枚举内直传；枚举外（如 2.35:1）吸附到最近的枚举值，
 * 因为省略 aspectRatio 会让模型自选，出图比例就与用户所选无关了。'auto' / 非法值返回 undefined（交模型自选）。
 */
function toGeminiAspectRatio(requested: string | undefined): string | undefined {
  const value = requested?.trim();
  if (!value || value === IMAGE_ASPECT_RATIO_AUTO) return undefined;
  if (SUPPORTED_ASPECT_RATIOS.includes(value)) return value;
  const parsed = parseAspectRatio(value);
  return parsed ? nearestSupportedAspectRatio(parsed.w / parsed.h) : undefined;
}

/**
 * 参考图源 → Gemini inline_data 载荷。
 * 编辑源图恒为 data URL（assetToDataUrl / pastedImageDataUrl），主路径解析出 MIME 与 base64；
 * 兜底下载外链再转 base64。
 */
async function toInlineData(source: string): Promise<{ mime_type?: string; data?: string }> {
  // 修复：勿改回 (.+)$——贪婪量词跨多 MB base64 会撑爆 V8 正则栈（Maximum call stack size exceeded）。
  // 只匹配前缀，payload 用 slice 截取，避免跨超大 payload 做量词回溯。
  const m = /^data:([^;,]+)?;base64,/.exec(source);
  if (m) return { mime_type: m[1] || 'image/jpeg', data: source.slice(m[0].length) };
  const { bytes, mimeType } = await downloadImage(source);
  return { mime_type: mimeType, data: Buffer.from(bytes).toString('base64') };
}

/** 压缩 Gemini 失败体：去掉可能存在的 base64，只留 finishReason / 文本片段供排查。 */
function summarizeGeminiFailurePayload(payload: GeminiGenerateResponse) {
  const first = payload.candidates?.[0];
  const parts = first?.content?.parts ?? [];
  return {
    error: payload.error,
    promptFeedback: payload.promptFeedback,
    finishReason: first?.finishReason,
    candidateCount: payload.candidates?.length ?? 0,
    parts: parts.map((part) => {
      if (part.inlineData?.data || part.inline_data?.data) return { type: 'image' as const };
      if (part.text) return { type: 'text' as const, text: part.text.slice(0, 200) };
      return { type: 'other' as const };
    }),
  };
}

/**
 * Gemini 可能 HTTP 200 仍因安全策略无图：promptFeedback.blockReason 或 candidate finishReason。
 * 须在取图前识别，避免落成「服务暂不可用」。
 */
function isGeminiSafetyBlocked(payload: GeminiGenerateResponse): boolean {
  if (payload.promptFeedback?.blockReason === 'SAFETY') return true;
  return (payload.candidates ?? []).some(
    (candidate) => candidate.finishReason === 'SAFETY' || candidate.finishReason === 'IMAGE_SAFETY',
  );
}

/** 老张生图失败打服务端日志（含出站尺寸）；payload 摘要避免把整段 base64 刷进终端。 */
function logLaozhangFailure(
  reason: string,
  fields: {
    modelId: string;
    status: number;
    size?: string;
    aspectRatio?: string;
    payload: unknown;
  },
) {
  console.error(`[laozhang] ${reason}`, fields);
}

/** 上游 451 或正文含 safety policy：Gemini 通道把安全拒绝从「服务不可用」里分开。 */
function isSafetyRejection(status: number, message?: string): boolean {
  if (status === 451) return true;
  return typeof message === 'string' && message.toLowerCase().includes('safety policy');
}

function resolveLaozhangCreds(): { apiKey: string; baseURL: string } {
  const creds = resolveCredentialFromSettings('laozhang');
  return { apiKey: creds.apiKey, baseURL: creds.baseUrl.replace(/\/$/, '') };
}

export const laozhangProvider: ImageProvider = {
  id: 'laozhang',
  async generate(req: ImageGenerateRequest): Promise<ImageGenerateResult> {
    const { apiKey, baseURL } = resolveLaozhangCreds();
    const spec = getImageSpec(req.modelId);

    // gpt-image 走 /v1/images/*；Gemini 走下方 generateContent（档位串 imageSize、inline_data）。
    if (isGptImageModel(req.modelId)) {
      return generateOpenAIImage(req, apiKey, baseURL, spec, 'laozhang');
    }

    // Gemini native generateContent 支持 imageSize 档位串（1K/2K/4K），按模型声明直传而非换算 WxH。
    const ratio = toGeminiAspectRatio(req.aspectRatio);

    // imageSize 仅认模型登记的档位串；WxH 或未知值回退到模型默认档位。
    const imageSize = resolveOutboundImageSize(req.size, undefined, spec);

    // 有参考图就追加 inline_data。生图的视觉参考同样要带上，不能只在改图时附图。
    // 官方 generateContent 支持多图 Part；老张 Nano Banana 原生格式亦支持多参考（最多约 14 张）。勿降级丢参考。
    const refs = (req.referenceImageDataUrls ?? []).filter(Boolean);
    const requestSignal = createRequestAbortSignal(req.abortSignal);

    const parts: GeminiRequestPart[] = [{ text: buildImagePrompt(req.prompt, req.transparent) }];
    for (const reference of refs) {
      parts.push({ inline_data: await toInlineData(reference) });
    }
    const body = {
      contents: [{ parts }],
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: {
          ...(ratio ? { aspectRatio: ratio } : {}),
          imageSize,
          ...(req.transparent ? { imageType: 'image/png' } : {}),
        },
      },
    };

    const response = await fetch(`${baseURL}/models/${req.modelId}:generateContent`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: requestSignal,
    });
    let payload: GeminiGenerateResponse = {};
    try {
      payload = (await response.json()) as GeminiGenerateResponse;
    } catch {
      payload = {};
    }

    if (!response.ok) {
      logLaozhangFailure('upstream error', {
        modelId: req.modelId,
        status: response.status,
        size: imageSize,
        aspectRatio: ratio,
        payload: summarizeGeminiFailurePayload(payload),
      });
      if (
        isSafetyRejection(response.status, payload.error?.message) ||
        isGeminiSafetyBlocked(payload)
      ) {
        throw new ImageSafetyRejectedError();
      }
      throw new Error('老张生图服务暂不可用');
    }

    // 修复：Gemini 常以 200 + SAFETY/无图拒绝，勿仅在 !ok 时识别，否则会误报服务不可用
    if (isGeminiSafetyBlocked(payload)) {
      logLaozhangFailure('safety blocked', {
        modelId: req.modelId,
        status: response.status,
        size: imageSize,
        aspectRatio: ratio,
        payload: summarizeGeminiFailurePayload(payload),
      });
      throw new ImageSafetyRejectedError();
    }

    const image = extractGeminiImage(payload);
    if (!image) {
      logLaozhangFailure('未返回图片', {
        modelId: req.modelId,
        status: response.status,
        size: imageSize,
        aspectRatio: ratio,
        payload: summarizeGeminiFailurePayload(payload),
      });
      throw new Error('老张生图未返回图片');
    }

    return { images: [image] };
  },
};

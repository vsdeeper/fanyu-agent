import { resolveCredentialFromSettings } from '@/app/api/chat/_server/request-settings';
import { getImageSpec } from '../image-spec';
import type { ImageGenerateRequest, ImageGenerateResult, ImageProvider } from '../types';
import { generateOpenAIImage } from './openai-images';

/**
 * API易 GPT Image：官转与官逆都走 OpenAI /v1/images/*。
 * 凭据只来自本轮 settings.providerConfigs 的 apiyi 行。
 */
function resolveApiyiCreds(): { apiKey: string; baseURL: string } {
  const creds = resolveCredentialFromSettings('apiyi');
  return { apiKey: creds.apiKey, baseURL: creds.baseUrl.replace(/\/$/, '') };
}

export const apiyiProvider: ImageProvider = {
  id: 'apiyi',
  async generate(req: ImageGenerateRequest): Promise<ImageGenerateResult> {
    const { apiKey, baseURL } = resolveApiyiCreds();
    return generateOpenAIImage(req, apiKey, baseURL, getImageSpec(req.modelId), 'apiyi');
  },
};

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IMAGE_TOOL_INTERRUPTED_ERROR } from '@/app/api/chat/_shared/tool-errors';
import { ImageSafetyRejectedError } from '@/app/api/images/_server/image-utils';

vi.mock('server-only', () => ({}));

const resolveImageRefs = vi.hoisted(() => vi.fn());
const resolveImageModelId = vi.hoisted(() => vi.fn(() => 'gpt-image-2.5-flare'));
const resolveImageSizeSetting = vi.hoisted(() => vi.fn(() => '2K'));
const resolveImageQualitySetting = vi.hoisted(() => vi.fn(() => 'high'));
const resolveImageProviderId = vi.hoisted(() => vi.fn(() => 'laozhang'));
const generateImageViaRouter = vi.hoisted(() => vi.fn());
const saveImageAsset = vi.hoisted(() =>
  vi.fn(async () => ({
    id: 'asset-1',
    modelId: 'gpt-image-2.5-flare',
    parentId: null,
  })),
);
const buildImageAssetUrl = vi.hoisted(() => vi.fn((id: string) => `/api/images/${id}`));

vi.mock('../resolve-image-refs', () => ({ resolveImageRefs }));
vi.mock('@/app/api/images/_server/router', () => ({
  resolveImageModelId,
  resolveImageSizeSetting,
  resolveImageQualitySetting,
  resolveImageProviderId,
  generateImageViaRouter,
}));
vi.mock('@/app/api/images/_server/assets', () => ({
  saveImageAsset,
  buildImageAssetUrl,
}));

import { generateImage } from './generate-image';

async function run(
  input: {
    mode: 'generate' | 'edit';
    prompt: string;
    sourceAssetIds?: string[];
    strategy?: 'merge' | 'batch';
  },
  abortSignal?: AbortSignal,
) {
  const toolInstance = generateImage.create({
    chatId: 'chat-1',
    pastedImageDataUrls: [],
    latestUserText: input.prompt,
  });
  return toolInstance.execute!(input, {
    toolCallId: 't1',
    messages: [],
    abortSignal,
    context: undefined,
  } as never);
}

function toolToModelOutput() {
  const toolInstance = generateImage.create({
    chatId: 'chat-1',
    pastedImageDataUrls: [],
    latestUserText: '',
  });
  return toolInstance.toModelOutput!;
}

beforeEach(() => {
  vi.clearAllMocks();
  resolveImageModelId.mockReturnValue('gpt-image-2.5-flare');
  resolveImageSizeSetting.mockReturnValue('2K');
  resolveImageQualitySetting.mockReturnValue('high');
  generateImageViaRouter.mockResolvedValue({
    images: [{ bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png' }],
  });
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('generate_image tool', () => {
  it('一开始就中断时返回中断错误', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(run({ mode: 'generate', prompt: '一只猫' }, controller.signal)).resolves.toEqual({
      ok: false,
      error: IMAGE_TOOL_INTERRUPTED_ERROR,
    });
    expect(generateImageViaRouter).not.toHaveBeenCalled();
  });

  it('改图解析源图失败时原样返回错误', async () => {
    resolveImageRefs.mockResolvedValue({ error: '请将要修改的图复制粘贴到对话框后再试' });
    await expect(run({ mode: 'edit', prompt: '改暖色', sourceAssetIds: ['a1'] })).resolves.toEqual({
      ok: false,
      error: '请将要修改的图复制粘贴到对话框后再试',
    });
    expect(generateImageViaRouter).not.toHaveBeenCalled();
  });

  it('上游安全拒绝时返回审核文案并带上 modelId', async () => {
    generateImageViaRouter.mockRejectedValue(new ImageSafetyRejectedError());
    await expect(run({ mode: 'generate', prompt: '一只猫' })).resolves.toEqual({
      ok: false,
      error: '这张图未通过安全审核，请调整画面描述后重试',
      modelId: 'gpt-image-2.5-flare',
      modelLabel: 'GPT Image 2.5 Flare（官转）',
    });
  });

  it('上游未返回图片时失败并带上 modelId', async () => {
    generateImageViaRouter.mockResolvedValue({ images: [] });
    await expect(run({ mode: 'generate', prompt: '一只猫' })).resolves.toEqual({
      ok: false,
      error: '生图服务未返回图片',
      modelId: 'gpt-image-2.5-flare',
      modelLabel: 'GPT Image 2.5 Flare（官转）',
    });
  });

  it('生图成功时落盘并返回带 url 的 assets', async () => {
    await expect(run({ mode: 'generate', prompt: '一只猫' })).resolves.toEqual({
      ok: true,
      assets: [
        {
          assetId: 'asset-1',
          url: '/api/images/asset-1',
          modelId: 'gpt-image-2.5-flare',
          parentId: null,
        },
      ],
      modelId: 'gpt-image-2.5-flare',
      modelLabel: 'GPT Image 2.5 Flare（官转）',
    });
    expect(saveImageAsset).toHaveBeenCalledTimes(1);
    expect(buildImageAssetUrl).toHaveBeenCalledWith('asset-1');
  });

  it('路由返回后若已中断则不落盘', async () => {
    const controller = new AbortController();
    generateImageViaRouter.mockImplementation(async () => {
      controller.abort();
      return { images: [{ bytes: new Uint8Array([1]), mimeType: 'image/png' }] };
    });
    await expect(run({ mode: 'generate', prompt: '一只猫' }, controller.signal)).resolves.toEqual({
      ok: false,
      error: IMAGE_TOOL_INTERRUPTED_ERROR,
      modelId: 'gpt-image-2.5-flare',
      modelLabel: 'GPT Image 2.5 Flare（官转）',
    });
    expect(saveImageAsset).not.toHaveBeenCalled();
  });

  it('batch 中途中断时不落盘', async () => {
    const controller = new AbortController();
    resolveImageRefs.mockResolvedValue({
      dataUrls: ['data:image/png;base64,aa', 'data:image/png;base64,bb'],
      parentIds: ['p1', 'p2'],
    });
    generateImageViaRouter.mockImplementation(async () => {
      controller.abort();
      return { images: [{ bytes: new Uint8Array([1]), mimeType: 'image/png' }] };
    });
    await expect(
      run(
        {
          mode: 'edit',
          prompt: '改暖色',
          sourceAssetIds: ['a1', 'a2'],
          strategy: 'batch',
        },
        controller.signal,
      ),
    ).resolves.toEqual({
      ok: false,
      error: IMAGE_TOOL_INTERRUPTED_ERROR,
      modelId: 'gpt-image-2.5-flare',
      modelLabel: 'GPT Image 2.5 Flare（官转）',
    });
    expect(saveImageAsset).not.toHaveBeenCalled();
  });

  it('未知上游错误时返回服务暂不可用', async () => {
    generateImageViaRouter.mockRejectedValue(new Error('upstream down'));
    await expect(run({ mode: 'generate', prompt: '一只猫' })).resolves.toEqual({
      ok: false,
      error: '生图服务暂不可用，请稍后重试',
      modelId: 'gpt-image-2.5-flare',
      modelLabel: 'GPT Image 2.5 Flare（官转）',
    });
  });

  it('toModelOutput 失败文案不含 url；成功摘要含 assetId 且不含 Markdown 图', () => {
    const toModelOutput = toolToModelOutput();
    expect(toModelOutput({ output: { ok: false, error: 'boom' } } as never)).toEqual({
      type: 'text',
      value: '生图失败：boom',
    });

    const success = toModelOutput({
      output: {
        ok: true,
        assets: [
          {
            assetId: 'asset-1',
            url: '/api/images/asset-1',
            modelId: 'gpt-image-2.5-flare',
            parentId: null,
          },
        ],
        modelId: 'gpt-image-2.5-flare',
      },
    } as never) as { type: string; value: string };
    expect(success.type).toBe('text');
    expect(success.value).toContain('asset-1');
    expect(success.value).not.toContain('/api/images/asset-1');
    expect(success.value).not.toContain('![');
  });

  it('toModelOutput 兼容旧落盘的单 assetId', () => {
    const toModelOutput = toolToModelOutput();
    const result = toModelOutput({
      output: { ok: true, assetId: 'old-asset' },
    } as never) as { value: string };
    expect(result.value).toContain('old-asset');
  });
});

import { tool } from 'ai';
import { z } from 'zod';

import { buildImageAssetUrl, saveImageAsset } from '@/app/api/images/_server/assets';
import { getImageModelProfile } from '@/app/api/images/_server/registry';
import {
  isImageAbortError,
  isImageSafetyRejectedError,
} from '@/app/api/images/_server/image-utils';
import {
  generateImageViaRouter,
  resolveImageModelId,
  resolveImageProviderId,
  resolveImageQualitySetting,
  resolveImageSizeSetting,
} from '@/app/api/images/_server/router';
import {
  describeImageQuality,
  describeImageSize,
  getImageSpec,
  IMAGE_ASPECT_RATIO_AUTO,
  IMAGE_ASPECT_RATIOS,
  IMAGE_QUALITY_VALUES,
  isValidImageSize,
  resolveImageQuality,
} from '@/app/api/images/_server/image-spec';
import { IMAGE_TOOL_INTERRUPTED_ERROR } from '@/app/api/chat/_shared/tool-errors';
import type { ImagePurpose } from '@/app/api/chat/_shared/types';
import { listImageGroupingSkillIds } from '@/lib/skills/server/registry';
import { resolveImageRefs, type ResolvedImageRefs } from '../resolve-image-refs';
import type { AgentToolDefinition } from '../types';
import { normalizeImageAssets } from './legacy-output';

const SIZE_FORMAT_PATTERN = /^\d+(?:\.\d+)?K$|^\d+x\d+$/i;
const ASPECT_RATIO_PATTERN = /^(auto|\d+:\d+)$/i;

/** 生图失败（非用户中断）打服务端日志；面向用户的文案仍走工具 output。 */
function logImageToolFailure(fields: {
  error: string;
  mode: string;
  modelId?: string;
  size?: string;
  cause?: unknown;
}) {
  console.error('[generate_image]', fields);
}

export type ImageToolAsset = {
  assetId: string;
  url: string;
  modelId: string;
  parentId: string | null;
};

export type ImageToolSuccess = {
  ok: true;
  assets: ImageToolAsset[];
  /** 本轮实际出图模型（env 解析结果）；供思考区展示，勿与 LLM 入参混淆 */
  modelId: string;
  /** 模型可读名；有则思考区优先展示 label */
  modelLabel?: string;
  // 旧落盘形状：重构前成功 part 为 { ok:true, assetId, url }，无 assets 数组。保留可选字段供兼容读取。
  assetId?: string;
  url?: string;
  // 图片类型标记：模型显式传入，供前端按类型分组展示；无关场景不传则省略
  type?: ImagePurpose;
  // 本回合激活了「声明分组能力」的 skill 时为 true，前端据此启用分类渲染
  imageGrouping?: boolean;
};

export type ImageToolFailure = {
  ok: false;
  error: string;
  /** 已解析出模型时附带，便于失败态思考区仍能展示真实模型 */
  modelId?: string;
  modelLabel?: string;
};

export type ImageToolResult = ImageToolSuccess | ImageToolFailure;

/**
 * type 入参归一表：形码（main/detail/marketing）与中文别名都映射到内码；未知值丢弃（undefined）。
 * 用 Map 而非普通对象字面量：对象会从 Object.prototype 继承 constructor/toString 等键，
 * 模型误传这类值会命中继承的函数而非 undefined，导致 type 污染 output 后又被 JSON 静默丢弃。
 */
const IMAGE_PURPOSE_ALIASES = new Map<string, ImagePurpose>([
  ['main', 'main'],
  ['detail', 'detail'],
  ['marketing', 'marketing'],
  ['主图', 'main'],
  ['商品主图', 'main'],
  ['详情图', 'detail'],
  ['商品详情图', 'detail'],
  ['详情', 'detail'],
  ['营销图', 'marketing'],
]);

/** 归一图片类型：trim + 小写（中文不受影响），命中别名表才返回内码；未知值返回 undefined（正常出图，仅不参与分组） */
function normalizeImagePurpose(type: string | undefined): ImagePurpose | undefined {
  if (!type) return undefined;
  return IMAGE_PURPOSE_ALIASES.get(type.trim().toLowerCase());
}

/** 思考区展示用：把已解析的 modelId 配上可读 label */
function modelDisplayFields(modelId: string): { modelId: string; modelLabel?: string } {
  return { modelId, modelLabel: getImageModelProfile(modelId)?.label };
}

/**
 * 按当前生图/改图模型的尺寸规格生成工具使用规则。
 */
function getImageSystemHint(): string {
  const generateModel = resolveImageModelId({ mode: 'generate' });
  const editModel = resolveImageModelId({ mode: 'edit' });
  const modelLine =
    editModel === generateModel
      ? `- 生图/改图模型：全局设置为 ${generateModel}，绝对优先，勿改`
      : `- 生图模型：全局设置为 ${generateModel}，绝对优先，勿改\n- 改图模型：全局设置为 ${editModel}，绝对优先，勿改`;
  const spec = getImageSpec(generateModel);
  const presets = spec.size.presets.join('/');
  const sizeLine =
    spec.minPixels != null && spec.maxPixels != null
      ? `- 生图尺寸只传 ${presets}，或总像素 ${spec.minPixels} ~ ${spec.maxPixels} 的 WIDTHxHEIGHT（默认 ${spec.size.default}）`
      : `- 生图尺寸只传 ${presets}（默认 ${spec.size.default}）`;
  const seeSourceLine =
    '- 有源图且改图/按图生图指令依赖画面内容（复刻风格、改文字、提取局部、指定元素）时：先看清源图画面，再按所见调用本工具';
  return `生图工具使用规则：
- 用户明确要求生成/绘制/出图时调用 generate_image，mode=generate
- 用户要求修改图片时调用 generate_image，mode=edit
- 仅讨论如何画、不请求出图时不要调用
${seeSourceLine}
- 用户本轮消息含图片附件并要求修改时：mode=edit，服务端优先使用该附件作源图，无需传 sourceAssetIds
- 用户贴了多张图并要求「把这些图一起合成一张」时：strategy=merge（多个参考合并成一张）；要求「把这几张各自都改成 X」时：必传 strategy=batch（每张各出一张新图），漏传会静默合成一张、用户多张请求被缩水
- 只对多张做批改或合成，必传 pastedImageIndexes 指认参考（0 基，0=第一张）；省略时服务端只用第一张，不会自动用全部。多参考按顺序在 prompt 说明图片用途（如「第1张作场景、第2张是主体」）
- 改刚生成的图：mode=edit，尽量传 sourceAssetIds（上一轮 tool 结果已含 assetId）；未传则服务端使用 working image
- 用户说「改上面那张 / 第二张」且无法对应到已知 assetId、用户也未贴图时：不要猜测、不要调用 edit，请用户将要修改的图复制粘贴到对话框后再试
- 生图成功后界面会自动展示图片；汇总回复时只用文字说明，勿在正文中插入 Markdown 图片或 URL
- 给用户的汇总文字不要出现 assetId、模型 id、图片 URL、/api/images 链接等内部标识；这些仅供工具入参（sourceAssetIds / assetId）内部复用，用户不关心也不懂。确需说明来源或所用模型时用用户能懂的说法（如「你上传的参考图」「写实商拍模型」），不要写出模型 id 或资产 id
- 用户明确要求透明背景、去底、抠图或 PNG alpha 时：transparent=true（GPT Image 2.5 原生支持透明 PNG）；未要求时不要传 true
- 生成应用图标 / App Icon / logo / 标志 / 品牌标识等需要「方形满铺」的图时：prompt 必须写明背景为单一纯色、满铺到画布四边、无内缩白边/留白、无圆角或超椭圆、无投影/发光/描边边框、无纹理；图形居中置于中央约 80% 安全区。此类图标默认不透明（勿设 transparent=true），仅用户明确要透明背景时才设 true
- 只在用户明确要求改变画面尺寸或比例时才传 size / aspectRatio（如「改成横版」「放大到 4K」）；不传 size 时用对话设置中的生图/改图尺寸，改图不传 aspectRatio 时仍保持源图比例
- 当前 skill 需要按类型分组展示图片时，每次调用显式传 type（如 main / detail / marketing）；不需要分组则不要传
${modelLine}
${sizeLine}`;
}

/** size 参数描述：按全局生图模型规格说明 */
function getSizeFieldDescribe(): string {
  const configured = resolveImageModelId({ mode: 'generate' });
  return `${describeImageSize(getImageSpec(configured))}；不传时用对话设置中的生图/改图尺寸；改图不传比例时仍保持源图比例`;
}

/** quality 参数描述：按全局生图模型质量规格说明；仅支持 quality 的模型生效 */
function getQualityFieldDescribe(): string {
  const configured = resolveImageModelId({ mode: 'generate' });
  return `${describeImageQuality(getImageSpec(configured))}；不传时用对话设置中的生图/改图质量；不支持 quality 的模型请在 prompt 用文字表达画质要求`;
}

const PASTE_IMAGE_EDIT_HINT =
  '本轮用户消息含图片附件，edit 将使用这些附件作源图（第一张为默认源，可传 pastedImageIndexes 指定某几张，strategy 决定合成一张还是每张各一张）；若改图依赖画面内容，先看清附件画面再调用本工具。';

function getPasteImageEditHint(): string {
  return PASTE_IMAGE_EDIT_HINT;
}

/** 创建 generate_image：出图或改图（支持多参考合成/批量），成功后逐张落盘为会话图片资产。 */
function createGenerateImageTool(
  chatId: string,
  pastedImageDataUrls?: string[],
  activatedSkillIds?: string[],
  stickySkillIds?: string[],
) {
  // 本会话是否有「声明分组能力」的 skill：以「本轮激活 ∪ 会话粘滞」判定。
  // 只用本轮激活会漏掉 follow-up 回合；会话粘滞（metadata.skillIds）只增不减，覆盖此类回合。
  const groupingSkillIds = new Set([...(activatedSkillIds ?? []), ...(stickySkillIds ?? [])]);
  const imageGrouping = [...groupingSkillIds].some((id) => listImageGroupingSkillIds().has(id));
  return tool({
    description:
      '根据描述生成或编辑图片。仅在用户明确要求出图或改图时调用；讨论绘画技巧时不要调用。',
    inputSchema: z.object({
      mode: z.enum(['generate', 'edit']).describe('generate=新图；edit=基于已有图修改'),
      prompt: z.string().min(1).describe('详细生图或改图描述；多参考时按顺序说明各图用途'),
      // 模型由 env 绝对决定，不收 LLM 入参，避免思考区展示与真实出图不一致
      sourceAssetIds: z
        .array(z.string())
        .optional()
        .describe('edit 时源图 assetId（历史生成图）；省略则以本轮粘贴图或 working image 为准'),
      pastedImageIndexes: z
        .array(z.number().min(0))
        .optional()
        .describe(
          'edit 时引用本轮粘贴图的 0 基序号（0=第一张）；省略时服务端只用第一张，不会自动用全部',
        ),
      strategy: z
        .enum(['merge', 'batch'])
        .optional()
        .describe(
          '仅 mode=edit 且多张参考时生效，必传：merge=多参考合成一张；batch=多张各出一张新图。漏传会静默按 merge 合成',
        ),
      size: z
        .string()
        .regex(SIZE_FORMAT_PATTERN, '尺寸须为档位（如 2K、4K）或宽x高像素（如 2048x2048）')
        .optional()
        .describe(getSizeFieldDescribe()),
      aspectRatio: z
        .string()
        .regex(ASPECT_RATIO_PATTERN, '宽高比须为 auto 或 WIDTH:HEIGHT（如 3:2、16:9）')
        .optional()
        .describe(
          `生图宽高比；不传或传 ${IMAGE_ASPECT_RATIO_AUTO} 时，改图保持源图比例、生图交由模型自选；可选 ${IMAGE_ASPECT_RATIOS.join('、')} 等`,
        ),
      transparent: z
        .boolean()
        .optional()
        .describe(
          '仅当用户明确要求透明背景、去底、抠图或 PNG alpha 时为 true；GPT Image 2.5（flare/sunburst）原生支持透明 PNG',
        ),
      quality: z.enum(IMAGE_QUALITY_VALUES).optional().describe(getQualityFieldDescribe()),
      type: z
        .string()
        .optional()
        .describe(
          '图片类型（仅当前流程需要分组展示时必传，如 main/detail/marketing）：每次调用标注该张图的类型，供前端分组；不需要分组则不要传',
        ),
    }),
    execute: async (
      {
        mode,
        prompt,
        sourceAssetIds,
        pastedImageIndexes,
        strategy,
        size,
        aspectRatio,
        transparent,
        quality,
        type,
      },
      { abortSignal },
    ): Promise<ImageToolResult> => {
      let modelId: string | undefined;
      let resolvedSize: string | undefined;
      try {
        if (abortSignal?.aborted) {
          return { ok: false, error: IMAGE_TOOL_INTERRUPTED_ERROR };
        }

        let refs: ResolvedImageRefs = { dataUrls: [], parentIds: [] };
        if (mode === 'edit') {
          const resolved = await resolveImageRefs({
            chatId,
            pastedImageDataUrls,
            sourceAssetIds,
            pastedImageIndexes,
          });
          if ('error' in resolved) {
            logImageToolFailure({ error: resolved.error, mode });
            return { ok: false, error: resolved.error };
          }
          refs = resolved;
        }

        // 模型 id 一律来自 ALS 对话设置（generate / edit 各自字段）
        modelId = resolveImageModelId({ mode });

        const spec = getImageSpec(modelId);
        // 工具入参优先；未传时用对话设置档位。改图因此不再抄源图像素尺寸，比例仍由后续几何继承补上。
        const requestedSize = size ?? resolveImageSizeSetting({ mode });
        resolvedSize =
          requestedSize && isValidImageSize(requestedSize, spec)
            ? requestedSize.trim()
            : requestedSize
              ? spec.size.default
              : undefined;
        if (requestedSize && resolvedSize !== requestedSize.trim()) {
          console.warn(
            `[generate_image] size 已按模型规格回退: "${requestedSize}" -> "${resolvedSize}"`,
          );
        }
        // 质量档位：工具入参优先，否则用对话设置生图/改图默认；仅支持 quality 的模型透传
        const resolvedQuality = resolveImageQuality(
          quality ?? resolveImageQualitySetting({ mode }),
          spec,
        );

        // 大小写不敏感归一 'auto' -> undefined，避免把 'Auto' 当比例串传上游
        const normalizedAspectRatio =
          aspectRatio?.toLowerCase() === IMAGE_ASPECT_RATIO_AUTO ? undefined : aspectRatio;

        // 图片类型归一：形码/中文别名 → 内码；未知值丢为 undefined（正常出图，仅不参与类型分组）
        const normalizedType = normalizeImagePurpose(type);

        const profile = getImageModelProfile(modelId);
        console.info(
          `[generate_image] model=${modelId} provider=${resolveImageProviderId(modelId, mode)} label=${profile?.label ?? '?'} mode=${mode} strategy=${strategy ?? (mode === 'edit' && refs.dataUrls.length > 1 ? 'merge' : '-')} refs=${refs.dataUrls.length} size=${resolvedSize ?? '默认'} aspectRatio=${normalizedAspectRatio ?? IMAGE_ASPECT_RATIO_AUTO} quality=${resolvedQuality ?? '默认'}`,
        );

        // batch：多张各出一张。每张单独走一次 i2i，parentId 挂各自源；中断即停。
        // 先全部生成再统一落盘：若中途中断，不会留下带 message part 引用的孤儿资产，也不会把 working image 指向半成品。
        if (mode === 'edit' && strategy === 'batch' && refs.dataUrls.length > 1) {
          const generated: Array<{ bytes: Uint8Array; mimeType: string; parentId: string | null }> =
            [];
          for (let i = 0; i < refs.dataUrls.length; i++) {
            if (abortSignal?.aborted) {
              return {
                ok: false,
                error: IMAGE_TOOL_INTERRUPTED_ERROR,
                ...modelDisplayFields(modelId),
              };
            }
            const result = await generateImageViaRouter({
              modelId,
              prompt,
              mode: 'edit',
              referenceImageDataUrls: [refs.dataUrls[i]],
              size: resolvedSize,
              quality: resolvedQuality,
              aspectRatio: normalizedAspectRatio,
              transparent,
              abortSignal,
            });
            if (abortSignal?.aborted) {
              return {
                ok: false,
                error: IMAGE_TOOL_INTERRUPTED_ERROR,
                ...modelDisplayFields(modelId),
              };
            }
            const first = result.images[0];
            if (!first) {
              logImageToolFailure({
                error: '生图服务未返回图片',
                mode,
                modelId,
                size: resolvedSize,
              });
              return {
                ok: false,
                error: '生图服务未返回图片',
                ...modelDisplayFields(modelId),
              };
            }
            generated.push({
              bytes: first.bytes,
              mimeType: first.mimeType,
              parentId: refs.parentIds[i],
            });
          }
          const assets: ImageToolAsset[] = [];
          for (const item of generated) {
            const asset = await saveImageAsset({
              chatId,
              parentId: item.parentId,
              modelId,
              prompt,
              bytes: item.bytes,
              mimeType: item.mimeType,
            });
            assets.push({
              assetId: asset.id,
              url: buildImageAssetUrl(asset.id),
              modelId: asset.modelId,
              parentId: asset.parentId,
            });
          }
          return {
            ok: true,
            assets,
            ...modelDisplayFields(modelId),
            type: normalizedType,
            imageGrouping: imageGrouping || undefined,
          };
        }

        // merge / generate / 单参考：一次调用
        const result = await generateImageViaRouter({
          modelId,
          prompt,
          mode,
          referenceImageDataUrls: refs.dataUrls.length ? refs.dataUrls : undefined,
          size: resolvedSize,
          quality: resolvedQuality,
          aspectRatio: normalizedAspectRatio,
          transparent,
          abortSignal,
        });

        // 请求已中断则不落盘，避免无消息引用的孤儿图
        if (abortSignal?.aborted) {
          return { ok: false, error: IMAGE_TOOL_INTERRUPTED_ERROR, ...modelDisplayFields(modelId) };
        }

        const first = result.images[0];
        if (!first) {
          logImageToolFailure({
            error: '生图服务未返回图片',
            mode,
            modelId,
            size: resolvedSize,
          });
          return { ok: false, error: '生图服务未返回图片', ...modelDisplayFields(modelId) };
        }

        const asset = await saveImageAsset({
          chatId,
          parentId: refs.parentIds[0] ?? null,
          modelId,
          prompt,
          bytes: first.bytes,
          mimeType: first.mimeType,
        });

        return {
          ok: true,
          assets: [
            {
              assetId: asset.id,
              url: buildImageAssetUrl(asset.id),
              modelId: asset.modelId,
              parentId: asset.parentId,
            },
          ],
          ...modelDisplayFields(modelId),
          type: normalizedType,
          imageGrouping: imageGrouping || undefined,
        };
      } catch (err) {
        if (abortSignal?.aborted) {
          return {
            ok: false,
            error: IMAGE_TOOL_INTERRUPTED_ERROR,
            ...(modelId ? modelDisplayFields(modelId) : {}),
          };
        }
        if (isImageAbortError(err)) {
          logImageToolFailure({
            error: '生图超时，请稍后重试',
            mode,
            modelId,
            size: resolvedSize,
          });
          return {
            ok: false,
            error: '生图超时，请稍后重试',
            ...(modelId ? modelDisplayFields(modelId) : {}),
          };
        }
        if (isImageSafetyRejectedError(err)) {
          return {
            ok: false,
            error: err.message,
            ...(modelId ? modelDisplayFields(modelId) : {}),
          };
        }
        logImageToolFailure({
          error: '生图服务暂不可用，请稍后重试',
          mode,
          modelId,
          size: resolvedSize,
          cause: err,
        });
        return {
          ok: false,
          error: '生图服务暂不可用，请稍后重试',
          ...(modelId ? modelDisplayFields(modelId) : {}),
        };
      }
    },
    // 修复：execute 完整 output 供 UI part 落盘；toModelOutput 不含 url，避免主模型正文重复写 ![]()
    // 兼容旧落盘形状：重构前成功 part 为 { ok:true, assetId }（无 assets 数组），
    // convertToModelMessages 重读旧会话时会走到这里，需归一，否则 output.assets.map 崩。
    toModelOutput: ({ output }) => {
      if (!output.ok) {
        return { type: 'text', value: `生图失败：${output.error}` };
      }
      const assetIds = normalizeImageAssets(output).map((asset) => asset.assetId);
      const count = assetIds.length;
      if (count === 0) {
        return {
          type: 'text',
          value:
            '图片已生成，但未返回 assetId。界面会自动展示，请用简短文字向用户说明，不要在正文中插入 Markdown 图片。',
        };
      }
      const idsText = assetIds.join('、');
      return {
        type: 'text',
        value:
          count > 1
            ? `已生成 ${count} 张图片。assetId（${idsText}）仅供后续 tool 调用：改图时放入 sourceAssetIds 即可；不要在给用户的正文中展示、复述这些 id 或模型 id。界面会自动展示图片，请用简短文字向用户说明，勿在正文中插入 Markdown 图片、图片 URL 或 /api/images 链接。`
            : `图片已生成。assetId（${idsText}）仅供后续 tool 调用：改图时放入 sourceAssetIds 即可；不要在给用户的正文中展示、复述该 id 或模型 id。界面会自动展示图片，请用简短文字向用户说明，勿在正文中插入 Markdown 图片、图片 URL 或 /api/images 链接。`,
      };
    },
  });
}

export const generateImage: AgentToolDefinition = {
  id: 'generate_image',
  create: ({ chatId, pastedImageDataUrls, activatedSkillIds, stickySkillIds }) =>
    createGenerateImageTool(chatId, pastedImageDataUrls, activatedSkillIds, stickySkillIds),
  getHint: getImageSystemHint,
  getPasteHint: getPasteImageEditHint,
};

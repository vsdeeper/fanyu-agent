import 'server-only';

import type { ImageTextPlanRequest } from '../_shared/types';

type BuildPlanPromptOptions = {
  /** 已从 TXT/MD 抽出的正文；空串表示无可用文本素材。 */
  documentsText?: string;
  /** PDF 附件份数；由调用方另作多模态 file part。 */
  pdfCount?: number;
};

/** 把素材说明与可选内容拼成图文卡片提示。图片与 PDF 由调用方另作多模态附件。 */
export function buildPlanPrompt(
  body: ImageTextPlanRequest,
  options: BuildPlanPromptOptions = {},
): string {
  const lines: string[] = [];
  const materialCount = body.materialDataUrls.length;
  const documentsText = options.documentsText?.trim();
  const pdfCount = options.pdfCount ?? 0;
  const content = body.content?.trim();
  const hasTextDocuments = Boolean(documentsText);
  const hasFileMaterials = hasTextDocuments || pdfCount > 0;

  if (materialCount > 0) {
    lines.push(
      `【素材图】共 ${materialCount} 张，见附件。请根据图中文字生成图文卡片正文：措辞沿用图中原句，只屏蔽违规点。不要补充图中没有的内容，也不要描述版面。`,
    );
  }

  if (hasTextDocuments) {
    lines.push('【文本素材】', documentsText!);
  }

  if (pdfCount > 0) {
    lines.push(
      `【PDF 素材】共 ${pdfCount} 份，见附件。请根据 PDF 正文生成图文卡片内容，措辞沿用原文，只屏蔽违规点。`,
    );
  }

  if (content) {
    lines.push('【内容】', content);
  }

  const planRequirement = body.planRequirement?.trim();
  if (planRequirement) {
    lines.push('【我的要求】', planRequirement);
  }

  if (materialCount === 0 && !hasFileMaterials && content) {
    lines.push(
      '未上传素材图与素材文件：请完全依据【内容】生成图文卡片正文，措辞沿用原文，只屏蔽违规点。',
    );
  } else if (materialCount === 0 && hasFileMaterials && !content) {
    lines.push(
      '未上传素材图、未填写内容：请只根据素材文件生成图文卡片正文，措辞沿用原文，只屏蔽违规点。',
    );
  } else if (materialCount > 0 && !hasFileMaterials && !content) {
    lines.push('未上传素材文件、未填写内容：请只根据素材图生成图文卡片正文。');
  }

  lines.push(
    '请根据上述素材生成 Markdown 图文卡片正文：第一行 # 主标题用素材自己的标题（穴名后的原话一并写入，标题不要拼音）。不要另写摘要或 `>` 引用。按素材层次用 ## 分节，不要自拟素材里没有的小节名。正文用素材原句，只删除违规点。不要 JSON，不要视觉风格，不要生图提示词，成品勿出现「素材」二字。',
  );
  return lines.join('\n');
}

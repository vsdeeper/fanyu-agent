import type { ImageQualityValue } from '@/app/api/chat/_shared/chat-settings';

const LABEL_TO_QUALITY: Record<string, ImageQualityValue> = {
  低质量: 'low',
  中等质量: 'medium',
  高质量: 'high',
  超高质量: 'xhigh',
  最高质量: 'max',
  low: 'low',
  medium: 'medium',
  high: 'high',
  xhigh: 'xhigh',
  max: 'max',
};

/** 逗号分隔参数里允许单独出现的档位。不含 high/low/medium，避免英文正文误伤。 */
const BARE_TOKENS = new Set([
  '低质量',
  '中等质量',
  '高质量',
  '超高质量',
  '最高质量',
  'xhigh',
  'max',
]);

const TIER_GROUP = '低质量|中等质量|高质量|超高质量|最高质量|xhigh|max|high|medium|low';

function toQuality(token: string): ImageQualityValue | undefined {
  return LABEL_TO_QUALITY[token] ?? LABEL_TO_QUALITY[token.toLowerCase()];
}

/**
 * 从用户本轮原文识别显式质量档。
 * 只认「质量/画质/quality + 档位」、「用/改成 + 中文档位」，以及逗号分隔的单独档位（如「2K，3:4，最高质量」）。
 * 未识别返回 undefined，调用方回退对话设置。正文里的「高质量」不会命中。
 */
export function parseExplicitImageQuality(text: string | undefined): ImageQualityValue | undefined {
  if (!text?.trim()) return undefined;

  const directed = new RegExp(
    `(?:画质|质量|(?:^|[^a-zA-Z])quality)\\s*(?:用|为|改成|调成|设为|设成|调到|到|是|[:：=])?\\s*(${TIER_GROUP})`,
    'i',
  ).exec(text);
  if (directed?.[1]) {
    const quality = toQuality(directed[1]);
    if (quality) return quality;
  }

  const commanded = /(?:用|改成|调成|设为|设成)\s*(低质量|中等质量|高质量|超高质量|最高质量)/.exec(
    text,
  );
  if (commanded?.[1]) return toQuality(commanded[1]);

  for (const segment of text.split(/[，,、]/)) {
    const token = segment.trim();
    const key = BARE_TOKENS.has(token) ? token : token.toLowerCase();
    if (BARE_TOKENS.has(key)) return toQuality(key);
  }

  return undefined;
}

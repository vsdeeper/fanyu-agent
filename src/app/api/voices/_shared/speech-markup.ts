/**
 * 声音朗读正文里的停顿标记。
 * 只在合成前编译成百炼 SSML；图里和大模型提示词不走这里。
 *
 * 停顿用 SSML `<break/>`，且需 enable_ssml=true。
 */

/** 工具栏预设停顿（毫秒）。 */
export const SPEECH_PAUSE_PRESETS_MS = [300, 500, 1000, 2000] as const;

/** 匹配 [[pause:123]] 等产品标记。 */
const MARKUP_RE = /\[\[([^\]]+)\]\]/g;

export type CompiledSpeechMarkup = {
  /** 送给供应商的正文（普通文本，或完整 SSML）。 */
  text: string;
  /** 含合法停顿时为 true。 */
  enableSsml: boolean;
};

/** 写入朗读文字的停顿标记。 */
export function speechPauseToken(ms: number): string {
  return `[[pause:${ms}]]`;
}

export type SpeechMarkupInsertion = {
  text: string;
  caret: number;
};

/**
 * 在光标或选区处插入停顿标记。
 * 行内插入，不额外加换行（和提示词变量占位不同）。
 */
export function insertSpeechMarkup(
  text: string,
  token: string,
  start: number,
  end: number,
): SpeechMarkupInsertion {
  const length = text.length;
  const clamp = (value: number) =>
    Math.min(Math.max(0, Number.isFinite(value) ? value : length), length);
  let from = clamp(start);
  let to = clamp(end);
  if (from > to) [from, to] = [to, from];
  return {
    text: `${text.slice(0, from)}${token}${text.slice(to)}`,
    caret: from + token.length,
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 把产品停顿标记编译成百炼可合成的正文。
 * - 无合法停顿 → 原文，不开 SSML
 * - 有合法停顿 → `<speak>` + `<break/>`，开 SSML
 * - 未知 `[[…]]` 原样保留
 */
export function compileSpeechMarkup(source: string): CompiledSpeechMarkup {
  let hasPause = false;
  const stream: Array<{ kind: 'text'; text: string } | { kind: 'break'; ms: number }> = [];
  let last = 0;

  for (const match of source.matchAll(MARKUP_RE)) {
    const full = match[0];
    const inner = match[1] ?? '';
    const index = match.index ?? 0;
    if (index > last) stream.push({ kind: 'text', text: source.slice(last, index) });
    last = index + full.length;

    const pauseMatch = /^pause:(\d+)$/.exec(inner);
    if (pauseMatch) {
      const ms = Number(pauseMatch[1]);
      if (Number.isInteger(ms) && ms >= 50 && ms <= 10_000) {
        hasPause = true;
        stream.push({ kind: 'break', ms });
        continue;
      }
    }

    stream.push({ kind: 'text', text: full });
  }
  if (last < source.length) stream.push({ kind: 'text', text: source.slice(last) });

  if (!hasPause) {
    const text = stream.map((item) => (item.kind === 'text' ? item.text : '')).join('');
    return { text, enableSsml: false };
  }

  const ssmlBody = stream
    .map((item) => {
      if (item.kind === 'break') return `<break time="${item.ms}ms"/>`;
      return escapeXml(item.text);
    })
    .join('');
  return { text: `<speak>${ssmlBody}</speak>`, enableSsml: true };
}

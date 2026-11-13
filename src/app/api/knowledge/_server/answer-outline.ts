const FENCE_RE = /^\s*(```|~~~)/;
const HEADING_RE = /^\s{0,3}#{1,3}\s+(.+?)\s*#*\s*$/;

/**
 * 按顺序取出答案里的一到三级 Markdown 标题，去掉强调符号。
 * 代码块里的 `#` 多半是注释，不算标题。
 */
export function listMarkdownHeadings(content: string): string[] {
  const headings: string[] = [];
  let inFence = false;
  for (const line of content.split('\n')) {
    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = HEADING_RE.exec(line);
    if (!match) continue;
    const text = match[1].replace(/[*_`]/g, '').trim();
    if (text) headings.push(text);
  }
  return headings;
}

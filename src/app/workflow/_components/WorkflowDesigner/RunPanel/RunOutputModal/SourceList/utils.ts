import type { WorkflowSource } from '@/app/api/workflow/_shared/types';

/**
 * 安全解析参考来源 JSON。
 * 入参为空、JSON 损坏或不是合法来源数组时返回空数组，保证弹窗正文不受影响。
 */
export function parseWorkflowSources(raw: string | undefined): WorkflowSource[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WorkflowSource =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as WorkflowSource).url === 'string' &&
        Boolean((item as WorkflowSource).url) &&
        typeof (item as WorkflowSource).title === 'string' &&
        Boolean((item as WorkflowSource).title),
    );
  } catch {
    return [];
  }
}

/** 只允许 http(s) 作为可点链接；其它协议或非法地址不做成 href。 */
export function isHttpSourceUrl(url: string): boolean {
  try {
    const protocol = new URL(url).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * 来源日期只展示到日：ISO 时间取「T」之前的日期部分（YYYY-MM-DD），
 * 已是日期串则原样返回，避免按时区换算造成日期偏移。
 */
export function formatSourceDate(value: string): string {
  const trimmed = value.trim();
  return trimmed.split('T')[0] ?? trimmed;
}

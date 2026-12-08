import type { NodeOutputMap } from './types';

const WORKFLOW_AUDIO_URL = /^\/api\/workflow\/audio\/([A-Za-z0-9_-]+)$/;

/** 一次朗读落盘后给浏览器的地址。只认生成出来的 id，不接受任意路径。 */
export function workflowAudioUrl(assetId: string): string {
  return `/api/workflow/audio/${assetId}`;
}

/** 是否是本次运行写出的本地音频，而不是供应商的临时地址。 */
export function isWorkflowAudioUrl(value: string): boolean {
  return WORKFLOW_AUDIO_URL.test(value);
}

/** 从本地朗读地址取出 asset id；不是合法地址时返回 null。 */
export function parseWorkflowAudioAssetId(value: string): string | null {
  const match = WORKFLOW_AUDIO_URL.exec(value);
  return match?.[1] ?? null;
}

/**
 * 从节点产出里收集朗读文件 id。
 * 结束节点会复制上游 url，同一 id 可能出现多次，这里去重。
 */
export function collectWorkflowAudioAssetIds(nodeOutputs: NodeOutputMap): string[] {
  const ids = new Set<string>();
  for (const fields of Object.values(nodeOutputs)) {
    for (const value of Object.values(fields)) {
      const id = parseWorkflowAudioAssetId(value);
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

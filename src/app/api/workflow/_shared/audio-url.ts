const WORKFLOW_AUDIO_URL = /^\/api\/workflow\/audio\/[A-Za-z0-9_-]+$/;

/** 一次朗读落盘后给浏览器的地址。只认生成出来的 id，不接受任意路径。 */
export function workflowAudioUrl(assetId: string): string {
  return `/api/workflow/audio/${assetId}`;
}

/** 是否是本次运行写出的本地音频，而不是供应商的临时地址。 */
export function isWorkflowAudioUrl(value: string): boolean {
  return WORKFLOW_AUDIO_URL.test(value);
}

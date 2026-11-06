import type { AriaLabelConfig } from '@xyflow/react';

/** 画布控件的悬浮提示。库自带的是英文。 */
export const FLOW_CONTROL_LABELS: Partial<AriaLabelConfig> = {
  'controls.zoomIn.ariaLabel': '放大',
  'controls.zoomOut.ariaLabel': '缩小',
  'controls.fitView.ariaLabel': '适应画布',
  'controls.interactive.ariaLabel': '锁定画布',
};

export const PALETTE_MIME = 'application/workflow-node';

export const DESIGNER_BACK_LABEL = '返回工作流列表';

export const SAVE_OK = '已保存';

export const AUTOSAVE_OK = '已自动保存';

export const AUTOSAVE_INTERVAL_MS = 30_000;

export const RUN_STOPPED = '已停止';

/**
 * 开始、条件、结束会在同一段 SSE 里开始并结束。
 * 不足这段时间就切走的话，画布上看不清当前节点。
 */
export const MIN_NODE_VISIBLE_MS = 600;

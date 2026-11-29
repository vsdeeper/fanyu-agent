import type { CSSProperties } from 'react';
import { SPEECH_MODELS } from '@/app/api/voices/_shared/constants';
import type { SpeechProviderId } from '@/app/api/voices/_shared/types';
import type { WorkflowDirection } from '@/app/api/workflow/_shared/types';

/** 声音朗读节点摘要上的模型名称。清单里没有时回落到模型 ID。 */
export function voiceReadModelName(provider: SpeechProviderId, modelId: string): string {
  const label = SPEECH_MODELS[provider].find((model) => model.id === modelId)?.label;
  if (label) return label;
  const trimmed = modelId.trim();
  return trimmed || '未填写模型';
}

/** 结束节点摘要：输出配置里的输出名，多个用英文逗号连接。 */
export function endOutputNames(outputs: readonly { name: string }[]): string {
  return outputs.map((item) => item.name).join(',');
}

/**
 * 条件分支出口的位置。
 * 横向贴在右侧并与每一行对齐；竖向改到节点底边，按分支数均分。
 */
export function branchHandleStyle(
  direction: WorkflowDirection,
  index: number,
  count: number,
): CSSProperties {
  if (direction === 'vertical') {
    return { left: `${((index + 1) / (count + 1)) * 100}%` };
  }
  return { top: 64 + index * 22 };
}

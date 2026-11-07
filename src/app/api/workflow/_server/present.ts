import 'server-only';

import { isWorkflowBound, listBoundWorkflowIds } from '@/app/api/ai-studio/_server/bindings';
import type { WorkflowDetail, WorkflowListItem } from '@/app/api/workflow/_shared/types';

/** 给详情补上是否被 AI 工作室绑定。 */
export function presentWorkflowDetail(detail: Omit<WorkflowDetail, 'bound'>): WorkflowDetail {
  return { ...detail, bound: isWorkflowBound(detail.id) };
}

/** 给列表补上是否被 AI 工作室绑定。 */
export function presentWorkflowList(items: Omit<WorkflowListItem, 'bound'>[]): WorkflowListItem[] {
  const boundIds = listBoundWorkflowIds();
  return items.map((item) => ({ ...item, bound: boundIds.has(item.id) }));
}

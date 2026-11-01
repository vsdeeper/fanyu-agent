'use client';

import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import DesignerBody from './DesignerBody';

type WorkflowDesignerProps = {
  workflowId: string;
};

/** 工作流设计器入口。画布状态放在 Provider 内，供坐标换算使用。 */
export default function WorkflowDesigner({ workflowId }: WorkflowDesignerProps) {
  return (
    <ReactFlowProvider>
      <DesignerBody workflowId={workflowId} />
    </ReactFlowProvider>
  );
}

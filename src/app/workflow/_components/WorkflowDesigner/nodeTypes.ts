import WorkflowNode from './WorkflowNode/WorkflowNode';

/** 节点类型表保持稳定引用，避免 React Flow 在每次渲染时重挂节点。 */
export const workflowNodeTypes = {
  workflow: WorkflowNode,
};

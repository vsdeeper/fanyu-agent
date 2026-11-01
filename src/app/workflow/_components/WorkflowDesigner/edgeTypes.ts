import WorkflowEdge from './WorkflowEdge/WorkflowEdge';

/** 连线类型表保持稳定引用，避免 React Flow 在每次渲染时重挂连线。 */
export const workflowEdgeTypes = {
  workflow: WorkflowEdge,
};

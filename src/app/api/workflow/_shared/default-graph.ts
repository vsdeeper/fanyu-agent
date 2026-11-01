import { LLM_OUTPUT_FIELD } from './constants';
import type { WorkflowGraph } from './types';

/** 新建工作流时的初始图：开始 → 大模型 → 结束。模型 id 留空，保存允许、运行前必须填写。 */
export function createDefaultGraph(): WorkflowGraph {
  return {
    nodes: [
      {
        id: 'start',
        type: 'workflow',
        position: { x: 40, y: 180 },
        data: {
          kind: 'start',
          title: '开始',
          variables: [{ name: 'input', required: true }],
        },
      },
      {
        id: 'llm',
        type: 'workflow',
        position: { x: 340, y: 180 },
        data: {
          kind: 'llm',
          title: '大模型',
          provider: 'deepseek',
          modelId: '',
          systemPrompt: '使用中文简体回答。',
          userPrompt: '{{start.input}}',
          useLocation: true,
          webSearch: true,
        },
      },
      {
        id: 'end',
        type: 'workflow',
        position: { x: 680, y: 180 },
        data: {
          kind: 'end',
          title: '结束',
          outputs: [{ name: 'result', sourceNodeId: 'llm', sourceField: LLM_OUTPUT_FIELD }],
        },
      },
    ],
    edges: [
      { id: 'e_start_llm', source: 'start', target: 'llm' },
      { id: 'e_llm_end', source: 'llm', target: 'end' },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
}

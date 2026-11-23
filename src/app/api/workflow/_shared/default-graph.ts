import { LLM_OUTPUT_FIELD } from './constants';
import type { WorkflowGraph } from './types';

/**
 * 新建工作流时的初始图：开始 → 大模型 → 结束。
 * 模型 id 留空，保存允许、运行前必须填写。
 * 不写视口，打开设计器时才会按「适应画布」适配一次。
 */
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
          // 提示词占位展示变量名。新建时变量名与 key 相同，两边先都是 input。
          variables: [{ key: 'input', name: 'input', required: true }],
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
          systemPrompt: '',
          userPrompt: '{{start.input}}',
          useLocation: true,
          webSearch: true,
          wordCount: true,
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
  };
}

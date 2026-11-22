import { describe, expect, it } from 'vitest';
import { createDefaultGraph } from '@/app/api/workflow/_shared/default-graph';
import {
  sameWorkflowContent,
  workflowContentSnapshot,
} from '@/app/api/workflow/_shared/content-snapshot';
import { toFlowEdge, toFlowNode, toStoredGraph } from './utils';

describe('workflowContentSnapshot', () => {
  it('缺省方向和横向是同一份内容', () => {
    const graph = createDefaultGraph();
    const named = { ...graph, direction: 'horizontal' as const };
    expect(workflowContentSnapshot('测试', graph)).toBe(workflowContentSnapshot('测试', named));
  });

  it('改成竖向算作内容变化', () => {
    const graph = createDefaultGraph();
    const vertical = { ...graph, direction: 'vertical' as const };
    expect(workflowContentSnapshot('测试', graph)).not.toBe(
      workflowContentSnapshot('测试', vertical),
    );
  });

  it('新建图不写视口，和默认视口是同一份内容，改缩放算变化', () => {
    const graph = createDefaultGraph();
    expect(graph.viewport).toBeUndefined();
    expect(
      sameWorkflowContent('测试', graph, '测试', { ...graph, viewport: { x: 0, y: 0, zoom: 1 } }),
    ).toBe(true);
    expect(
      workflowContentSnapshot('测试', { ...graph, viewport: { x: 12, y: 0, zoom: 1.2 } }),
    ).not.toBe(workflowContentSnapshot('测试', graph));
  });

  it('缺省可交互和显式可编辑相同，锁定算变化', () => {
    const graph = createDefaultGraph();
    expect(workflowContentSnapshot('测试', graph)).toBe(
      workflowContentSnapshot('测试', { ...graph, interactive: true }),
    );
    expect(workflowContentSnapshot('测试', { ...graph, interactive: false })).not.toBe(
      workflowContentSnapshot('测试', graph),
    );
  });

  it('右栏没选过不变，选过配置或运行算变化', () => {
    const graph = createDefaultGraph();
    expect(graph.panel).toBeUndefined();
    expect(workflowContentSnapshot('测试', graph)).toBe(
      workflowContentSnapshot('测试', { ...graph, panel: undefined }),
    );
    expect(workflowContentSnapshot('测试', { ...graph, panel: 'config' })).not.toBe(
      workflowContentSnapshot('测试', graph),
    );
    expect(workflowContentSnapshot('测试', { ...graph, panel: 'run' })).not.toBe(
      workflowContentSnapshot('测试', { ...graph, panel: 'config' }),
    );
    const stored = toStoredGraph(
      graph.nodes.map(toFlowNode),
      graph.edges.map(toFlowEdge),
      graph.viewport ?? { x: 0, y: 0, zoom: 1 },
      'horizontal',
      true,
      'config',
    );
    expect(stored.panel).toBe('config');
    expect(workflowContentSnapshot('测试', stored)).toBe(
      workflowContentSnapshot('测试', { ...graph, panel: 'config' }),
    );
  });

  it('画布往返后快照不变', () => {
    const graph = createDefaultGraph();
    const stored = toStoredGraph(
      graph.nodes.map(toFlowNode),
      graph.edges.map(toFlowEdge),
      graph.viewport ?? { x: 0, y: 0, zoom: 1 },
      'horizontal',
      true,
    );
    expect(workflowContentSnapshot('测试', stored)).toBe(workflowContentSnapshot('测试', graph));
  });

  it('选中节点算作内容变化，未选中和缺省相同', () => {
    const graph = createDefaultGraph();
    const selected = {
      ...graph,
      nodes: graph.nodes.map((node) => (node.id === 'llm' ? { ...node, selected: true } : node)),
    };
    expect(workflowContentSnapshot('测试', selected)).not.toBe(
      workflowContentSnapshot('测试', graph),
    );
    expect(
      workflowContentSnapshot('测试', {
        ...graph,
        nodes: graph.nodes.map((node) => ({ ...node, selected: false })),
      }),
    ).toBe(workflowContentSnapshot('测试', graph));

    const stored = toStoredGraph(
      selected.nodes.map(toFlowNode),
      graph.edges.map(toFlowEdge),
      graph.viewport ?? { x: 0, y: 0, zoom: 1 },
    );
    expect(stored.nodes.find((node) => node.id === 'llm')?.selected).toBe(true);
    expect(stored.nodes.find((node) => node.id === 'start')?.selected).toBeUndefined();
    const llm = stored.nodes.find((node) => node.id === 'llm');
    const start = stored.nodes.find((node) => node.id === 'start');
    expect(llm && toFlowNode(llm).selected).toBe(true);
    expect(start && toFlowNode(start).selected).toBe(false);
  });
});

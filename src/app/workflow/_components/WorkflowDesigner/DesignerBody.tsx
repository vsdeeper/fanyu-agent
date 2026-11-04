import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Background,
  Controls,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
} from '@xyflow/react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { App, Button, Layout, Spin, Typography } from 'antd';
import { hasApproximatePlace } from '@/app/api/geo/_shared/place';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import { ELSE_HANDLE } from '@/app/api/workflow/_shared/constants';
import { findRunConfigIssue, reachableNeedsLocation } from '@/app/api/workflow/_shared/run-config';
import {
  createConditionNode,
  createConfirmNode,
  createLlmNode,
} from '@/app/api/workflow/_shared/create-node';
import { parseWorkflowGraph, parseWorkflowName } from '@/app/api/workflow/_shared/parse-graph';
import type {
  WorkflowDetail,
  WorkflowDirection,
  WorkflowNodeData,
  WorkflowNodeKind,
  WorkflowRunView,
  WorkflowViewport,
} from '@/app/api/workflow/_shared/types';
import { WORKFLOW_PATH } from '@/components/AppLayout/constants';
import ModeSwitch from '@/components/ModeSwitch';
import { useThemeMode } from '@/components/theme/theme-context';
import { apiGet, apiPut } from '@/lib/client/api-client';
import { getUserLocation } from '@/lib/client/user-location';
import { useChatSettingsStore } from '@/stores/chat-settings';
import ConfigPanel from './ConfigPanel/ConfigPanel';
import { DESIGNER_BACK_LABEL, FLOW_CONTROL_LABELS, PALETTE_MIME, SAVE_OK } from './constants';
import { WorkflowDirectionProvider } from './direction';
import LayoutDirectionButton from './LayoutDirectionButton/LayoutDirectionButton';
import { layoutNodePositions } from './layout';
import { useWorkflowRun, type LiveWorkflow, type WorkflowResume } from './hooks/useWorkflowRun';
import NodePalette, { type PaletteKind } from './NodePalette/NodePalette';
import { workflowEdgeTypes } from './edgeTypes';
import { consumeNodeDelete, requestNodeDeleteConfirm } from './node-delete';
import { workflowNodeTypes } from './nodeTypes';
import RunPanel from './RunPanel/RunPanel';
import { entriesFromOutputs } from './RunPanel/utils';
import {
  contentSnapshot,
  toFlowEdge,
  toFlowNode,
  toStoredGraph,
  upstreamOptions,
  type FlowNode,
} from './utils';
import styles from './WorkflowDesigner.module.css';

type DesignerBodyProps = {
  workflowId: string;
};

function newEdgeId(): string {
  const rand = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;
  return `e_${rand.replace(/-/g, '').slice(0, 8)}`;
}

/** 设计页主体：左栏节点、中间画布、右栏配置或运行结果。 */
export default function DesignerBody({ workflowId }: DesignerBodyProps) {
  const { message } = App.useApp();
  const router = useRouter();
  const { mode } = useThemeMode();
  const { screenToFlowPosition } = useReactFlow();
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [baseline, setBaseline] = useState('');
  const [viewport, setViewport] = useState<WorkflowViewport>({ x: 0, y: 0, zoom: 1 });
  const [direction, setDirection] = useState<WorkflowDirection>('horizontal');
  const [layoutNonce, setLayoutNonce] = useState(0);
  const [side, setSide] = useState<'config' | 'run'>('config');
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [configError, setConfigError] = useState<{ nodeId: string; token: number } | null>(null);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const runner = useWorkflowRun();
  const hydrateRun = runner.hydrate;

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const needsLocation = reachableNeedsLocation(nodes, edges);

  useEffect(() => {
    if (!needsLocation) return;
    void getUserLocation();
  }, [needsLocation]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const detailPromise = apiGet<WorkflowDetail>(
          `/api/workflow/${encodeURIComponent(workflowId)}`,
          { silent: true },
        );
        const runPromise = apiGet<WorkflowRunView | null>(
          `/api/workflow/${encodeURIComponent(workflowId)}/run`,
          { silent: true },
        ).catch(() => null);
        const detail = await detailPromise;
        const latest = await runPromise;
        if (cancelled) return;
        setName(detail.name);
        setNodes(detail.graph.nodes.map(toFlowNode));
        setEdges(detail.graph.edges.map(toFlowEdge));
        setViewport(detail.graph.viewport ?? { x: 0, y: 0, zoom: 1 });
        setDirection(detail.graph.direction ?? 'horizontal');
        setBaseline(contentSnapshot(detail.name, detail.graph));

        const startNode = detail.graph.nodes.find((node) => node.data.kind === 'start');
        const names = new Set(
          startNode?.data.kind === 'start' ? startNode.data.variables.map((item) => item.name) : [],
        );
        const nextInputs: Record<string, string> = {};
        if (latest) {
          for (const [field, value] of Object.entries(latest.inputs)) {
            if (names.has(field)) nextInputs[field] = value;
          }
        }
        setInputs(nextInputs);

        const kindMap: Record<string, WorkflowNodeKind> = {};
        for (const node of detail.graph.nodes) kindMap[node.id] = node.data.kind;
        const paused = latest?.paused
          ? {
              runId: latest.id,
              nodeId: latest.paused.nodeId,
              mode: latest.paused.mode,
              preview: latest.paused.preview,
              choices: latest.paused.choices,
            }
          : null;
        hydrateRun({
          workflowId,
          providerConfigs: useChatSettingsStore.getState().providerConfigs,
          runId: latest?.id ?? null,
          entries: latest ? entriesFromOutputs(latest.nodeOutputs, kindMap) : [],
          paused,
        });
        if (paused) setSide('run');
      } catch {
        if (!cancelled) setMissing(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateRun, setEdges, setNodes, workflowId]);

  const graph = useMemo(
    () => toStoredGraph(nodes, edges, viewport, direction),
    [direction, edges, nodes, viewport],
  );
  const dirty = contentSnapshot(name.trim(), graph) !== baseline;
  const selected = nodes.find((node) => node.selected) ?? null;
  const start = nodes.find((node) => node.data.kind === 'start');
  const variables = start?.data.kind === 'start' ? start.data.variables : [];
  const titles = useMemo(() => {
    const map: Record<string, string> = {};
    for (const node of nodes) map[node.id] = node.data.title;
    return map;
  }, [nodes]);
  const kinds = useMemo(() => {
    const map: Record<string, WorkflowNodeKind> = {};
    for (const node of nodes) map[node.id] = node.data.kind;
    return map;
  }, [nodes]);
  const confirmNodes = useMemo(
    () =>
      nodes.flatMap((node) =>
        node.data.kind === 'confirm' ? [{ id: node.id, mode: node.data.mode }] : [],
      ),
    [nodes],
  );
  const runEdges = useMemo(
    () => edges.map((edge) => ({ source: edge.source, target: edge.target })),
    [edges],
  );
  const upstream = useMemo(
    () => (selected ? upstreamOptions(graph, selected.id) : []),
    [graph, selected],
  );

  const isValidConnection = useCallback(
    (connection: Connection | Edge) => {
      if (!connection.source || !connection.target || connection.source === connection.target)
        return false;
      const source = nodes.find((node) => node.id === connection.source);
      const target = nodes.find((node) => node.id === connection.target);
      if (!source || !target) return false;
      if (source.data.kind === 'end' || target.data.kind === 'start') return false;
      if (source.data.kind === 'condition' && !connection.sourceHandle) return false;
      return true;
    },
    [nodes],
  );

  const toggleDirection = useCallback(() => {
    const next: WorkflowDirection = direction === 'horizontal' ? 'vertical' : 'horizontal';
    setDirection(next);
    setNodes((current) => {
      const positions = layoutNodePositions(
        current.map((node) => ({ id: node.id, position: node.position })),
        edges.map((edge) => ({ source: edge.source, target: edge.target })),
        next,
      );
      return current.map((node) => {
        const position = positions.get(node.id);
        return position ? { ...node, position } : node;
      });
    });
    setLayoutNonce((value) => value + 1);
  }, [direction, edges, setNodes]);

  const addNode = useCallback(
    (kind: PaletteKind, position = { x: 280 + nodes.length * 16, y: 80 + nodes.length * 16 }) => {
      const created =
        kind === 'llm'
          ? createLlmNode(position)
          : kind === 'condition'
            ? createConditionNode(position)
            : createConfirmNode(position);
      setNodes((current) => [...current, toFlowNode(created)]);
    },
    [nodes.length, setNodes],
  );

  const updateSelected = (data: WorkflowNodeData) => {
    if (!selected) return;
    setNodes((current) =>
      current.map((node) => (node.id === selected.id ? { ...node, data } : node)),
    );
    if (data.kind === 'condition') {
      const handles = new Set([...data.cases.map((item) => item.id), ELSE_HANDLE]);
      setEdges((current) =>
        current.filter(
          (edge) =>
            edge.source !== selected.id || !edge.sourceHandle || handles.has(edge.sourceHandle),
        ),
      );
    }
  };

  const save = async (): Promise<boolean> => {
    const parsedName = parseWorkflowName(name);
    if (!parsedName.ok) {
      message.warning(parsedName.message);
      return false;
    }
    const parsed = parseWorkflowGraph(graph);
    if (!parsed.ok) {
      message.warning(parsed.message);
      return false;
    }
    const selectedId = selected?.id;
    setSaving(true);
    try {
      const saved = await apiPut<WorkflowDetail>(
        `/api/workflow/${encodeURIComponent(workflowId)}`,
        {
          name: parsedName.name,
          graph: parsed.graph,
        },
      );
      setName(saved.name);
      setNodes(
        saved.graph.nodes.map((node) => ({
          ...toFlowNode(node),
          selected: node.id === selectedId,
        })),
      );
      setEdges(saved.graph.edges.map(toFlowEdge));
      setBaseline(contentSnapshot(saved.name, saved.graph));
      message.success(SAVE_OK);
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  };

  const showConfigIssue = (issue: { nodeId: string; message: string }) => {
    message.warning(issue.message);
    setSide('config');
    setNodes((current) => current.map((node) => ({ ...node, selected: node.id === issue.nodeId })));
    setConfigError((current) => ({
      nodeId: issue.nodeId,
      token: (current?.token ?? 0) + 1,
    }));
  };

  const liveWorkflow = (): LiveWorkflow => ({
    name: name.trim(),
    graph,
    onAccepted: () => setBaseline(contentSnapshot(name.trim(), graph)),
  });

  const run = async (nextInputs: Record<string, string>) => {
    setInputs(nextInputs);
    const issue = findRunConfigIssue(nodes, edges);
    // 缺模型或用户提示词时停在配置里。这两项允许先保存。
    if (issue) {
      showConfigIssue(issue);
      return;
    }
    if (startingRef.current || runner.running) return;
    startingRef.current = true;
    setStarting(true);
    try {
      setSide('run');
      let userLocation: UserLocation | undefined;
      if (reachableNeedsLocation(nodes, edges)) {
        const location = await getUserLocation();
        if (hasApproximatePlace(location)) userLocation = location;
      }
      await runner.run(workflowId, nextInputs, providerConfigs, liveWorkflow(), userLocation);
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  };

  // 刷新后的暂停没有当时的位置，继续前按当前图再取一次。
  const resume = async (confirm: WorkflowResume) => {
    const issue = findRunConfigIssue(nodes, edges);
    if (issue) {
      showConfigIssue(issue);
      return;
    }
    let userLocation: UserLocation | undefined;
    if (reachableNeedsLocation(nodes, edges)) {
      const location = await getUserLocation();
      if (hasApproximatePlace(location)) userLocation = location;
    }
    await runner.resume(confirm, providerConfigs, liveWorkflow(), userLocation);
  };

  if (loading) {
    return (
      <div className={styles.center}>
        <Spin />
      </div>
    );
  }

  if (missing) {
    return (
      <div className={styles.center}>
        <Button type="link" onClick={() => router.push(WORKFLOW_PATH)}>
          工作流不存在，返回列表
        </Button>
      </div>
    );
  }

  return (
    <Layout className={styles.page}>
      <Layout.Header className={styles.header}>
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          shape="circle"
          aria-label={DESIGNER_BACK_LABEL}
          onClick={() => router.push(WORKFLOW_PATH)}
        />
        <Typography.Text className={styles.name} ellipsis={{ tooltip: name }}>
          {name}
        </Typography.Text>
        {dirty ? (
          <Typography.Text type="secondary" className={styles.dirty}>
            未保存
          </Typography.Text>
        ) : null}
        <div className={styles.headerSpacer} />
        <Button loading={saving} onClick={() => void save()}>
          保存
        </Button>
        <Button type="primary" onClick={() => setSide('run')}>
          运行
        </Button>
        <ModeSwitch />
      </Layout.Header>
      <div className={styles.body}>
        <NodePalette onAdd={(kind) => addNode(kind)} />
        <div
          className={styles.canvas}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(event) => {
            event.preventDefault();
            const kind = event.dataTransfer.getData(PALETTE_MIME);
            if (kind !== 'llm' && kind !== 'condition' && kind !== 'confirm') return;
            addNode(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
          }}
        >
          <WorkflowDirectionProvider direction={direction}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={workflowNodeTypes}
              edgeTypes={workflowEdgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onBeforeDelete={async ({ nodes: pendingNodes }) => {
                if (pendingNodes.length === 0) return true;
                if (consumeNodeDelete()) return true;
                requestNodeDeleteConfirm(pendingNodes.map((node) => node.id));
                return false;
              }}
              onConnect={(connection) => {
                setEdges((current) =>
                  addEdge(
                    {
                      ...connection,
                      id: newEdgeId(),
                      type: 'workflow',
                      interactionWidth: 24,
                    },
                    current,
                  ),
                );
              }}
              isValidConnection={isValidConnection}
              defaultViewport={viewport}
              colorMode={mode}
              ariaLabelConfig={FLOW_CONTROL_LABELS}
              onMoveEnd={(_event, next) => setViewport(next)}
              fitView
              deleteKeyCode={['Backspace', 'Delete']}
            >
              <Background />
              <Controls>
                <LayoutDirectionButton
                  direction={direction}
                  nonce={layoutNonce}
                  onToggle={toggleDirection}
                />
              </Controls>
            </ReactFlow>
          </WorkflowDirectionProvider>
        </div>
        <ConfigPanel
          side={side}
          onSideChange={setSide}
          nodeId={selected?.id ?? null}
          data={selected?.data ?? null}
          upstream={upstream}
          onChange={updateSelected}
          errorToken={configError && configError.nodeId === selected?.id ? configError.token : 0}
          run={
            <RunPanel
              variables={variables}
              inputs={inputs}
              onInput={(field, value) => setInputs((current) => ({ ...current, [field]: value }))}
              running={runner.running || starting}
              entries={runner.entries}
              titles={titles}
              kinds={kinds}
              confirmNodes={confirmNodes}
              edges={runEdges}
              error={runner.error}
              paused={runner.paused}
              onRun={(values) => void run(values)}
              onStop={runner.stop}
              onResume={(confirm) => resume(confirm)}
            />
          }
        />
      </div>
    </Layout>
  );
}

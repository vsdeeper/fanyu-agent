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
import { ELSE_HANDLE, WORKFLOW_BOUND_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { findRunConfigIssue, reachableNeedsLocation } from '@/app/api/workflow/_shared/run-config';
import {
  createConditionNode,
  createConfirmNode,
  createLlmNode,
  createVoiceReadNode,
} from '@/app/api/workflow/_shared/create-node';
import { parseWorkflowGraph, parseWorkflowName } from '@/app/api/workflow/_shared/parse-graph';
import { workflowContentSnapshot } from '@/app/api/workflow/_shared/content-snapshot';
import type { WordCountOutputSource } from '@/app/api/workflow/_shared/word-count';
import type {
  WorkflowDetail,
  WorkflowDirection,
  WorkflowGraph,
  WorkflowNodeData,
  WorkflowNodeKind,
  WorkflowPanel,
  WorkflowRunView,
  WorkflowViewport,
} from '@/app/api/workflow/_shared/types';
import { WORKFLOW_PATH } from '@/components/AppLayout/constants';
import HeaderActions from '@/components/AppLayout/HeaderActions';
import { useThemeMode } from '@/components/theme/theme-context';
import { apiGet, apiPut } from '@/lib/client/api-client';
import { getUserLocation } from '@/lib/client/user-location';
import { useChatSettingsStore } from '@/stores/chat-settings';
import ConfigPanel from './ConfigPanel/ConfigPanel';
import { resolveSpeechVariableText } from './ConfigPanel/VoiceReadFields/resolve-variable-text';
import { DESIGNER_BACK_LABEL, FLOW_CONTROL_LABELS, PALETTE_MIME, SAVE_OK } from './constants';
import { WorkflowDirectionProvider } from './direction';
import LayoutDirectionButton from './LayoutDirectionButton/LayoutDirectionButton';
import { layoutNodePositions } from './layout';
import { useWorkflowAutosave } from './hooks/useWorkflowAutosave';
import { useWorkflowRun, type LiveWorkflow, type WorkflowResume } from './hooks/useWorkflowRun';
import NodePalette, { type PaletteKind } from './NodePalette/NodePalette';
import { workflowEdgeTypes } from './edgeTypes';
import { consumeNodeDelete, requestNodeDeleteConfirm } from './node-delete';
import { workflowNodeTypes } from './nodeTypes';
import { RunCanvasProvider } from './run-canvas-context';
import RunPanel from './RunPanel/RunPanel';
import { entriesFromOutputs } from './RunPanel/utils';
import { toFlowEdge, toFlowNode, toStoredGraph, upstreamOptions, type FlowNode } from './utils';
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
  const { screenToFlowPosition, fitView, getViewport, getNodes } = useReactFlow();
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [viewport, setViewport] = useState<WorkflowViewport>({ x: 0, y: 0, zoom: 1 });
  const [direction, setDirection] = useState<WorkflowDirection>('horizontal');
  const [interactive, setInteractive] = useState(true);
  const [bound, setBound] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [fitToken, setFitToken] = useState(0);
  const [layoutNonce, setLayoutNonce] = useState(0);
  const [side, setSide] = useState<WorkflowPanel>('config');
  const [panel, setPanel] = useState<WorkflowPanel | undefined>(undefined);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [configError, setConfigError] = useState<{ nodeId: string; token: number } | null>(null);
  const [starting, setStarting] = useState(false);
  const [voiceUsageRevision, setVoiceUsageRevision] = useState(0);
  const startingRef = useRef(false);
  const saveLockRef = useRef(false);
  const boundRef = useRef(false);
  const savedWorkflowRef = useRef<LiveWorkflow | null>(null);
  const rememberRef = useRef<(snapshot: string) => void>(() => {});
  const fitBaseRef = useRef<{ name: string; graph: WorkflowGraph } | null>(null);
  const nameRef = useRef('');
  const graphRef = useRef<WorkflowGraph | null>(null);
  const nodesRef = useRef<FlowNode[]>([]);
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
    fitBaseRef.current = null;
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
        const nextViewport = detail.graph.viewport ?? { x: 0, y: 0, zoom: 1 };
        const nextDirection = detail.graph.direction ?? 'horizontal';
        const nextInteractive = detail.graph.interactive !== false;
        setName(detail.name);
        setNodes(detail.graph.nodes.map(toFlowNode));
        setEdges(detail.graph.edges.map(toFlowEdge));
        setViewport(nextViewport);
        setDirection(nextDirection);
        setInteractive(nextInteractive);
        setPanel(detail.graph.panel);
        boundRef.current = detail.bound;
        setBound(detail.bound);
        savedWorkflowRef.current = { name: detail.name, graph: detail.graph };
        rememberRef.current(workflowContentSnapshot(detail.name, detail.graph));
        if (!detail.graph.viewport) {
          fitBaseRef.current = { name: detail.name, graph: detail.graph };
          setFitToken((value) => value + 1);
        }
        setLoadedId(workflowId);

        const startNode = detail.graph.nodes.find((node) => node.data.kind === 'start');
        const keys = new Set(
          startNode?.data.kind === 'start' ? startNode.data.variables.map((item) => item.key) : [],
        );
        const nextInputs: Record<string, string> = {};
        if (latest) {
          for (const [field, value] of Object.entries(latest.inputs)) {
            if (keys.has(field)) nextInputs[field] = value;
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
        // 记过右栏就按落盘打开。没记过且停在确认时仍进运行，这次不写入，避免一打开就当成改过。
        if (detail.graph.panel) setSide(detail.graph.panel);
        else if (paused) setSide('run');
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
    () => toStoredGraph(nodes, edges, viewport, direction, interactive, panel),
    [direction, edges, interactive, nodes, panel, viewport],
  );
  const snapshot = workflowContentSnapshot(name, graph);
  useEffect(() => {
    nameRef.current = name;
    graphRef.current = graph;
    nodesRef.current = nodes;
  }, [graph, name, nodes]);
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
  // 仅大模型节点有字数统计开关；旧图缺字段时按默认开启处理，显式关闭才为 false。
  const wordCountFlags = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const node of nodes) {
      if (node.data.kind === 'llm') map[node.id] = node.data.wordCount !== false;
    }
    return map;
  }, [nodes]);
  const endOutputSources = useMemo(() => {
    const map: Record<string, WordCountOutputSource[]> = {};
    for (const node of nodes) {
      if (node.data.kind !== 'end') continue;
      map[node.id] = node.data.outputs.map((item) => ({
        name: item.name,
        sourceNodeId: item.sourceNodeId,
      }));
    }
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
  // 朗读插入变量时展开成正文：开始看运行输入，其它看已完成产出。
  const variableTexts = useMemo(() => {
    const startId = start?.id ?? null;
    const map: Record<string, string> = {};
    for (const option of upstream) {
      map[option.value] = resolveSpeechVariableText(option.value, startId, inputs, runner.entries);
    }
    return map;
  }, [inputs, runner.entries, start?.id, upstream]);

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
    if (boundRef.current) return;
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
      if (boundRef.current) return;
      const created =
        kind === 'llm'
          ? createLlmNode(position)
          : kind === 'condition'
            ? createConditionNode(position)
            : kind === 'voiceRead'
              ? createVoiceReadNode(position)
              : createConfirmNode(position);
      setNodes((current) => [...current, toFlowNode(created)]);
    },
    [nodes.length, setNodes],
  );

  const updateSelected = (data: WorkflowNodeData) => {
    if (boundRef.current || !selected) return;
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

  /**
   * 写入当前图。手动保存会提示校验和结果；定时保存校验失败或请求失败时静默跳过。
   * 定时保存往返期间画布又变了，就不把本地节点盖回响应。
   */
  const persist = async (mode: 'manual' | 'auto'): Promise<string | null> => {
    if (boundRef.current) {
      if (mode === 'manual') message.warning(WORKFLOW_BOUND_MESSAGE);
      return null;
    }
    if (saveLockRef.current) return null;
    const parsedName = parseWorkflowName(name);
    if (!parsedName.ok) {
      if (mode === 'manual') message.warning(parsedName.message);
      return null;
    }
    const parsed = parseWorkflowGraph(graph);
    if (!parsed.ok) {
      if (mode === 'manual') message.warning(parsed.message);
      return null;
    }
    const liveAtStart = snapshot;
    saveLockRef.current = true;
    if (mode === 'manual') setSaving(true);
    try {
      const saved = await apiPut<WorkflowDetail>(
        `/api/workflow/${encodeURIComponent(workflowId)}`,
        {
          name: parsedName.name,
          graph: parsed.graph,
        },
        mode === 'auto' ? { silent: true } : undefined,
      );
      const stored = workflowContentSnapshot(saved.name, saved.graph);
      const currentGraph = graphRef.current;
      const unchanged =
        currentGraph !== null &&
        workflowContentSnapshot(nameRef.current, currentGraph) === liveAtStart;
      if (mode === 'manual' || unchanged) {
        const selectedId =
          mode === 'manual' ? selected?.id : nodesRef.current.find((node) => node.selected)?.id;
        setName(saved.name);
        setNodes(
          saved.graph.nodes.map((node) => ({
            ...toFlowNode(node),
            selected: node.id === selectedId,
          })),
        );
        setEdges(saved.graph.edges.map(toFlowEdge));
        if (saved.graph.viewport) setViewport(saved.graph.viewport);
        setDirection(saved.graph.direction ?? 'horizontal');
        setInteractive(saved.graph.interactive !== false);
        setPanel(saved.graph.panel);
        if (saved.graph.panel) setSide(saved.graph.panel);
      }
      rememberRef.current(stored);
      // 草稿里的音色 id 保存前后经常一样，工作流列要按刚写入的图重算。
      setVoiceUsageRevision((current) => current + 1);
      if (mode === 'manual') message.success(SAVE_OK);
      return stored;
    } catch {
      return null;
    } finally {
      saveLockRef.current = false;
      if (mode === 'manual') setSaving(false);
    }
  };

  const { remember } = useWorkflowAutosave({
    enabled: loadedId === workflowId && !loading && !missing && !bound,
    snapshot,
    save: () => persist('auto'),
  });
  useEffect(() => {
    rememberRef.current = remember;
  }, [remember]);

  // 没写视口的图（新建或旧数据）只适配一次，并把适配后的视口记成已入库，避免一进页就自动保存。
  // 节点宽高是异步量出来的，没量完就适配会只套住先画出来的节点。
  useEffect(() => {
    const base = fitBaseRef.current;
    if (!base) return;
    let cancelled = false;
    let frame = 0;
    let attempts = 0;

    const finish = (fitted: boolean) => {
      if (cancelled || fitBaseRef.current !== base) return;
      fitBaseRef.current = null;
      if (!fitted) return;
      const next = getViewport();
      setViewport(next);
      rememberRef.current(workflowContentSnapshot(base.name, { ...base.graph, viewport: next }));
    };

    const run = () => {
      if (cancelled || fitBaseRef.current !== base) return;
      const current = getNodes();
      const ready =
        current.length > 0 &&
        current.every(
          (node) => (node.measured?.width ?? 0) > 0 && (node.measured?.height ?? 0) > 0,
        );
      if (!ready && attempts < 30) {
        attempts += 1;
        frame = requestAnimationFrame(run);
        return;
      }
      void fitView().then(finish);
    };

    frame = requestAnimationFrame(run);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [fitToken, fitView, getNodes, getViewport]);

  /** 切换右栏，并记入图内容，随后和节点、视口一样保存。 */
  const chooseSide = (next: WorkflowPanel) => {
    setSide(next);
    setPanel(next);
  };

  const showConfigIssue = (issue: { nodeId: string; message: string }) => {
    message.warning(issue.message);
    chooseSide('config');
    setNodes((current) => current.map((node) => ({ ...node, selected: node.id === issue.nodeId })));
    setConfigError((current) => ({
      nodeId: issue.nodeId,
      token: (current?.token ?? 0) + 1,
    }));
  };

  const liveWorkflow = (): LiveWorkflow => ({
    name: name.trim(),
    graph,
  });

  const runPayload = (): LiveWorkflow =>
    boundRef.current && savedWorkflowRef.current ? savedWorkflowRef.current : liveWorkflow();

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
    const sent = snapshot;
    try {
      chooseSide('run');
      let userLocation: UserLocation | undefined;
      if (reachableNeedsLocation(nodes, edges)) {
        const location = await getUserLocation();
        if (hasApproximatePlace(location)) userLocation = location;
      }
      const accepted = await runner.run(
        workflowId,
        nextInputs,
        providerConfigs,
        runPayload(),
        userLocation,
      );
      if (accepted) rememberRef.current(sent);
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
    const sent = snapshot;
    const accepted = await runner.resume(confirm, providerConfigs, runPayload(), userLocation);
    if (accepted) rememberRef.current(sent);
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
        {bound ? (
          <Typography.Text
            className={styles.bound}
            type="warning"
            ellipsis={{ tooltip: WORKFLOW_BOUND_MESSAGE }}
          >
            {WORKFLOW_BOUND_MESSAGE}
          </Typography.Text>
        ) : null}
        <div className={styles.headerSpacer} />
        <Button loading={saving} disabled={bound} onClick={() => void persist('manual')}>
          保存
        </Button>
        <Button type="primary" onClick={() => chooseSide('run')}>
          运行
        </Button>
        <HeaderActions />
      </Layout.Header>
      <div className={styles.body}>
        <NodePalette disabled={bound} onAdd={(kind) => addNode(kind)} />
        <div
          className={styles.canvas}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(event) => {
            event.preventDefault();
            const kind = event.dataTransfer.getData(PALETTE_MIME);
            if (boundRef.current) return;
            if (
              kind !== 'llm' &&
              kind !== 'condition' &&
              kind !== 'confirm' &&
              kind !== 'voiceRead'
            ) {
              return;
            }
            addNode(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
          }}
        >
          <WorkflowDirectionProvider direction={direction}>
            <RunCanvasProvider value={runner.canvas}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={workflowNodeTypes}
                edgeTypes={workflowEdgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onBeforeDelete={async ({ nodes: pendingNodes }) => {
                  if (boundRef.current) return false;
                  if (pendingNodes.length === 0) return true;
                  if (consumeNodeDelete()) return true;
                  requestNodeDeleteConfirm(pendingNodes.map((node) => node.id));
                  return false;
                }}
                onConnect={(connection) => {
                  if (boundRef.current) return;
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
                nodesDraggable={!bound && interactive}
                nodesConnectable={!bound && interactive}
                elementsSelectable={interactive}
                colorMode={mode}
                ariaLabelConfig={FLOW_CONTROL_LABELS}
                onMoveEnd={(_event, next) => setViewport(next)}
                deleteKeyCode={bound ? null : ['Backspace', 'Delete']}
              >
                <Background />
                <Controls
                  onInteractiveChange={(value) => {
                    if (boundRef.current) return;
                    setInteractive(value);
                  }}
                >
                  <LayoutDirectionButton
                    direction={direction}
                    nonce={layoutNonce}
                    onToggle={toggleDirection}
                  />
                </Controls>
              </ReactFlow>
            </RunCanvasProvider>
          </WorkflowDirectionProvider>
        </div>
        <ConfigPanel
          side={side}
          onSideChange={chooseSide}
          nodeId={selected?.id ?? null}
          data={selected?.data ?? null}
          upstream={upstream}
          onChange={updateSelected}
          errorToken={configError && configError.nodeId === selected?.id ? configError.token : 0}
          locked={bound}
          draftVoiceIds={nodes.flatMap((node) =>
            node.data.kind === 'voiceRead' && node.data.voiceId.trim()
              ? [node.data.voiceId.trim()]
              : [],
          )}
          workflowId={workflowId}
          voiceUsageRevision={voiceUsageRevision}
          variableTexts={variableTexts}
          run={
            <RunPanel
              variables={variables}
              inputs={inputs}
              onInput={(field, value) => setInputs((current) => ({ ...current, [field]: value }))}
              running={runner.running || starting}
              entries={runner.entries}
              titles={titles}
              kinds={kinds}
              wordCountFlags={wordCountFlags}
              endOutputSources={endOutputSources}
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

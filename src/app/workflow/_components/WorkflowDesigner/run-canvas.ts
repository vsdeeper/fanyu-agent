/** 画布上的节点阶段。只存在于这次运行的播放状态，不写入会落库的节点数据。 */
export type NodePhase = 'running' | 'done' | 'waiting' | 'failed';

export type EdgePhase = 'active' | 'done' | 'idle';

export type RunCanvas = {
  currentId: string | null;
  /** 为真时，当前节点的入边用流动虚线。刷新还原的完成路径保持静止。 */
  animated: boolean;
  phases: Record<string, NodePhase>;
  /** 条件节点已选中的出边 handle。 */
  branches: Record<string, string>;
};

export type CanvasEntry = {
  nodeId: string;
  status: 'running' | 'done' | 'failed';
  outputs?: Record<string, string>;
};

export type CanvasEdge = {
  source: string;
  target: string;
  sourceHandle?: string | null;
};

const BRANCH_FIELD = 'branch';

export const EMPTY_CANVAS: RunCanvas = {
  currentId: null,
  animated: false,
  phases: {},
  branches: {},
};

/** 节点从点亮到现在还差多少毫秒才满最短停留。已经超过则不再等待。 */
export function dwellRemaining(shownAt: number, now: number, min: number): number {
  if (shownAt <= 0) return 0;
  return Math.max(0, min - (now - shownAt));
}

/** 点亮一个节点。同一时刻只把这一个当作当前节点。 */
export function beginNode(canvas: RunCanvas, nodeId: string): RunCanvas {
  return {
    ...canvas,
    animated: true,
    currentId: nodeId,
    phases: { ...canvas.phases, [nodeId]: 'running' },
  };
}

/** 节点走完。条件节点记下命中的出边，供连线只点亮那一支。 */
export function finishNode(
  canvas: RunCanvas,
  nodeId: string,
  outputs?: Record<string, string>,
): RunCanvas {
  const branch = outputs?.[BRANCH_FIELD];
  return {
    ...canvas,
    currentId: canvas.currentId === nodeId ? null : canvas.currentId,
    phases: { ...canvas.phases, [nodeId]: 'done' },
    branches:
      typeof branch === 'string' && branch
        ? { ...canvas.branches, [nodeId]: branch }
        : canvas.branches,
  };
}

/** 确认节点等人时没有开始事件，仍把它标成当前等待节点。 */
export function markWaiting(canvas: RunCanvas, nodeId: string): RunCanvas {
  return {
    ...canvas,
    animated: true,
    currentId: nodeId,
    phases: { ...canvas.phases, [nodeId]: 'waiting' },
  };
}

/** 失败停在当前节点上，不把它记成完成。 */
export function failNode(canvas: RunCanvas, nodeId: string | null): RunCanvas {
  if (!nodeId || canvas.phases[nodeId] !== 'running') {
    return { ...canvas, animated: false, currentId: null };
  }
  return {
    currentId: null,
    animated: false,
    phases: { ...canvas.phases, [nodeId]: 'failed' },
    branches: canvas.branches,
  };
}

/** 用户停止时收起呼吸动效。已完成的节点保留。 */
export function stopCanvas(canvas: RunCanvas): RunCanvas {
  const phases = { ...canvas.phases };
  if (canvas.currentId && phases[canvas.currentId] === 'running') {
    delete phases[canvas.currentId];
  }
  return { currentId: null, animated: false, phases, branches: canvas.branches };
}

/**
 * 流结束时停掉完成路径上的流动。
 * 停在确认节点时流也会马上关掉，这时入边还要继续流动，所以等待态原样留下。
 */
export function settleCanvas(canvas: RunCanvas): RunCanvas {
  if (canvas.currentId && canvas.phases[canvas.currentId] === 'waiting') return canvas;
  return { ...canvas, animated: false, currentId: null };
}

/**
 * 用已经播放或落库的条目还原画布。
 * 运行中的条目不还原成呼吸，避免刷新后把上次中断画成仍在执行。
 */
export function canvasFromEntries(entries: CanvasEntry[], waitingNodeId: string | null): RunCanvas {
  const phases: Record<string, NodePhase> = {};
  const branches: Record<string, string> = {};
  for (const entry of entries) {
    if (entry.status === 'running') continue;
    phases[entry.nodeId] = entry.status === 'failed' ? 'failed' : 'done';
    const branch = entry.outputs?.[BRANCH_FIELD];
    if (typeof branch === 'string' && branch) branches[entry.nodeId] = branch;
  }
  if (waitingNodeId) phases[waitingNodeId] = 'waiting';
  return { currentId: waitingNodeId, animated: false, phases, branches };
}

/**
 * 入边阶段。只有源节点已完成、且条件出边命中时才算走过。
 * 当前正在运行或等待的节点，其入边流动；其余走过的边留静态主色。
 */
export function edgePhase(edge: CanvasEdge, canvas: RunCanvas): EdgePhase {
  const sourcePhase = canvas.phases[edge.source];
  const targetPhase = canvas.phases[edge.target];
  if (sourcePhase !== 'done' || !targetPhase) return 'idle';
  const branch = canvas.branches[edge.source];
  const handle = edge.sourceHandle ?? undefined;
  if (branch !== undefined && branch !== handle) return 'idle';
  const current =
    canvas.animated &&
    canvas.currentId === edge.target &&
    (targetPhase === 'running' || targetPhase === 'waiting');
  return current ? 'active' : 'done';
}

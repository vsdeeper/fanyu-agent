import type { WorkflowDirection } from '@/app/api/workflow/_shared/types';

type LayoutNode = {
  id: string;
  position: { x: number; y: number };
};

type LayoutEdge = {
  source: string;
  target: string;
};

const ORIGIN = 40;
const HORIZONTAL_RANK_GAP = 300;
const HORIZONTAL_LANE_GAP = 180;
const VERTICAL_RANK_GAP = 220;
const VERTICAL_LANE_GAP = 260;

/**
 * 按连线层级重排节点坐标。
 * 层级是从没有入边的节点出发的最长路径。同一层先跟上上游的左右顺序，再按原坐标，避免每次切换乱跳。
 * 横向层级沿 x 拉开，竖向层级沿 y 拉开。手拖过的位置会被这次结果覆盖。
 */
export function layoutNodePositions(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  direction: WorkflowDirection,
): Map<string, { x: number; y: number }> {
  const ids = new Set(nodes.map((node) => node.id));
  const incoming = new Map<string, string[]>();
  for (const node of nodes) incoming.set(node.id, []);
  for (const edge of edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target) || edge.source === edge.target) continue;
    incoming.get(edge.target)?.push(edge.source);
  }

  const rank = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    const cached = rank.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const sources = incoming.get(id) ?? [];
    const value = sources.length === 0 ? 0 : 1 + Math.max(...sources.map(depth));
    visiting.delete(id);
    rank.set(id, value);
    return value;
  };
  for (const node of nodes) depth(node.id);

  const grouped = new Map<number, LayoutNode[]>();
  for (const node of nodes) {
    const level = rank.get(node.id) ?? 0;
    const list = grouped.get(level) ?? [];
    list.push(node);
    grouped.set(level, list);
  }

  const lane = new Map<string, number>();
  const levels = [...grouped.keys()].sort((left, right) => left - right);
  for (const level of levels) {
    const group = grouped.get(level) ?? [];
    group.sort((left, right) => compareLane(left, right, incoming, lane, direction));
    group.forEach((node, index) => lane.set(node.id, index));
  }

  const positions = new Map<string, { x: number; y: number }>();
  for (const node of nodes) {
    const level = rank.get(node.id) ?? 0;
    const index = lane.get(node.id) ?? 0;
    positions.set(
      node.id,
      direction === 'vertical'
        ? { x: ORIGIN + index * VERTICAL_LANE_GAP, y: ORIGIN + level * VERTICAL_RANK_GAP }
        : { x: ORIGIN + level * HORIZONTAL_RANK_GAP, y: ORIGIN + index * HORIZONTAL_LANE_GAP },
    );
  }
  return positions;
}

function compareLane(
  left: LayoutNode,
  right: LayoutNode,
  incoming: Map<string, string[]>,
  lane: Map<string, number>,
  direction: WorkflowDirection,
): number {
  const leftLane = upstreamLane(left.id, incoming, lane);
  const rightLane = upstreamLane(right.id, incoming, lane);
  if (leftLane !== rightLane) return leftLane - rightLane;
  const leftCross = direction === 'vertical' ? left.position.x : left.position.y;
  const rightCross = direction === 'vertical' ? right.position.x : right.position.y;
  if (leftCross !== rightCross) return leftCross - rightCross;
  const leftMain = direction === 'vertical' ? left.position.y : left.position.x;
  const rightMain = direction === 'vertical' ? right.position.y : right.position.x;
  if (leftMain !== rightMain) return leftMain - rightMain;
  return left.id < right.id ? -1 : 1;
}

function upstreamLane(
  id: string,
  incoming: Map<string, string[]>,
  lane: Map<string, number>,
): number {
  const sources = incoming.get(id) ?? [];
  if (sources.length === 0) return Number.POSITIVE_INFINITY;
  return Math.min(...sources.map((source) => lane.get(source) ?? 0));
}

import { CloseOutlined } from '@ant-design/icons';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useReactFlow,
  type EdgeProps,
} from '@xyflow/react';
import { edgePhase } from '../run-canvas';
import { useRunCanvas } from '../run-canvas-context';
import styles from './WorkflowEdge.module.css';

/** 画布连线。选中后在中点显示删除按钮。 */
export default function WorkflowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  source,
  target,
  sourceHandleId,
  selected,
  markerEnd,
  style,
}: EdgeProps) {
  const { deleteElements } = useReactFlow();
  const canvas = useRunCanvas();
  const phase = edgePhase({ source, target, sourceHandle: sourceHandleId }, canvas);
  const emphasized = selected || phase !== 'idle';
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          ...style,
          ...(emphasized
            ? {
                stroke: 'var(--workflow-selection-color, var(--fanyu-color-primary, #1677ff))',
                strokeWidth: 'var(--workflow-selection-width, 2px)',
              }
            : {}),
          ...(phase === 'active' ? { strokeDasharray: '6 4' } : {}),
        }}
        className={phase === 'active' ? styles.active : undefined}
      />
      {selected ? (
        <EdgeLabelRenderer>
          <button
            type="button"
            className={styles.remove}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            aria-label="删除连线"
            onClick={(event) => {
              event.stopPropagation();
              void deleteElements({ edges: [{ id }] });
            }}
          >
            <CloseOutlined />
          </button>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

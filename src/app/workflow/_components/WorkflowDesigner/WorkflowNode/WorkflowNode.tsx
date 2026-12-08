import { useEffect, useState } from 'react';
import { CloseOutlined } from '@ant-design/icons';
import { Popconfirm } from 'antd';
import {
  Handle,
  Position,
  useReactFlow,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';
import { ELSE_HANDLE } from '@/app/api/workflow/_shared/constants';
import { getStartVariableLabel } from '@/app/api/workflow/_shared/variable-label';
import { useWorkflowDirection } from '../direction';
import { armNodeDelete, subscribeNodeDeleteConfirm } from '../node-delete';
import { useRunCanvas } from '../run-canvas-context';
import type { FlowNode } from '../utils';
import styles from './WorkflowNode.module.css';
import { branchHandleStyle, endOutputNames, voiceReadModelName } from './utils';

const PHASE_CLASS = {
  running: styles.running,
  done: styles.done,
  waiting: styles.waiting,
  failed: styles.failed,
} as const;

const KIND_LABEL = {
  start: '开始',
  llm: '大模型',
  condition: '条件',
  confirm: '确认',
  voiceRead: '声音朗读',
  end: '结束',
} as const;

/** 画布上的节点外观。配置在右侧面板，节点本身只展示摘要和连线点。 */
export default function WorkflowNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { deleteElements } = useReactFlow();
  const updateNodeInternals = useUpdateNodeInternals();
  const direction = useWorkflowDirection();
  const phase = useRunCanvas().phases[id];
  const [confirmOpen, setConfirmOpen] = useState(false);
  const removable =
    data.kind === 'llm' ||
    data.kind === 'condition' ||
    data.kind === 'confirm' ||
    data.kind === 'voiceRead';
  const targetPosition = direction === 'vertical' ? Position.Top : Position.Left;
  const sourcePosition = direction === 'vertical' ? Position.Bottom : Position.Right;
  const branchCount = data.kind === 'condition' ? data.cases.length + 1 : 0;

  useEffect(() => subscribeNodeDeleteConfirm(id, () => setConfirmOpen(true)), [id]);
  // 出入口换边后，连线仍按测量时的左右方向画，会绕到节点侧面。
  useEffect(() => {
    updateNodeInternals(id);
  }, [direction, id, updateNodeInternals]);

  return (
    <div
      className={[styles.node, phase ? PHASE_CLASS[phase] : ''].filter(Boolean).join(' ')}
      style={data.kind === 'condition' ? { minHeight: 88 + data.cases.length * 22 } : undefined}
    >
      {removable && (selected || confirmOpen) ? (
        <Popconfirm
          title="确定删除该节点？"
          okText="删除"
          cancelText="取消"
          okButtonProps={{ danger: true }}
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          onConfirm={() => {
            armNodeDelete();
            void deleteElements({ nodes: [{ id }] });
          }}
        >
          <button
            type="button"
            className={`${styles.remove} nodrag nopan`}
            aria-label="删除节点"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <CloseOutlined />
          </button>
        </Popconfirm>
      ) : null}
      {data.kind !== 'start' ? <Handle type="target" position={targetPosition} /> : null}
      <div className={styles.kind}>{KIND_LABEL[data.kind]}</div>
      <div className={styles.title}>{data.title}</div>
      {data.kind === 'llm' ? (
        <div className={styles.meta}>{data.modelId.trim() || '未填写模型'}</div>
      ) : null}
      {data.kind === 'voiceRead' ? (
        <div className={styles.meta}>{voiceReadModelName(data.provider, data.modelId)}</div>
      ) : null}
      {data.kind === 'confirm' ? (
        <div className={styles.meta}>{data.mode === 'choice' ? '选择' : '全文'}</div>
      ) : null}
      {data.kind === 'start' ? (
        <div className={styles.meta}>
          {data.variables.map((item) => getStartVariableLabel(item)).join('、')}
        </div>
      ) : null}
      {data.kind === 'end' ? (
        <div className={styles.meta}>{endOutputNames(data.outputs)}</div>
      ) : null}
      {data.kind === 'condition' ? (
        <div>
          {data.cases.map((item, index) => (
            <div key={item.id} className={styles.branch}>
              {item.operator === 'eq'
                ? '等于'
                : item.operator === 'contains'
                  ? '包含'
                  : item.operator === 'empty'
                    ? '为空'
                    : '不为空'}
              <Handle
                type="source"
                position={sourcePosition}
                id={item.id}
                style={branchHandleStyle(direction, index, branchCount)}
              />
            </div>
          ))}
          <div className={styles.branch}>
            否则
            <Handle
              type="source"
              position={sourcePosition}
              id={ELSE_HANDLE}
              style={branchHandleStyle(direction, data.cases.length, branchCount)}
            />
          </div>
        </div>
      ) : null}
      {data.kind === 'start' ||
      data.kind === 'llm' ||
      data.kind === 'confirm' ||
      data.kind === 'voiceRead' ? (
        <Handle type="source" position={sourcePosition} />
      ) : null}
    </div>
  );
}

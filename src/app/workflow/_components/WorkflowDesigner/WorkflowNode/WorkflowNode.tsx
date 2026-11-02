import { useEffect, useState } from 'react';
import { CloseOutlined } from '@ant-design/icons';
import { Popconfirm } from 'antd';
import { Handle, Position, useReactFlow, type NodeProps } from '@xyflow/react';
import { ELSE_HANDLE } from '@/app/api/workflow/_shared/constants';
import { armNodeDelete, subscribeNodeDeleteConfirm } from '../node-delete';
import type { FlowNode } from '../utils';
import styles from './WorkflowNode.module.css';

const KIND_LABEL = {
  start: '开始',
  llm: '大模型',
  condition: '条件',
  confirm: '确认',
  end: '结束',
} as const;

/** 画布上的节点外观。配置在右侧面板，节点本身只展示摘要和连线点。 */
export default function WorkflowNode({ id, data, selected }: NodeProps<FlowNode>) {
  const { deleteElements } = useReactFlow();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const removable = data.kind === 'llm' || data.kind === 'condition' || data.kind === 'confirm';

  useEffect(() => subscribeNodeDeleteConfirm(id, () => setConfirmOpen(true)), [id]);

  return (
    <div
      className={styles.node}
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
      {data.kind !== 'start' ? <Handle type="target" position={Position.Left} /> : null}
      <div className={styles.kind}>{KIND_LABEL[data.kind]}</div>
      <div className={styles.title}>{data.title}</div>
      {data.kind === 'llm' ? (
        <div className={styles.meta}>{data.modelId.trim() || '未填写模型'}</div>
      ) : null}
      {data.kind === 'confirm' ? (
        <div className={styles.meta}>{data.mode === 'choice' ? '选择' : '全文'}</div>
      ) : null}
      {data.kind === 'start' ? (
        <div className={styles.meta}>{data.variables.map((item) => item.name).join('、')}</div>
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
                position={Position.Right}
                id={item.id}
                style={{ top: 64 + index * 22 }}
              />
            </div>
          ))}
          <div className={styles.branch}>
            否则
            <Handle
              type="source"
              position={Position.Right}
              id={ELSE_HANDLE}
              style={{ top: 64 + data.cases.length * 22 }}
            />
          </div>
        </div>
      ) : null}
      {data.kind === 'start' || data.kind === 'llm' || data.kind === 'confirm' ? (
        <Handle type="source" position={Position.Right} />
      ) : null}
    </div>
  );
}

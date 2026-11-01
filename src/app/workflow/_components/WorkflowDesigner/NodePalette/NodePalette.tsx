import type { DragEvent } from 'react';
import { BranchesOutlined, RobotOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { PALETTE_MIME } from '../constants';
import styles from './NodePalette.module.css';

type NodePaletteProps = {
  onAdd: (kind: 'llm' | 'condition') => void;
};

/** 左侧节点栏。拖到画布或点击即可加入大模型、条件。开始和结束每张图只有一个。 */
export default function NodePalette({ onAdd }: NodePaletteProps) {
  const bindDrag = (kind: 'llm' | 'condition') => (event: DragEvent<HTMLElement>) => {
    event.dataTransfer.setData(PALETTE_MIME, kind);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside className={styles.palette}>
      <p className={styles.hint}>拖到画布，或点击添加</p>
      <Button
        block
        icon={<RobotOutlined />}
        className={styles.item}
        draggable
        onDragStart={bindDrag('llm')}
        onClick={() => onAdd('llm')}
      >
        大模型
      </Button>
      <Button
        block
        icon={<BranchesOutlined />}
        className={styles.item}
        draggable
        onDragStart={bindDrag('condition')}
        onClick={() => onAdd('condition')}
      >
        条件
      </Button>
    </aside>
  );
}

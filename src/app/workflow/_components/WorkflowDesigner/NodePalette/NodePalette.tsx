import type { DragEvent } from 'react';
import {
  BranchesOutlined,
  CheckCircleOutlined,
  RobotOutlined,
  SoundOutlined,
} from '@ant-design/icons';
import { Button } from 'antd';
import { PALETTE_MIME } from '../constants';
import styles from './NodePalette.module.css';

export type PaletteKind = 'llm' | 'condition' | 'confirm' | 'voiceRead';

type NodePaletteProps = {
  onAdd: (kind: PaletteKind) => void;
  disabled?: boolean;
};

/** 左侧节点栏。拖到画布或点击即可加入大模型、条件、确认、声音朗读。开始和结束每张图只有一个。 */
export default function NodePalette({ onAdd, disabled = false }: NodePaletteProps) {
  const bindDrag = (kind: PaletteKind) => (event: DragEvent<HTMLElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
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
        draggable={!disabled}
        disabled={disabled}
        onDragStart={bindDrag('llm')}
        onClick={() => onAdd('llm')}
      >
        大模型
      </Button>
      <Button
        block
        icon={<BranchesOutlined />}
        className={styles.item}
        draggable={!disabled}
        disabled={disabled}
        onDragStart={bindDrag('condition')}
        onClick={() => onAdd('condition')}
      >
        条件
      </Button>
      <Button
        block
        icon={<CheckCircleOutlined />}
        className={styles.item}
        draggable={!disabled}
        disabled={disabled}
        onDragStart={bindDrag('confirm')}
        onClick={() => onAdd('confirm')}
      >
        确认
      </Button>
      <Button
        block
        icon={<SoundOutlined />}
        className={styles.item}
        draggable={!disabled}
        disabled={disabled}
        onDragStart={bindDrag('voiceRead')}
        onClick={() => onAdd('voiceRead')}
      >
        声音朗读
      </Button>
    </aside>
  );
}

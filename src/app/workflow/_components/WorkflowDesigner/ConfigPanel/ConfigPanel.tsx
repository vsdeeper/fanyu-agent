import type { ReactNode } from 'react';
import { Segmented } from 'antd';
import type { WorkflowNodeData } from '@/app/api/workflow/_shared/types';
import type { UpstreamOption } from '../utils';
import ConditionFields from './ConditionFields';
import ConfirmFields from './ConfirmFields';
import EndFields from './EndFields';
import LlmFields from './LlmFields';
import StartFields from './StartFields';
import styles from './ConfigPanel.module.css';

type ConfigPanelProps = {
  side: 'config' | 'run';
  onSideChange: (side: 'config' | 'run') => void;
  nodeId: string | null;
  data: WorkflowNodeData | null;
  upstream: UpstreamOption[];
  onChange: (data: WorkflowNodeData) => void;
  /** 运行被拦住时递增，用来让当前大模型表单标出缺项。 */
  errorToken: number;
  run: ReactNode;
};

/** 右栏在节点配置和本次运行之间切换。 */
export default function ConfigPanel({
  side,
  onSideChange,
  nodeId,
  data,
  upstream,
  onChange,
  errorToken,
  run,
}: ConfigPanelProps) {
  return (
    <aside className={styles.panel}>
      <div className={styles.switcher}>
        <Segmented
          block
          value={side}
          options={[
            { label: '配置', value: 'config' },
            { label: '运行', value: 'run' },
          ]}
          onChange={(value) => onSideChange(value as 'config' | 'run')}
        />
      </div>
      <div className={styles.body}>
        {side === 'run' ? (
          run
        ) : !data || !nodeId ? (
          <p className={styles.empty}>选择一个节点</p>
        ) : data.kind === 'start' ? (
          <StartFields key={nodeId} data={data} onChange={onChange} />
        ) : data.kind === 'llm' ? (
          <LlmFields
            key={nodeId}
            data={data}
            upstream={upstream}
            onChange={onChange}
            errorToken={errorToken}
          />
        ) : data.kind === 'condition' ? (
          <ConditionFields key={nodeId} data={data} upstream={upstream} onChange={onChange} />
        ) : data.kind === 'confirm' ? (
          <ConfirmFields key={nodeId} data={data} onChange={onChange} />
        ) : (
          <EndFields key={nodeId} data={data} upstream={upstream} onChange={onChange} />
        )}
      </div>
    </aside>
  );
}

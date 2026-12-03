import type { ReactNode } from 'react';
import { Segmented } from 'antd';
import type { WorkflowNodeData } from '@/app/api/workflow/_shared/types';
import type { UpstreamOption } from '../utils';
import ConditionFields from './ConditionFields';
import ConfirmFields from './ConfirmFields';
import EndFields from './EndFields';
import LlmFields from './LlmFields';
import StartFields from './StartFields';
import VoiceReadFields from './VoiceReadFields/VoiceReadFields';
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
  /** 工作流已被 AI 工作室绑定，配置只可看。 */
  locked?: boolean;
  /** 当前画布上声音朗读已经选中的音色，含还没保存的。 */
  draftVoiceIds?: readonly string[];
  /** 当前正在编辑的工作流。 */
  workflowId: string;
  /** 工作流保存成功后递增，用来重算音色被哪些工作流引用。 */
  voiceUsageRevision?: number;
  /**
   * 朗读插入变量时展开的正文。key 是 `节点id.字段`。
   * 只传给声音朗读。
   */
  variableTexts?: Record<string, string>;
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
  locked = false,
  draftVoiceIds = [],
  workflowId,
  voiceUsageRevision = 0,
  variableTexts,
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
        <div className={locked && side === 'config' ? styles.locked : undefined}>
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
          ) : data.kind === 'voiceRead' ? (
            <VoiceReadFields
              key={nodeId}
              data={data}
              upstream={upstream}
              onChange={onChange}
              errorToken={errorToken}
              draftVoiceIds={draftVoiceIds}
              workflowId={workflowId}
              voiceUsageRevision={voiceUsageRevision}
              variableTexts={variableTexts}
            />
          ) : (
            <EndFields key={nodeId} data={data} upstream={upstream} onChange={onChange} />
          )}
        </div>
      </div>
    </aside>
  );
}

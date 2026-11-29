import { Button, Modal } from 'antd';
import { isWorkflowAudioUrl } from '@/app/api/workflow/_shared/audio-url';
import {
  WORKFLOW_CHOICES_SOURCE_FIELD,
  WORKFLOW_SOURCES_FIELD,
} from '@/app/api/workflow/_shared/constants';
import { outputFieldLabel } from './utils';
import { stripWorkflowChoices } from '@/app/api/workflow/_shared/choices';
import RunMarkdown from '../RunMarkdown';
import SourceList from './SourceList/SourceList';
import { parseWorkflowSources } from './SourceList/utils';
import styles from './RunOutputModal.module.css';

type RunOutputModalProps = {
  open: boolean;
  title: string;
  markdown: boolean;
  text: string;
  /** 有可展示正文且应显示字数时的字数。 */
  wordCount?: number | null;
  outputs?: Record<string, string>;
  onClose: () => void;
};

/** 已完成节点的长正文。卡片里只留标题，点开后再看全文。朗读结果用播放器。 */
export default function RunOutputModal({
  open,
  title,
  markdown,
  text,
  wordCount = null,
  outputs,
  onClose,
}: RunOutputModalProps) {
  const shown = stripWorkflowChoices(text);
  const sources = parseWorkflowSources(outputs?.[WORKFLOW_SOURCES_FIELD]);
  const fields = outputs
    ? Object.fromEntries(
        Object.entries(outputs)
          .filter(
            ([key]) => key !== WORKFLOW_CHOICES_SOURCE_FIELD && key !== WORKFLOW_SOURCES_FIELD,
          )
          .map(([key, value]) => [key, markdown ? stripWorkflowChoices(value) : value]),
      )
    : undefined;
  const hasFields = Boolean(fields && Object.keys(fields).length > 0);
  const modalTitle = (
    <span>
      {title}
      {wordCount != null ? <span className={styles.wordCount}>共 {wordCount} 字</span> : null}
    </span>
  );
  return (
    <Modal
      title={modalTitle}
      open={open}
      width={720}
      destroyOnHidden
      onCancel={onClose}
      footer={<Button onClick={onClose}>关闭</Button>}
    >
      <div className={styles.body}>
        {shown ? (
          markdown ? (
            <RunMarkdown content={shown} streaming={false} />
          ) : (
            <pre className={styles.pre}>{shown}</pre>
          )
        ) : null}
        {!shown && hasFields && fields
          ? Object.entries(fields).map(([key, value]) => (
              <div key={key} className={styles.output}>
                <div className={styles.field}>{outputFieldLabel(key)}</div>
                {isWorkflowAudioUrl(value) ? (
                  <audio className={styles.audio} controls preload="none" src={value} />
                ) : markdown ? (
                  <RunMarkdown content={value} streaming={false} />
                ) : (
                  <pre className={styles.pre}>{value}</pre>
                )}
              </div>
            ))
          : null}
        <SourceList sources={sources} />
      </div>
    </Modal>
  );
}

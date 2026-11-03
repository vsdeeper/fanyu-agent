import { Button, Modal } from 'antd';
import { WORKFLOW_CHOICES_SOURCE_FIELD } from '@/app/api/workflow/_shared/constants';
import { stripWorkflowChoices } from '@/app/api/workflow/_shared/choices';
import RunMarkdown from '../RunMarkdown';
import styles from './RunOutputModal.module.css';

type RunOutputModalProps = {
  open: boolean;
  title: string;
  markdown: boolean;
  text: string;
  outputs?: Record<string, string>;
  onClose: () => void;
};

/** 已完成节点的长正文。卡片里只留标题，点开后再看全文。 */
export default function RunOutputModal({
  open,
  title,
  markdown,
  text,
  outputs,
  onClose,
}: RunOutputModalProps) {
  const shown = stripWorkflowChoices(text);
  const fields = outputs
    ? Object.fromEntries(
        Object.entries(outputs)
          .filter(([key]) => key !== WORKFLOW_CHOICES_SOURCE_FIELD)
          .map(([key, value]) => [key, markdown ? stripWorkflowChoices(value) : value]),
      )
    : undefined;
  const hasFields = Boolean(fields && Object.keys(fields).length > 0);
  return (
    <Modal
      title={title}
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
        {!shown && hasFields && fields ? (
          markdown ? (
            Object.entries(fields).map(([key, value]) => (
              <div key={key} className={styles.output}>
                <div className={styles.field}>{key}</div>
                <RunMarkdown content={value} streaming={false} />
              </div>
            ))
          ) : (
            <pre className={styles.pre}>
              {Object.entries(fields)
                .map(([key, value]) => `${key}: ${value}`)
                .join('\n')}
            </pre>
          )
        ) : null}
      </div>
    </Modal>
  );
}

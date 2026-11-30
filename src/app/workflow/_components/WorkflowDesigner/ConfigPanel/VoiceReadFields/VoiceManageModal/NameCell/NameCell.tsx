import type { SpeechVoice } from '@/app/api/voices/_shared/types';
import NameEditor from './NameEditor';
import styles from './NameCell.module.css';

type NameCellProps = {
  voice: SpeechVoice;
  editing: boolean;
  onStartEdit: () => void;
  onSave: (name: string) => Promise<void>;
  onCancel: () => void;
};

/** 名称单元格：悬停出框，点击后进入输入。 */
export default function NameCell({ voice, editing, onStartEdit, onSave, onCancel }: NameCellProps) {
  if (editing) {
    return <NameEditor initialName={voice.name} onSave={onSave} onCancel={onCancel} />;
  }
  return (
    <div className={styles.value} onClick={onStartEdit}>
      {voice.name}
    </div>
  );
}

import { Card, Input, Select } from 'antd';
import type { UpstreamOption } from '../../utils';
import { appendPrompt } from '../utils';
import { INSERT_VARIABLE_PLACEHOLDER } from './constants';
import styles from './PromptEditor.module.css';

type PromptEditorProps = {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  options: UpstreamOption[];
  minRows: number;
  maxRows: number;
};

/** 一条提示词：卡片里上面插入变量，下面编辑正文。 */
export default function PromptEditor({
  id,
  value,
  onChange,
  onBlur,
  options,
  minRows,
  maxRows,
}: PromptEditorProps) {
  return (
    <Card size="small">
      <div className={styles.editor}>
        <Select
          placeholder={INSERT_VARIABLE_PLACEHOLDER}
          value={null}
          options={options}
          onChange={(token: string) => onChange?.(appendPrompt(value ?? '', `{{${token}}}`))}
        />
        <Input.TextArea
          id={id}
          value={value}
          autoSize={{ minRows, maxRows }}
          onChange={(event) => onChange?.(event.target.value)}
          onBlur={onBlur}
        />
      </div>
    </Card>
  );
}

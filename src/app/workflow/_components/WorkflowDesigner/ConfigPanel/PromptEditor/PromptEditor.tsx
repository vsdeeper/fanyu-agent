import { App, Card, Input, Select } from 'antd';
import type { UpstreamOption } from '../../utils';
import type { SystemPromptPreset } from '../system-prompt-presets';
import { appendPrompt, appendPromptBlock } from '../utils';
import {
  INSERT_PRESET_PLACEHOLDER,
  INSERT_VARIABLE_PLACEHOLDER,
  PRESET_ALREADY_PRESENT,
} from './constants';
import styles from './PromptEditor.module.css';

type PromptEditorProps = {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  options: UpstreamOption[];
  /** 有则在变量旁提供可插入的预设，只用于系统提示词。 */
  presets?: SystemPromptPreset[];
  minRows: number;
  maxRows: number;
};

/** 一条提示词：上面插入变量，有预设时一并插入，下面编辑正文。 */
export default function PromptEditor({
  id,
  value,
  onChange,
  onBlur,
  options,
  presets,
  minRows,
  maxRows,
}: PromptEditorProps) {
  const { message } = App.useApp();
  const current = value ?? '';

  return (
    <Card size="small">
      <div className={styles.editor}>
        <div className={styles.toolbar}>
          {presets && presets.length > 0 ? (
            <Select
              className={styles.tool}
              placeholder={INSERT_PRESET_PLACEHOLDER}
              value={null}
              options={presets.map((item) => ({ value: item.id, label: item.label }))}
              onChange={(presetId: string) => {
                const preset = presets.find((item) => item.id === presetId);
                if (!preset) return;
                const next = appendPromptBlock(current, preset.body);
                if (!next.inserted) {
                  message.info(PRESET_ALREADY_PRESENT);
                  return;
                }
                onChange?.(next.text);
              }}
            />
          ) : null}
          <Select
            className={styles.tool}
            placeholder={INSERT_VARIABLE_PLACEHOLDER}
            value={null}
            options={options}
            onChange={(token: string) => onChange?.(appendPrompt(current, `{{${token}}}`))}
          />
        </div>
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

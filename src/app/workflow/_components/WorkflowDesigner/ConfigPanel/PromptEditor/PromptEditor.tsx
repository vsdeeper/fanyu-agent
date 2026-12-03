import { useEffect, useRef, type SyntheticEvent } from 'react';
import { DownOutlined, PauseOutlined } from '@ant-design/icons';
import { App, Button, Card, Dropdown, Input, Select } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { insertSpeechMarkup, speechPauseToken } from '@/app/api/voices/_shared/speech-markup';
import {
  promptHasPreset,
  type SystemPromptPreset,
} from '@/app/api/workflow/_shared/prompt-presets';
import {
  displayPromptTokens,
  promptVariableToken,
  storePromptTokens,
} from '@/app/api/workflow/_shared/template';
import type { UpstreamOption } from '../../utils';
import { insertPrompt } from '../utils';
import {
  EMPTY_SPEECH_VARIABLE_MESSAGE,
  INSERT_PRESET_PLACEHOLDER,
  INSERT_VARIABLE_PLACEHOLDER,
  PRESET_ALREADY_PRESENT,
} from './constants';
import styles from './PromptEditor.module.css';
import { INSERT_PAUSE_PLACEHOLDER, PAUSE_OPTIONS } from './speech-markup-constants';

type PromptEditorProps = {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  options: UpstreamOption[];
  /** 有则提供可插入的预设，只用于系统提示词。 */
  presets?: SystemPromptPreset[];
  /**
   * 为 false 时不提供插入变量。
   * 正文里已经写过的变量仍按原样显示和保存，运行时照常替换。
   */
  insertVariable?: boolean;
  /**
   * 声音朗读专用：工具栏提供插入停顿。
   * 大模型等其它用途不要打开。
   */
  speechMarkup?: boolean;
  /**
   * 朗读专用：插入变量时用这里的正文，而不是留下 `{{节点.字段}}`。
   * key 与 options.value 相同（`节点id.字段`）。
   */
  variableTexts?: Record<string, string>;
  /** 空态提示。声音朗读可传入带停顿占位的示例正文。 */
  placeholder?: string;
  /** 初始行数。之后的高度由用户拖右下角决定。 */
  rows: number;
};

/** 一条提示词：系统提示词只插入预设，用户提示词插入变量，下面编辑正文。 */
export default function PromptEditor({
  id,
  value,
  onChange,
  onBlur,
  options,
  presets,
  insertVariable = true,
  speechMarkup = false,
  variableTexts,
  placeholder,
  rows,
}: PromptEditorProps) {
  const { message } = App.useApp();
  const areaRef = useRef<TextAreaRef>(null);
  /** 还没点过输入框时是 null，插入时当作光标在末尾。 */
  const selectionRef = useRef<{ start: number; end: number } | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const current = value ?? '';
  const shown = displayPromptTokens(current, presets ?? [], options);

  const rememberSelection = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    const element = event.currentTarget;
    selectionRef.current = { start: element.selectionStart, end: element.selectionEnd };
  };

  const insertDisplayed = (displayToken: string) => {
    const range = selectionRef.current ?? { start: shown.length, end: shown.length };
    // 朗读文字要连成一段播：变量行内插入。大模型提示词仍用换行把占位和正文分开。
    const inserted = speechMarkup
      ? insertSpeechMarkup(shown, displayToken, range.start, range.end)
      : insertPrompt(shown, displayToken, range.start, range.end);
    selectionRef.current = { start: inserted.caret, end: inserted.caret };
    pendingCaret.current = inserted.caret;
    onChange?.(storePromptTokens(inserted.text, presets ?? [], options));
  };

  /** 停顿标记行内插入，不额外换行。 */
  const insertMarkup = (token: string) => {
    const range = selectionRef.current ?? { start: shown.length, end: shown.length };
    const inserted = insertSpeechMarkup(shown, token, range.start, range.end);
    selectionRef.current = { start: inserted.caret, end: inserted.caret };
    pendingCaret.current = inserted.caret;
    onChange?.(storePromptTokens(inserted.text, presets ?? [], options));
  };

  // 受控文本换过之后，光标才能落到新占位后面；点下拉时输入框已经失焦。
  useEffect(() => {
    const caret = pendingCaret.current;
    if (caret == null) return;
    pendingCaret.current = null;
    const textarea = areaRef.current?.resizableTextArea?.textArea;
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(caret, caret);
  }, [shown]);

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
                if (promptHasPreset(current, preset.id)) {
                  message.info(PRESET_ALREADY_PRESENT);
                  return;
                }
                insertDisplayed(`{{${preset.label}}}`);
              }}
            />
          ) : null}
          {insertVariable ? (
            <Select
              className={styles.tool}
              placeholder={INSERT_VARIABLE_PLACEHOLDER}
              value={null}
              options={options}
              onChange={(token: string) => {
                if (speechMarkup) {
                  const body = variableTexts?.[token] ?? '';
                  if (!body.trim()) {
                    message.warning(EMPTY_SPEECH_VARIABLE_MESSAGE);
                    return;
                  }
                  insertDisplayed(body);
                  return;
                }
                const option = options.find((item) => item.value === token);
                insertDisplayed(option ? promptVariableToken(option.label) : `{{${token}}}`);
              }}
            />
          ) : null}
        </div>
        {/* autoSize 会写上 resize:none 和 max-height，右下角拖动手柄会失效 */}
        <Input.TextArea
          id={id}
          ref={areaRef}
          value={shown}
          rows={rows}
          placeholder={placeholder}
          onSelect={rememberSelection}
          onClick={rememberSelection}
          onKeyUp={rememberSelection}
          onChange={(event) => {
            rememberSelection(event);
            onChange?.(storePromptTokens(event.target.value, presets ?? [], options));
          }}
          onBlur={(event) => {
            rememberSelection(event);
            onBlur?.();
          }}
        />
        {speechMarkup ? (
          <div className={styles.speechMarkup}>
            <Dropdown
              menu={{
                items: PAUSE_OPTIONS.map((item) => ({
                  key: String(item.value),
                  label: item.label,
                })),
                onClick: ({ key }) => {
                  insertMarkup(speechPauseToken(Number(key)));
                },
              }}
            >
              <Button size="small" icon={<PauseOutlined />}>
                {INSERT_PAUSE_PLACEHOLDER}
                <DownOutlined className={styles.caret} />
              </Button>
            </Dropdown>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

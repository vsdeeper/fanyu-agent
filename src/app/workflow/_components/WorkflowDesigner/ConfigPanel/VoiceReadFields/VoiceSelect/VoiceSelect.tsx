import { AudioOutlined, UnorderedListOutlined } from '@ant-design/icons';
import { Button, Flex, Select, Tooltip } from 'antd';
import { VOICE_CLONE_LABEL, VOICE_MANAGE_LABEL } from '../constants';
import styles from './VoiceSelect.module.css';

type VoiceOption = {
  value: string;
  label: string;
};

type VoiceSelectProps = {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  options: VoiceOption[];
  onClone: () => void;
  onManage: () => void;
};

/** 音色选择、克隆和管理排在同一行。标题由外层表单项单独占一行。 */
export default function VoiceSelect({
  id,
  value,
  onChange,
  options,
  onClone,
  onManage,
}: VoiceSelectProps) {
  return (
    <div className={styles.row}>
      <Select
        id={id}
        allowClear
        className={styles.grow}
        // 空字符串在 Select 里仍算已选，占位和清空图标都不会出现
        value={value || undefined}
        options={options}
        placeholder="请选择音色"
        popupMatchSelectWidth={false}
        onChange={(next) => onChange?.(next ?? '')}
      />
      <Flex align="center" gap={0}>
        <Tooltip title={VOICE_CLONE_LABEL}>
          <Button
            type="text"
            shape="circle"
            icon={<AudioOutlined />}
            aria-label={VOICE_CLONE_LABEL}
            onClick={onClone}
          />
        </Tooltip>
        <Tooltip title={VOICE_MANAGE_LABEL}>
          <Button
            type="text"
            shape="circle"
            icon={<UnorderedListOutlined />}
            aria-label={VOICE_MANAGE_LABEL}
            onClick={onManage}
          />
        </Tooltip>
      </Flex>
    </div>
  );
}

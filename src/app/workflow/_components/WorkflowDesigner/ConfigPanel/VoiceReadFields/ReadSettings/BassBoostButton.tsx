import { Button, Tooltip } from 'antd';
import { SPEECH_BASS_LABEL, SPEECH_BASS_TOOLTIP } from './constants';

type BassBoostButtonProps = {
  value?: boolean;
  onChange?: (value: boolean) => void;
  disabled?: boolean;
};

/** 低音增强。点一下打开，再点一下关闭。不是 WAV 时不可开。 */
export default function BassBoostButton({ value, onChange, disabled }: BassBoostButtonProps) {
  return (
    <Tooltip title={SPEECH_BASS_TOOLTIP}>
      <span>
        <Button
          type={value ? 'primary' : 'default'}
          disabled={disabled}
          onClick={() => onChange?.(!value)}
        >
          {SPEECH_BASS_LABEL}
        </Button>
      </span>
    </Tooltip>
  );
}

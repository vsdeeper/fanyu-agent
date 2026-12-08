import { useEffect, useState } from 'react';
import { DEFAULT_MICROPHONE_LABEL } from '../constants';

/** 读取第一个音频输入设备的名称。未授权时浏览器往往不给名字，回落到默认文案。 */
export function useMicrophoneLabel(refreshToken: number) {
  const [label, setLabel] = useState(DEFAULT_MICROPHONE_LABEL);

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    let cancelled = false;
    void navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (cancelled) return;
        const name = devices.find((device) => device.kind === 'audioinput')?.label.trim();
        setLabel(name || DEFAULT_MICROPHONE_LABEL);
      })
      .catch(() => {
        if (!cancelled) setLabel(DEFAULT_MICROPHONE_LABEL);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  return label;
}

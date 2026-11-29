'use client';

import { SettingOutlined } from '@ant-design/icons';
import { Button, Tooltip } from 'antd';
import { PROVIDER_SETTINGS_TITLE } from './constants';
import { useOpenAppSettings } from './context';

/** 顶栏里的应用配置入口，样式与主题切换按钮一致。 */
export default function AppSettingsButton() {
  const openSettings = useOpenAppSettings();

  return (
    <Tooltip title={PROVIDER_SETTINGS_TITLE}>
      <Button
        type="text"
        shape="circle"
        aria-label={PROVIDER_SETTINGS_TITLE}
        icon={<SettingOutlined style={{ fontSize: 16 }} />}
        onClick={openSettings}
      />
    </Tooltip>
  );
}

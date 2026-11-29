'use client';

import { useThemeMode } from '@/components/theme';
import ModeSwitch from '@/components/ModeSwitch';
import AppSettingsButton from '../ProviderSettings/AppSettingsButton';
import styles from './HeaderActions.module.css';

/**
 * 页面顶栏右侧：主题切换在前，应用配置在后。
 * 一起等主题水合后再出现，避免配置按钮先占位、主题图标插入时被挤开。
 */
export default function HeaderActions() {
  const { hydrated } = useThemeMode();
  if (!hydrated) return null;

  return (
    <div className={styles.actions}>
      <ModeSwitch />
      <AppSettingsButton />
    </div>
  );
}

import { useEffect } from 'react';

import { useChatSettingsStore } from '@/stores/chat-settings';

/** 对话设置：localStorage 持久化 + 底栏/Modal 共享。凭据在应用配置，不从这里改。 */
export function useChatSettings() {
  const settings = useChatSettingsStore((s) => s.chatSettings);
  const providerConfigs = useChatSettingsStore((s) => s.providerConfigs);
  const hydrate = useChatSettingsStore((s) => s.hydrate);
  const setChatSettings = useChatSettingsStore((s) => s.setChatSettings);
  const setChatProvider = useChatSettingsStore((s) => s.setChatProvider);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return {
    settings,
    providerConfigs,
    updateSettings: setChatSettings,
    updateChatProvider: setChatProvider,
    ready: settings != null,
  };
}

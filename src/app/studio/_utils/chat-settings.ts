import 'client-only';

import type { ModelRuntimeSettings } from '@/app/api/chat/_shared/chat-settings';
import { getAntdMessage } from '@/lib/client/antd-message';
import { useChatSettingsStore } from '@/stores/chat-settings';

export const CHAT_SETTINGS_REQUIRED = '请先在对话页完成对话设置';

/**
 * 拼出本轮请求的模型运行配置：应用配置里的供应商凭据 + 对话设置。
 * 对话设置未配齐时 Toast 并抛错（由调用方中止）。会尝试同步 hydrate。
 */
export function getRequiredModelRuntime(): ModelRuntimeSettings {
  const store = useChatSettingsStore.getState();
  if (!store.hydrated) {
    store.hydrate();
  }
  const chatSettings = useChatSettingsStore.getState().chatSettings;
  if (!chatSettings) {
    try {
      getAntdMessage().warning(CHAT_SETTINGS_REQUIRED);
    } catch {
      // 测试或 App 未挂载时仍抛错，由调用方处理
    }
    throw new Error(CHAT_SETTINGS_REQUIRED);
  }
  return { ...chatSettings, providerConfigs: useChatSettingsStore.getState().providerConfigs };
}

/** 把模型运行配置合并进请求体（顶层 settings） */
export function withModelRuntimeBody<T>(body: T): T & { settings: ModelRuntimeSettings } {
  return { ...(body as object), settings: getRequiredModelRuntime() } as T & {
    settings: ModelRuntimeSettings;
  };
}

import type { ChatModelsConfig, ChatProviderId, ImageCapabilityConfig } from '@/lib/model/types';

export type SettingsClipboardSection = 'chat' | 'generate' | 'edit';

export type ChatClipboardValue = {
  chatProvider: ChatProviderId;
  chatModels: ChatModelsConfig;
  reasoningEffort?: string;
};

export type SettingsClipboardData = {
  chat: ChatClipboardValue;
  generate: ImageCapabilityConfig;
  edit: ImageCapabilityConfig;
};

import type {
  ChatModelsConfig,
  ChatProviderId,
  ImageCapabilityConfig,
  ProviderCredential,
} from '@/app/api/chat/_shared/chat-settings';

export type SettingsClipboardSection = 'providers' | 'chat' | 'generate' | 'edit';

export type ChatClipboardValue = {
  chatProvider: ChatProviderId;
  chatModels: ChatModelsConfig;
  reasoningEffort?: string;
};

export type SettingsClipboardData = {
  providers: ProviderCredential[];
  chat: ChatClipboardValue;
  generate: ImageCapabilityConfig;
  edit: ImageCapabilityConfig;
};

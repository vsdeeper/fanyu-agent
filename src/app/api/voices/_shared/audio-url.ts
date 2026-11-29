const VOICE_AUDIO_URL = /^\/api\/voices\/audio\/[A-Za-z0-9_-]+$/;

/** 试听文件的本地地址。 */
export function voiceAudioUrl(assetId: string): string {
  return `/api/voices/audio/${assetId}`;
}

/** 是否是音色库里的试听地址。 */
export function isVoiceAudioUrl(value: string): boolean {
  return VOICE_AUDIO_URL.test(value);
}

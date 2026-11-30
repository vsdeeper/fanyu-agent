import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpeechVoice } from '@/app/api/voices/_shared/types';

const voice = (previewUrl: string | null): SpeechVoice => ({
  id: 'voice-1',
  provider: 'bailian',
  modelId: 'qwen-audio-3.0-tts-plus',
  name: '音色',
  voiceId: 'voice-a',
  previewUrl,
  createdAt: '2026-01-01T00:00:00.000Z',
  workflows: [],
});

async function loadPlay() {
  vi.resetModules();
  const mod = await import('./utils');
  return mod.playVoicePreview;
}

describe('playVoicePreview', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('还没过期时才播放', async () => {
    const play = vi.fn(async () => undefined);
    vi.stubGlobal(
      'Audio',
      class {
        src = '';
        play = play;
      },
    );
    const playVoicePreview = await loadPlay();
    await playVoicePreview(voice('/api/voices/audio/a'), async () => null);
    expect(play).toHaveBeenCalledOnce();
  });

  it('合成回来时已经换了另一条，就不再开播', async () => {
    const play = vi.fn(async () => undefined);
    vi.stubGlobal(
      'Audio',
      class {
        src = '';
        play = play;
      },
    );
    const playVoicePreview = await loadPlay();
    let current = true;
    let release: (url: string) => void = () => undefined;
    const pending = playVoicePreview(
      voice(null),
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
      () => current,
    );
    current = false;
    release('/api/voices/audio/b');
    await pending;
    expect(play).not.toHaveBeenCalled();
  });
});

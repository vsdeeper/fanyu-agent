import { useEffect, useRef, useState } from 'react';
import { App } from 'antd';
import type {
  SpeechAudition,
  SpeechSampleRate,
  SpeechStyleId,
} from '@/app/api/voices/_shared/types';
import { ApiClientError, apiPost } from '@/lib/client/api-client';
import type { ProviderCredential } from '@/lib/model/types';

type AuditionSettings = {
  rate: number;
  volume: number;
  pitch: number;
  style: SpeechStyleId;
  bassBoost: boolean;
  sampleRate: SpeechSampleRate;
};

type UseSpeechAuditionArgs = {
  voiceId: string | null;
  providerConfigs: readonly ProviderCredential[];
};

type LatestAudition = {
  voiceId: string | null;
  providerConfigs: readonly ProviderCredential[];
  message: ReturnType<typeof App.useApp>['message'];
};

/**
 * 只在用户点「试听」时按当前音色合成一句。
 * 合成按次计费，改参数不会自动请求。
 * 上一次还没返回时忽略新的点击。
 * 关闭弹窗时停掉正在播的声音；已经发出的请求回来后不再开播、也不再提示。
 */
export function useSpeechAudition({ voiceId, providerConfigs }: UseSpeechAuditionArgs) {
  const { message } = App.useApp();
  const latestRef = useRef<LatestAudition>({ voiceId, providerConfigs, message });
  const serialRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const inflightRef = useRef(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    latestRef.current = { voiceId, providerConfigs, message };
  }, [message, providerConfigs, voiceId]);

  /** 按给定参数立刻试听。没有音色或上一次还在返回时不发请求。 */
  const playNow = (settings: AuditionSettings) => {
    const latest = latestRef.current;
    if (!latest.voiceId || inflightRef.current) return;
    const serial = serialRef.current + 1;
    serialRef.current = serial;
    inflightRef.current = true;
    setBusy(true);
    void play(latest, settings, serial, serialRef, audioRef).finally(() => {
      if (serial !== serialRef.current) return;
      inflightRef.current = false;
      setBusy(false);
    });
  };

  const stop = () => {
    serialRef.current += 1;
    inflightRef.current = false;
    setBusy(false);
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.src = '';
  };

  return { playNow, stop, busy };
}

/** 合成并播放。后一次请求或关闭弹窗会使 serial 对不上，这时不再开播、也不再提示。 */
async function play(
  latest: LatestAudition,
  settings: AuditionSettings,
  serial: number,
  serialRef: { current: number },
  audioRef: { current: HTMLAudioElement | null },
): Promise<void> {
  if (!latest.voiceId) return;
  try {
    const data = await apiPost<SpeechAudition>(
      `/api/voices/${encodeURIComponent(latest.voiceId)}/audition`,
      {
        providerConfigs: latest.providerConfigs,
        rate: settings.rate,
        volume: settings.volume,
        pitch: settings.pitch,
        style: settings.style,
        bassBoost: settings.bassBoost,
        sampleRate: settings.sampleRate,
      },
      { silent: true },
    );
    if (serial !== serialRef.current) return;
    if (!data.audio) return;
    const audio = audioRef.current ?? new Audio();
    audioRef.current = audio;
    audio.src = `data:audio/wav;base64,${data.audio}`;
    void audio.play().catch(() => undefined);
  } catch (err) {
    if (serial !== serialRef.current) return;
    const text = err instanceof ApiClientError ? err.message : '请求失败，请稍后重试';
    latest.message.error(text);
  }
}

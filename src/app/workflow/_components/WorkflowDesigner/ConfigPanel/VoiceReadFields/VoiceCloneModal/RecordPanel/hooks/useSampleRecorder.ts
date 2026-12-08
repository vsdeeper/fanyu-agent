import { useEffect, useRef, useState } from 'react';
import { App } from 'antd';
import { SAMPLE_MAX_SECONDS, SAMPLE_UNREADABLE_MESSAGE } from '@/app/api/voices/_shared/constants';
import { audioBlobToWav } from '../../../sample';
import { MICROPHONE_UNAVAILABLE_MESSAGE } from '../constants';

/**
 * 用麦克风录一段样本。手动停止或到达时长上限后转成 WAV。
 * 组件卸载时停掉音轨，并丢掉还没录完的内容。
 */
export function useSampleRecorder(onSample: (blob: Blob | null) => void) {
  const { message } = App.useApp();
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const discardRef = useRef(false);
  const onSampleRef = useRef(onSample);

  useEffect(() => {
    onSampleRef.current = onSample;
  }, [onSample]);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    return () => {
      discardRef.current = true;
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const finishRecording = async () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    stopTracks();
    const discarded = discardRef.current;
    const raw = new Blob(chunksRef.current, { type: chunksRef.current[0]?.type || 'audio/webm' });
    chunksRef.current = [];
    if (discarded) return;
    setRecording(false);
    if (raw.size === 0) return;
    try {
      onSampleRef.current(await audioBlobToWav(raw));
    } catch (err) {
      message.error(err instanceof Error ? err.message : SAMPLE_UNREADABLE_MESSAGE);
      onSampleRef.current(null);
    }
  };

  const startRecording = async () => {
    if (recording || recorderRef.current?.state === 'recording') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      message.error(MICROPHONE_UNAVAILABLE_MESSAGE);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      discardRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        void finishRecording();
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      timerRef.current = window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, SAMPLE_MAX_SECONDS * 1000);
    } catch {
      stopTracks();
      message.error(MICROPHONE_UNAVAILABLE_MESSAGE);
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  return { recording, startRecording, stopRecording };
}

import { useEffect, useRef, useState } from 'react';
import { App, Button } from 'antd';
import { SAMPLE_MAX_SECONDS } from '@/app/api/voices/_shared/constants';
import { audioBlobToWav, fileToWav } from '../../sample';
import styles from './SampleCapture.module.css';

type SampleCaptureProps = {
  sampleUrl: string | null;
  onSample: (blob: Blob | null) => void;
  busy?: boolean;
};

/** 对着文稿录音，或上传已经读好的 WAV / MP3 / M4A。提交前可以试听和重录。 */
export default function SampleCapture({ sampleUrl, onSample, busy = false }: SampleCaptureProps) {
  const { message } = App.useApp();
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const finishRecording = async () => {
    setRecording(false);
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    stopTracks();
    const raw = new Blob(chunksRef.current, { type: chunksRef.current[0]?.type || 'audio/webm' });
    chunksRef.current = [];
    if (raw.size === 0) return;
    try {
      onSample(await audioBlobToWav(raw));
    } catch (err) {
      message.error(err instanceof Error ? err.message : '无法读取这段音频');
      onSample(null);
    }
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      message.error('无法使用麦克风，请改为上传音频');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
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
      message.error('无法使用麦克风，请改为上传音频');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const upload = async (file: File) => {
    try {
      onSample(await fileToWav(file));
    } catch (err) {
      message.error(err instanceof Error ? err.message : '无法读取这段音频');
      onSample(null);
    }
  };

  return (
    <div className={styles.capture}>
      <div className={styles.actions}>
        {recording ? (
          <Button onClick={stopRecording}>停止</Button>
        ) : (
          <Button onClick={() => void startRecording()} disabled={busy}>
            {sampleUrl ? '重录' : '开始录音'}
          </Button>
        )}
        <Button onClick={() => fileRef.current?.click()} disabled={busy || recording}>
          上传音频
        </Button>
        <input
          ref={fileRef}
          className={styles.file}
          type="file"
          accept=".wav,.mp3,.m4a,audio/wav,audio/mpeg,audio/mp4"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(file);
          }}
        />
      </div>
      {sampleUrl ? <audio className={styles.audio} controls src={sampleUrl} /> : null}
    </div>
  );
}

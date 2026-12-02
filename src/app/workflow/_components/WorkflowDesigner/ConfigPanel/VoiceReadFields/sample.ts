import {
  SAMPLE_MAX_BYTES,
  SAMPLE_MAX_SECONDS,
  SAMPLE_RATE_MESSAGE,
  SAMPLE_TOO_LARGE_MESSAGE,
  SAMPLE_TOO_LONG_MESSAGE,
  SAMPLE_TYPE_MESSAGE,
  SAMPLE_UNREADABLE_MESSAGE,
} from '@/app/api/voices/_shared/constants';
import { suppressPlosives } from './de-plosive';
import { bytesToBase64, encodePcmWav } from './wav';

const AUDIO_EXTENSION = /\.(wav|mp3|m4a)$/i;
const AUDIO_TYPES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
]);

/** 上传文件是否是 WAV、MP3 或 M4A。 */
export function isAcceptedAudioFile(file: File): boolean {
  return AUDIO_EXTENSION.test(file.name) || AUDIO_TYPES.has(file.type);
}

/** 多声道合成一条，复刻接口收的是单声道样本。 */
function mixMono(buffer: AudioBuffer): Float32Array {
  const out = new Float32Array(buffer.length);
  const channels = buffer.numberOfChannels || 1;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < buffer.length; index += 1) {
      out[index] = (out[index] ?? 0) + (data[index] ?? 0) / channels;
    }
  }
  return out;
}

/**
 * 把录音或上传的音频转成 16-bit WAV。
 * 转码时自动抑制喷麦低频；超时长、超大小和过低采样率在提交前拦住。
 */
export async function audioBlobToWav(blob: Blob): Promise<Blob> {
  if (blob.size > SAMPLE_MAX_BYTES) throw new Error(SAMPLE_TOO_LARGE_MESSAGE);
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    if (decoded.sampleRate < 16_000) throw new Error(SAMPLE_RATE_MESSAGE);
    if (decoded.duration > SAMPLE_MAX_SECONDS) throw new Error(SAMPLE_TOO_LONG_MESSAGE);
    const cleaned = suppressPlosives(mixMono(decoded), decoded.sampleRate);
    const wav = encodePcmWav(cleaned, decoded.sampleRate);
    if (wav.byteLength > SAMPLE_MAX_BYTES) throw new Error(SAMPLE_TOO_LARGE_MESSAGE);
    const buffer = new ArrayBuffer(wav.byteLength);
    new Uint8Array(buffer).set(wav);
    return new Blob([buffer], { type: 'audio/wav' });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === SAMPLE_RATE_MESSAGE ||
        err.message === SAMPLE_TOO_LONG_MESSAGE ||
        err.message === SAMPLE_TOO_LARGE_MESSAGE)
    ) {
      throw err;
    }
    throw new Error(SAMPLE_UNREADABLE_MESSAGE);
  } finally {
    await context.close();
  }
}

/** WAV 二进制转成复刻接口要的 data URI。 */
export async function wavBlobToDataUri(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return `data:audio/wav;base64,${bytesToBase64(bytes)}`;
}

/** 选择文件时先看扩展名和大小，解码失败再提示无法读取。 */
export async function fileToWav(file: File): Promise<Blob> {
  if (!isAcceptedAudioFile(file)) throw new Error(SAMPLE_TYPE_MESSAGE);
  if (file.size > SAMPLE_MAX_BYTES) throw new Error(SAMPLE_TOO_LARGE_MESSAGE);
  return audioBlobToWav(file);
}

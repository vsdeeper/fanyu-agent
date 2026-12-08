import {
  SAMPLE_MAX_BYTES,
  SAMPLE_MAX_SECONDS,
  SAMPLE_RATE_MESSAGE,
  SAMPLE_TOO_LARGE_MESSAGE,
  SAMPLE_TOO_LONG_MESSAGE,
  SAMPLE_TYPE_MESSAGE,
  SAMPLE_UNREADABLE_MESSAGE,
} from '@/app/api/voices/_shared/constants';

export class VoiceSampleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VoiceSampleError';
  }
}

const DATA_URI = /^data:audio\/[\w.+-]+;base64,([A-Za-z0-9+/=\s]+)$/;

function readFour(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

/**
 * 检查复刻样本。浏览器提交前已转成 16-bit WAV，这里再挡住超长、超大和过低采样率。
 * 返回值只用于校验，真正交给供应商的仍是原来的 data URI。
 */
export function inspectSample(dataUri: string): { sampleRate: number; duration: number } {
  const match = DATA_URI.exec(dataUri.trim());
  if (!match?.[1]) throw new VoiceSampleError(SAMPLE_TYPE_MESSAGE);
  let bytes: Uint8Array;
  try {
    bytes = Buffer.from(match[1].replace(/\s/g, ''), 'base64');
  } catch {
    throw new VoiceSampleError(SAMPLE_UNREADABLE_MESSAGE);
  }
  if (bytes.byteLength > SAMPLE_MAX_BYTES) throw new VoiceSampleError(SAMPLE_TOO_LARGE_MESSAGE);
  if (bytes.byteLength < 44) throw new VoiceSampleError(SAMPLE_UNREADABLE_MESSAGE);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readFour(view, 0) !== 'RIFF' || readFour(view, 8) !== 'WAVE') {
    throw new VoiceSampleError(SAMPLE_TYPE_MESSAGE);
  }

  let offset = 12;
  let sampleRate = 0;
  let channels = 0;
  let bits = 0;
  let dataSize = 0;
  while (offset + 8 <= bytes.byteLength) {
    const id = readFour(view, offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (start + size > bytes.byteLength) throw new VoiceSampleError(SAMPLE_UNREADABLE_MESSAGE);
    if (id === 'fmt ') {
      if (size < 16) throw new VoiceSampleError(SAMPLE_UNREADABLE_MESSAGE);
      const format = view.getUint16(start, true);
      channels = view.getUint16(start + 2, true);
      sampleRate = view.getUint32(start + 4, true);
      bits = view.getUint16(start + 14, true);
      if (format !== 1 || bits !== 16 || channels < 1) {
        throw new VoiceSampleError(SAMPLE_TYPE_MESSAGE);
      }
    } else if (id === 'data') {
      dataSize = size;
      break;
    }
    offset = start + size + (size % 2);
  }

  if (!sampleRate || !channels || !dataSize) throw new VoiceSampleError(SAMPLE_UNREADABLE_MESSAGE);
  if (sampleRate < 16_000) throw new VoiceSampleError(SAMPLE_RATE_MESSAGE);
  const duration = dataSize / (sampleRate * channels * 2);
  if (duration <= 0) throw new VoiceSampleError(SAMPLE_UNREADABLE_MESSAGE);
  if (duration > SAMPLE_MAX_SECONDS) throw new VoiceSampleError(SAMPLE_TOO_LONG_MESSAGE);
  return { sampleRate, duration };
}

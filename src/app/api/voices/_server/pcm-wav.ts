import 'server-only';

export type PcmWav = {
  samples: Float32Array;
  sampleRate: number;
  channels: number;
};

/**
 * 解码 16-bit PCM WAV。
 * 百炼有时把 data 长度写成比文件更大的占位值，按声明长度拒绝会解不开。
 */
export function decodePcm16Wav(bytes: Uint8Array): PcmWav | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (readString(view, 0, 4) !== 'RIFF' || readString(view, 8, 4) !== 'WAVE') return null;
  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bits = 0;
  let dataOffset = -1;
  let dataSize = 0;
  while (offset + 8 <= bytes.byteLength) {
    const id = readString(view, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (id === 'data') {
      if (start >= bytes.byteLength) return null;
      dataOffset = start;
      dataSize = Math.min(size, bytes.byteLength - start);
      break;
    }
    if (start + size > bytes.byteLength) return null;
    if (id === 'fmt ' && size >= 16) {
      audioFormat = view.getUint16(start, true);
      channels = view.getUint16(start + 2, true);
      sampleRate = view.getUint32(start + 4, true);
      bits = view.getUint16(start + 14, true);
    }
    offset = start + size + (size % 2);
  }
  if (audioFormat !== 1 || bits !== 16 || channels < 1 || sampleRate <= 0 || dataOffset < 0) {
    return null;
  }
  const count = Math.floor(Math.min(dataSize, bytes.byteLength - dataOffset) / 2);
  if (count < channels) return null;
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const value = view.getInt16(dataOffset + index * 2, true);
    samples[index] = value < 0 ? value / 0x8000 : value / 0x7fff;
  }
  return { samples, sampleRate, channels };
}

/** 编码 16-bit PCM WAV。 */
export function encodePcm16Wav(
  samples: Float32Array,
  sampleRate: number,
  channels: number,
): Uint8Array {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

function readString(view: DataView, offset: number, length: number): string {
  let value = '';
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(view.getUint8(offset + index));
  }
  return value;
}

function writeString(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}

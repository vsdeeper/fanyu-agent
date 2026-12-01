import 'server-only';

/**
 * 听感目标是低音炮：只把人声基频这一段变响，不要叠高八度谐波。
 * 谐波会把能量搬高，听起来发厚、发噪，不是炮声。
 *
 * 听不出变化时，先确认 WAV 有没有被解码。百炼把 data 长度写成比文件更大的占位值，
 * 按声明长度拒绝会整段原样返回，这时加大增益也没有用。
 * 分频低于人声基频（例如 120 Hz）时，音响放得出低音也仍然很轻。
 * 150 Hz、+6 dB 的低架在解码正常后仍然偏轻，不够这版听感。
 */
const BASS_SPLIT_HZ = 180;
/** 弱信号大约放大这么多倍，过大时用 tanh 轻轻限住，避免推成方波。 */
const BASS_GAIN = 8;

type PcmWav = {
  samples: Float32Array;
  sampleRate: number;
  channels: number;
};

type Biquad = {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
};

type FilterMemory = {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
};

/**
 * 对 16-bit PCM WAV 抬低音炮那一段。增强低音不是合成参数。
 * 不是这种文件时原样返回，朗读结果仍然能落盘。
 */
export function boostWavBass(bytes: Uint8Array): Uint8Array {
  const decoded = decodePcm16Wav(bytes);
  if (!decoded) return bytes;
  const boosted = applySubBass(decoded.samples, decoded.channels, decoded.sampleRate);
  return encodePcm16Wav(boosted, decoded.sampleRate, decoded.channels);
}

/** RBJ 低通，直流增益为 1。两级串联，避免中高频被一起饱和。 */
function lowPass(sampleRate: number, frequency: number): Biquad {
  const omega = (2 * Math.PI * frequency) / sampleRate;
  const cosine = Math.cos(omega);
  const sine = Math.sin(omega);
  const alpha = sine / (2 / Math.SQRT2);
  const a0 = 1 + alpha;
  return {
    b0: (1 - cosine) / 2 / a0,
    b1: (1 - cosine) / a0,
    b2: (1 - cosine) / 2 / a0,
    a1: (-2 * cosine) / a0,
    a2: (1 - alpha) / a0,
  };
}

function stepBiquad(filter: Biquad, state: FilterMemory, input: number): number {
  const output =
    filter.b0 * input +
    filter.b1 * state.x1 +
    filter.b2 * state.x2 -
    filter.a1 * state.y1 -
    filter.a2 * state.y2;
  state.x2 = state.x1;
  state.x1 = input;
  state.y2 = state.y1;
  state.y1 = output;
  return output;
}

function applySubBass(samples: Float32Array, channels: number, sampleRate: number): Float32Array {
  const filter = lowPass(sampleRate, BASS_SPLIT_HZ);
  const output = new Float32Array(samples.length);
  const lows: FilterMemory[] = Array.from({ length: channels }, () => ({
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
  }));
  const steeper: FilterMemory[] = Array.from({ length: channels }, () => ({
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
  }));
  for (let index = 0; index < samples.length; index += 1) {
    const channel = index % channels;
    const lowState = lows[channel];
    const steepState = steeper[channel];
    if (!lowState || !steepState) continue;
    const input = samples[index] ?? 0;
    const low = stepBiquad(filter, steepState, stepBiquad(filter, lowState, input));
    const boosted = Math.tanh(low * BASS_GAIN);
    output[index] = Math.max(-1, Math.min(1, input + boosted - low));
  }
  return output;
}

function decodePcm16Wav(bytes: Uint8Array): PcmWav | null {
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
      // 百炼把 data 长度写成比文件更大的占位值。按声明长度拒绝的话，整段原样返回，低音增强等于没做。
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

function encodePcm16Wav(samples: Float32Array, sampleRate: number, channels: number): Uint8Array {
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

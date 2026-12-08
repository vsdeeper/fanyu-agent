/** 喷麦 / 呼气 rumble 大致落在这以下，人声基频多数更高。 */
export const DE_PLOSIVE_CUTOFF_HZ = 100;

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
 * 抑制克隆样本里的喷麦低频冲击。
 * 两级高通串联，削掉约 100 Hz 以下 rumble，顺便去掉直流。
 */
export function suppressPlosives(
  samples: Float32Array,
  sampleRate: number,
  cutoffHz: number = DE_PLOSIVE_CUTOFF_HZ,
): Float32Array {
  const filter = highPass(sampleRate, cutoffHz);
  const stage1: FilterMemory = { x1: 0, x2: 0, y1: 0, y2: 0 };
  const stage2: FilterMemory = { x1: 0, x2: 0, y1: 0, y2: 0 };
  const output = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    const input = samples[index] ?? 0;
    const mid = stepBiquad(filter, stage1, input);
    output[index] = stepBiquad(filter, stage2, mid);
  }
  return output;
}

/** RBJ 高通，通带增益为 1。 */
function highPass(sampleRate: number, frequency: number): Biquad {
  const omega = (2 * Math.PI * frequency) / sampleRate;
  const cosine = Math.cos(omega);
  const sine = Math.sin(omega);
  const alpha = sine / (2 / Math.SQRT2);
  const a0 = 1 + alpha;
  return {
    b0: (1 + cosine) / 2 / a0,
    b1: -(1 + cosine) / a0,
    b2: (1 + cosine) / 2 / a0,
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

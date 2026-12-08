import { describe, expect, it } from 'vitest';
import { encodePcmWav } from '@/app/workflow/_components/WorkflowDesigner/ConfigPanel/VoiceReadFields/wav';
import {
  SAMPLE_RATE_MESSAGE,
  SAMPLE_TOO_LONG_MESSAGE,
  SAMPLE_TYPE_MESSAGE,
} from '@/app/api/voices/_shared/constants';
import { inspectSample, VoiceSampleError } from './sample';

function dataUri(samples: Float32Array, sampleRate: number): string {
  const wav = encodePcmWav(samples, sampleRate);
  return `data:audio/wav;base64,${Buffer.from(wav).toString('base64')}`;
}

describe('inspectSample', () => {
  it('接受 16 kHz 以上的短 WAV', () => {
    const result = inspectSample(dataUri(new Float32Array(16000), 16000));
    expect(result.sampleRate).toBe(16000);
    expect(result.duration).toBe(1);
  });

  it('拒绝过低采样率、超时长和非 WAV', () => {
    expect(() => inspectSample(dataUri(new Float32Array(8000), 8000))).toThrow(SAMPLE_RATE_MESSAGE);
    expect(() => inspectSample(dataUri(new Float32Array(16000 * 61), 16000))).toThrow(
      SAMPLE_TOO_LONG_MESSAGE,
    );
    const notWav = Buffer.alloc(64, 1).toString('base64');
    expect(() => inspectSample(`data:audio/mpeg;base64,${notWav}`)).toThrow(SAMPLE_TYPE_MESSAGE);
    try {
      inspectSample('not-audio');
    } catch (err) {
      expect(err).toBeInstanceOf(VoiceSampleError);
    }
  });
});

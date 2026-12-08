import { describe, expect, it } from 'vitest';
import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import type { VoiceReadNodeData } from '@/app/api/workflow/_shared/types';
import { fromVoiceReadForm, toVoiceReadForm } from './utils';

const current: VoiceReadNodeData = {
  kind: 'voiceRead',
  title: '声音朗读',
  provider: 'bailian',
  modelId: BAILIAN_SPEECH_MODEL_ID,
  voiceId: '',
  userPrompt: '',
  rate: 1,
  volume: 50,
  pitch: 0,
  style: 'default',
  bassBoost: true,
  format: 'wav',
  sampleRate: 44100,
};

describe('fromVoiceReadForm 语速', () => {
  it('写回收到两位小数，浮点尾巴被去掉', () => {
    const values = toVoiceReadForm(current);
    expect(fromVoiceReadForm({ ...values, rate: 1.25 }, current).rate).toBe(1.25);
    expect(fromVoiceReadForm({ ...values, rate: 1.256 }, current).rate).toBe(1.26);
    expect(fromVoiceReadForm({ ...values, rate: 1.2000000000000002 }, current).rate).toBe(1.2);
  });
});

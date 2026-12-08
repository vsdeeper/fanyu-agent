import { describe, expect, it } from 'vitest';
import { semitonesToSpeechPitch, speechStyleInstruction } from './speech-settings';

describe('semitonesToSpeechPitch', () => {
  it('把半音换成接口 pitch', () => {
    expect(semitonesToSpeechPitch(0)).toBe(1);
    expect(semitonesToSpeechPitch(-12)).toBe(0.5);
    expect(semitonesToSpeechPitch(12)).toBe(2);
  });
});

describe('speechStyleInstruction', () => {
  it('默认风格不传指令，其余风格带中文说明', () => {
    expect(speechStyleInstruction('default')).toBeUndefined();
    expect(speechStyleInstruction('gentle')).toBe('用温柔的语气朗读');
    expect(speechStyleInstruction('announce')).toBe('用播报的语气朗读');
    expect(speechStyleInstruction('confide')).toContain('倾诉');
    expect(speechStyleInstruction('melancholy')).toContain('感伤');
  });
});

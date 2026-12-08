import { describe, expect, it } from 'vitest';
import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import { branchHandleStyle, endOutputNames, voiceReadModelName } from './utils';

describe('endOutputNames', () => {
  it('多个输出名用英文逗号连接', () => {
    expect(endOutputNames([{ name: 'result' }, { name: 'summary' }])).toBe('result,summary');
  });

  it('没有输出时为空', () => {
    expect(endOutputNames([])).toBe('');
  });
});

describe('voiceReadModelName', () => {
  it('展示清单里的模型名称', () => {
    expect(voiceReadModelName('bailian', BAILIAN_SPEECH_MODEL_ID)).toBe('Qwen-Audio 3.0 TTS Plus');
  });

  it('清单外回落到模型 ID', () => {
    expect(voiceReadModelName('bailian', 'custom-model')).toBe('custom-model');
  });

  it('空白时显示未填写模型', () => {
    expect(voiceReadModelName('bailian', '  ')).toBe('未填写模型');
  });
});

describe('branchHandleStyle', () => {
  it('横向用 top 对齐行', () => {
    expect(branchHandleStyle('horizontal', 1, 3)).toEqual({ top: 86 });
  });

  it('竖向按分支均分底边', () => {
    expect(branchHandleStyle('vertical', 0, 3)).toEqual({ left: '25%' });
    expect(branchHandleStyle('vertical', 2, 3)).toEqual({ left: '75%' });
  });
});

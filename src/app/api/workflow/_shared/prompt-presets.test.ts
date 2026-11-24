import { describe, expect, it } from 'vitest';
import { expandPromptPresets, presetToken } from './prompt-presets';

describe('expandPromptPresets', () => {
  it('把预设占位换成正文，节点字段原样留下', () => {
    const text = `请按要求写。 ${presetToken('de-ai')} 材料是 {{research.text}}`;
    expect(presetToken('de-ai')).toBe('{{反AI味}}');
    const expanded = expandPromptPresets(text);
    expect(expanded.startsWith('请按要求写。 【反模板 / 去 AI 味】')).toBe(true);
    expect(expanded.endsWith('{{research.text}}')).toBe(true);
    expect(expanded.includes(presetToken('de-ai'))).toBe(false);
  });

  it('输出可选项只要求正文，并保留提取开关', () => {
    const text = expandPromptPresets(presetToken('workflow-options'));
    expect(text).toContain('options 给出');
    expect(text.includes('```')).toBe(false);
  });

  it('不认识的占位保持原样，旧 id 仍能展开', () => {
    expect(expandPromptPresets('{{missing}}')).toBe('{{missing}}');
    expect(expandPromptPresets('{{de-ai}}').startsWith('【反模板 / 去 AI 味】')).toBe(true);
    expect(expandPromptPresets('{{润色}}')).toBe('{{润色}}');
  });
});

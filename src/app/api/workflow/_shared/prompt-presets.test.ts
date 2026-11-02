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

  it('不认识的占位保持原样，旧 id 仍能展开', () => {
    expect(expandPromptPresets('{{missing}}')).toBe('{{missing}}');
    expect(expandPromptPresets('{{de-ai}}').startsWith('【反模板 / 去 AI 味】')).toBe(true);
  });

  it('润色和反AI味展开成两段不同的指令', () => {
    expect(presetToken('polish')).toBe('{{润色}}');
    const polish = expandPromptPresets('{{润色}}');
    const writing = expandPromptPresets('{{反AI味}}');
    expect(polish.startsWith('【润色】')).toBe(true);
    expect(writing.startsWith('【反模板 / 去 AI 味】')).toBe(true);
    expect(polish).not.toContain('背景→意义→展望');
  });
});

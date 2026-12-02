import { describe, expect, it } from 'vitest';
import { compileSpeechMarkup, insertSpeechMarkup, speechPauseToken } from './speech-markup';

describe('insertSpeechMarkup', () => {
  it('在光标处行内插入，不加换行', () => {
    expect(insertSpeechMarkup('每一种声音', speechPauseToken(1000), 3, 3)).toEqual({
      text: `每一种${speechPauseToken(1000)}声音`,
      caret: 3 + speechPauseToken(1000).length,
    });
  });

  it('替换选区', () => {
    expect(insertSpeechMarkup('abXXXcd', speechPauseToken(500), 2, 5)).toEqual({
      text: `ab${speechPauseToken(500)}cd`,
      caret: 2 + speechPauseToken(500).length,
    });
  });
});

describe('compileSpeechMarkup', () => {
  it('没有标记时原样返回，不开 SSML', () => {
    expect(compileSpeechMarkup('你好世界')).toEqual({
      text: '你好世界',
      enableSsml: false,
    });
  });

  it('仅停顿时包 speak 并开 SSML', () => {
    expect(compileSpeechMarkup(`前${speechPauseToken(1000)}后`)).toEqual({
      text: '<speak>前<break time="1000ms"/>后</speak>',
      enableSsml: true,
    });
  });

  it('非法 pause 原样保留，不当停顿', () => {
    expect(compileSpeechMarkup('a[[pause:abc]]b')).toEqual({
      text: 'a[[pause:abc]]b',
      enableSsml: false,
    });
    expect(compileSpeechMarkup('a[[pause:10]]b')).toEqual({
      text: 'a[[pause:10]]b',
      enableSsml: false,
    });
  });

  it('未知标记原样保留', () => {
    expect(compileSpeechMarkup('你好[[giggles]]世界')).toEqual({
      text: '你好[[giggles]]世界',
      enableSsml: false,
    });
  });

  it('未知标记与合法停顿并存时仍开 SSML，未知片段原样进正文', () => {
    expect(compileSpeechMarkup(`前[[giggles]]${speechPauseToken(300)}后`)).toEqual({
      text: '<speak>前[[giggles]]<break time="300ms"/>后</speak>',
      enableSsml: true,
    });
  });

  it('SSML 路径转义普通文本里的 XML 特殊字符', () => {
    expect(compileSpeechMarkup(`A&B<C>${speechPauseToken(500)}D"E'`)).toEqual({
      text: '<speak>A&amp;B&lt;C&gt;<break time="500ms"/>D&quot;E&apos;</speak>',
      enableSsml: true,
    });
  });

  it('与变量占位符语法不冲突，双括号外的 {{}} 保留', () => {
    expect(compileSpeechMarkup(`{{开始.主题}}${speechPauseToken(500)}`)).toEqual({
      text: '<speak>{{开始.主题}}<break time="500ms"/></speak>',
      enableSsml: true,
    });
  });
});

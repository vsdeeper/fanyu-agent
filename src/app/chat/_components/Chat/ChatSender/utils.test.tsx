/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  filterSkillSummaries,
  findSkillTokenAtCaret,
  mergeAttachmentFileList,
  removeAttachmentItem,
  resolveSkillSuggestionTrigger,
  type AttachmentItem,
  type EditableCaret,
} from './utils';

const SUMMARIES = [
  { id: 'brandkit', name: '品牌规范板', description: '品牌板' },
  { id: 'web-design', name: 'Web 端设计', description: '落地页' },
];

function editableWithText(text: string): { editable: HTMLElement; caret: EditableCaret } {
  const editable = document.createElement('div');
  editable.contentEditable = 'true';
  const node = document.createTextNode(text);
  editable.appendChild(node);
  document.body.appendChild(editable);
  return { editable, caret: { node, offset: text.length } };
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('filterSkillSummaries', () => {
  it('空关键词返回全部', () => {
    expect(filterSkillSummaries(SUMMARIES, '  ')).toEqual(SUMMARIES);
  });

  it('按 name 子串过滤', () => {
    expect(filterSkillSummaries(SUMMARIES, 'web')).toEqual([SUMMARIES[1]]);
  });
});

describe('findSkillTokenAtCaret', () => {
  it('行首 /关键词 命中', () => {
    const { editable, caret } = editableWithText('/bran');
    expect(findSkillTokenAtCaret(editable, caret)).toEqual({
      node: caret.node,
      slashPos: 0,
      tokenEnd: 5,
      keyword: 'bran',
    });
  });

  it('前面紧贴文字时不命中', () => {
    const { editable, caret } = editableWithText('看/bran');
    expect(findSkillTokenAtCaret(editable, caret)).toBeNull();
  });

  it('关键词含空白时不命中', () => {
    const { editable } = editableWithText('/bra n');
    const node = editable.firstChild as Text;
    expect(findSkillTokenAtCaret(editable, { node, offset: 5 })).toBeNull();
  });
});

describe('resolveSkillSuggestionTrigger', () => {
  it('输入空格时关闭', () => {
    const { editable } = editableWithText('/bran');
    expect(resolveSkillSuggestionTrigger(editable, SUMMARIES, ' ')).toBe(false);
  });

  it('过滤结果为空时关闭', () => {
    const { editable } = editableWithText('/zzz');
    expect(resolveSkillSuggestionTrigger(editable, SUMMARIES, 'z')).toBe(false);
  });

  it('合法令牌返回 keyword', () => {
    const { editable, caret } = editableWithText('/Web');
    const range = document.createRange();
    range.setStart(caret.node, caret.offset);
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    const result = resolveSkillSuggestionTrigger(editable, SUMMARIES, 'b');
    expect(result).toMatchObject({ keyword: 'Web' });
  });
});

describe('附件列表', () => {
  it('mergeAttachmentFileList 按 uid 补回 originFileObj 与 blob', () => {
    const file = Object.assign(new File(['x'], 'a.png', { type: 'image/png' }), {
      uid: '1',
      lastModifiedDate: new Date(),
    }) as AttachmentItem['originFileObj'];
    const prev: AttachmentItem[] = [
      {
        uid: '1',
        name: 'a.png',
        originFileObj: file,
        url: 'blob:prev',
        thumbUrl: 'blob:prev',
      },
    ];
    const next = mergeAttachmentFileList([{ uid: '1', name: 'a.png' }], prev);
    expect(next[0]).toMatchObject({
      uid: '1',
      originFileObj: file,
      url: 'blob:prev',
      thumbUrl: 'blob:prev',
    });
  });

  it('removeAttachmentItem 移除后释放 blob，列表空时收起', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const result = removeAttachmentItem(
      {
        open: true,
        items: [{ uid: '1', name: 'a.png', url: 'blob:gone', thumbUrl: 'blob:gone' }],
      },
      '1',
    );
    expect(result).toEqual({ items: [], open: false });
    expect(revoke).toHaveBeenCalledWith('blob:gone');
  });
});

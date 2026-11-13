import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('client-only', () => ({}));

import {
  appendLocalUploadItems,
  filesFromBeforeUpload,
  interceptLocalFiles,
  removeLocalUploadItem,
  revokeLocalUploadItemUrls,
  revokeReplacedLocalUploadItemUrls,
  type LocalUploadItem,
} from './upload-items';

const createObjectURL = vi.fn();
const revokeObjectURL = vi.fn();

function file(name: string): File {
  return new File(['x'], name, { type: 'image/png' });
}

function item(uid: string, previewUrl: string, withFile = true): LocalUploadItem {
  return { uid, previewUrl, ...(withFile ? { file: file(`${uid}.png`) } : {}) };
}

afterEach(() => {
  createObjectURL.mockReset();
  revokeObjectURL.mockReset();
  vi.unstubAllGlobals();
});

describe('本地上传项', () => {
  it('按剩余名额追加，并只在首个 beforeUpload 取出整批', () => {
    let n = 0;
    createObjectURL.mockImplementation(() => `blob:${++n}`);
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    const current = [item('a', 'blob:a')];
    const files = [file('b.png'), file('c.png'), file('d.png')];
    const next = appendLocalUploadItems(current, files, 3, (picked, previewUrl) => ({
      uid: picked.name,
      file: picked,
      previewUrl,
    }));
    expect(next.map((row) => row.uid)).toEqual(['a', 'b.png', 'c.png']);
    expect(
      appendLocalUploadItems(next, files, 3, (picked, previewUrl) => ({
        uid: picked.name,
        previewUrl,
      })),
    ).toBe(next);

    expect(filesFromBeforeUpload(files[0], files)).toEqual(files);
    expect(filesFromBeforeUpload(files[1], files)).toEqual([]);

    const onAppend = vi.fn();
    expect(interceptLocalFiles(files[1], files, onAppend)).toBe(false);
    expect(onAppend).not.toHaveBeenCalled();
    expect(interceptLocalFiles(files[0], files, onAppend)).toBe(false);
    expect(onAppend).toHaveBeenCalledWith(files);
  });

  it('移除和替换时释放不再使用的预览 URL', () => {
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const kept = item('keep', 'blob:keep');
    const gone = item('gone', 'blob:gone');
    const remote = item('remote', 'https://local/a', false);
    expect(removeLocalUploadItem([kept, gone], 'gone')).toEqual([kept]);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:gone');

    revokeLocalUploadItemUrls([kept]);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:keep');

    revokeObjectURL.mockClear();
    revokeReplacedLocalUploadItemUrls(
      [item('a', 'blob:old'), remote],
      [item('a', '/api/images/1'), { ...remote, previewUrl: 'https://local/b' }],
    );
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:old');
  });
});

import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const holder = vi.hoisted(() => ({ dir: '' }));

vi.mock('@/lib/db/client', () => ({
  getDataDir: () => holder.dir,
}));

import {
  readVoicePreview,
  readWorkflowAudio,
  removeVoicePreview,
  removeWorkflowAudio,
  saveVoicePreview,
  saveWorkflowAudio,
} from './files';

beforeEach(() => {
  holder.dir = mkdtempSync(join(tmpdir(), 'fanyu-audio-'));
});

describe('语音文件', () => {
  it('新合成写成 wav', () => {
    saveVoicePreview('preview-1', new Uint8Array([1, 2, 3]));
    saveWorkflowAudio('read-1', new Uint8Array([7]));

    expect(readVoicePreview('preview-1')).toEqual({
      bytes: new Uint8Array([1, 2, 3]),
      contentType: 'audio/wav',
    });
    expect(existsSync(join(holder.dir, 'voices', 'preview-1.wav'))).toBe(true);
    expect(readWorkflowAudio('read-1')?.contentType).toBe('audio/wav');
  });

  it('朗读可以按 mp3 落盘，并清掉同 id 的 wav', () => {
    saveWorkflowAudio('read-mp3', new Uint8Array([7]), 'wav');
    saveWorkflowAudio('read-mp3', new Uint8Array([8, 9]), 'mp3');

    expect(existsSync(join(holder.dir, 'workflow', 'audio', 'read-mp3.wav'))).toBe(false);
    expect(readWorkflowAudio('read-mp3')).toEqual({
      bytes: new Uint8Array([8, 9]),
      contentType: 'audio/mpeg',
    });
  });

  it('已经落盘的 mp3 仍能读', () => {
    const folder = join(holder.dir, 'workflow', 'audio');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'old.mp3'), Buffer.from([4, 5]));

    expect(readWorkflowAudio('old')).toEqual({
      bytes: new Uint8Array([4, 5]),
      contentType: 'audio/mpeg',
    });
  });

  it('删除时 wav 和旧 mp3 一起清掉', () => {
    saveVoicePreview('both', new Uint8Array([1]));
    const folder = join(holder.dir, 'voices');
    writeFileSync(join(folder, 'both.mp3'), Buffer.from([2]));

    removeVoicePreview('both');

    expect(existsSync(join(folder, 'both.wav'))).toBe(false);
    expect(existsSync(join(folder, 'both.mp3'))).toBe(false);
    expect(readVoicePreview('both')).toBeNull();
  });

  it('删除朗读产物时 wav 和 mp3 一起清掉', () => {
    saveWorkflowAudio('gone', new Uint8Array([1]), 'wav');
    const folder = join(holder.dir, 'workflow', 'audio');
    writeFileSync(join(folder, 'gone.mp3'), Buffer.from([2]));

    removeWorkflowAudio('gone');

    expect(existsSync(join(folder, 'gone.wav'))).toBe(false);
    expect(existsSync(join(folder, 'gone.mp3'))).toBe(false);
    expect(readWorkflowAudio('gone')).toBeNull();
  });
});

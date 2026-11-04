import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  chatDirNeedsRestart,
  localConfigPath,
  readChatStoreDir,
  readLocalConfig,
  writeLocalConfig,
} from './local-config';

describe('local-config', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  function tempRoot(): string {
    const dir = mkdtempSync(path.join(tmpdir(), 'fanyu-local-config-'));
    dirs.push(dir);
    return dir;
  }

  it('没有配置文件时返回空目录', () => {
    process.env.CHAT_STORE_DIR = './from-env';
    process.env.CHAT_SYNC_REMOTE_DIR = 'D:\\from-env';
    expect(readLocalConfig(tempRoot())).toEqual({
      chatStoreDir: '',
      chatSyncRemoteDir: '',
    });
    delete process.env.CHAT_STORE_DIR;
    delete process.env.CHAT_SYNC_REMOTE_DIR;
  });

  it('只读取配置文件', () => {
    const root = tempRoot();
    process.env.CHAT_STORE_DIR = './from-env';
    process.env.CHAT_SYNC_REMOTE_DIR = 'D:\\from-env';
    writeLocalConfig({ chatStoreDir: './from-file', chatSyncRemoteDir: 'D:\\file\\chats' }, root);

    expect(readLocalConfig(root)).toEqual({
      chatStoreDir: './from-file',
      chatSyncRemoteDir: 'D:\\file\\chats',
    });
    delete process.env.CHAT_STORE_DIR;
    delete process.env.CHAT_SYNC_REMOTE_DIR;
  });

  it('损坏的配置文件按没有文件处理', () => {
    const root = tempRoot();
    const filePath = localConfigPath(root);
    writeLocalConfig({ chatStoreDir: './x', chatSyncRemoteDir: 'D:\\c' }, root);
    writeFileSync(filePath, '{', 'utf8');

    expect(readLocalConfig(root)).toEqual({
      chatStoreDir: '',
      chatSyncRemoteDir: '',
    });
  });

  it('未填写会话目录时抛出应用配置提示', () => {
    expect(() => readChatStoreDir(tempRoot())).toThrow('请先在应用配置中填写会话目录');
  });

  it('进程还没用过会话目录时不要求重启', () => {
    expect(chatDirNeedsRestart(undefined, './data/other')).toBe(false);
    expect(chatDirNeedsRestart('./data/chats', './data/chats')).toBe(false);
    expect(chatDirNeedsRestart('./data/chats', './data/other')).toBe(true);
  });
});

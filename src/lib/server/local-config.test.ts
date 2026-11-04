import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  mergePulledLocalConfig,
  toPortableLocalConfig,
  toProjectRelative,
} from '../../../scripts/local-config.mjs';
import {
  dataDirNeedsRestart,
  localConfigPath,
  readDataDir,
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
    process.env.DATA_DIR = './from-env';
    process.env.REMOTE_DATA_DIR = 'D:\\from-env';
    expect(readLocalConfig(tempRoot())).toEqual({
      dataDir: '',
      remoteDataDir: '',
    });
    delete process.env.DATA_DIR;
    delete process.env.REMOTE_DATA_DIR;
  });

  it('只读取配置文件', () => {
    const root = tempRoot();
    process.env.DATA_DIR = './from-env';
    process.env.REMOTE_DATA_DIR = 'D:\\from-env';
    writeLocalConfig({ dataDir: './from-file', remoteDataDir: 'D:\\file\\data' }, root);

    expect(readLocalConfig(root)).toEqual({
      dataDir: './from-file',
      remoteDataDir: 'D:\\file\\data',
    });
    delete process.env.DATA_DIR;
    delete process.env.REMOTE_DATA_DIR;
  });

  it('损坏的配置文件按没有文件处理', () => {
    const root = tempRoot();
    const filePath = localConfigPath(root);
    writeLocalConfig({ dataDir: './x', remoteDataDir: 'D:\\c' }, root);
    writeFileSync(filePath, '{', 'utf8');

    expect(readLocalConfig(root)).toEqual({
      dataDir: '',
      remoteDataDir: '',
    });
  });

  it('未填写数据目录时抛出应用配置提示', () => {
    expect(() => readDataDir(tempRoot())).toThrow('请先在应用配置中填写数据目录');
  });

  it('进程还没用过数据目录时不要求重启', () => {
    expect(dataDirNeedsRestart(undefined, './data')).toBe(false);
    expect(dataDirNeedsRestart('./data', './data')).toBe(false);
    expect(dataDirNeedsRestart('./data', './data/other')).toBe(true);
  });

  it('项目内的数据目录收成相对路径，项目外的不带去另一台电脑', () => {
    expect(toProjectRelative('./data')).toBe('./data');
    expect(toProjectRelative(path.join(process.cwd(), 'data'))).toBe('./data');
    expect(toProjectRelative(path.join(tmpdir(), 'elsewhere'))).toBe('');
  });

  it('推到云盘的配置带上与本机相同的云盘路径', () => {
    expect(
      toPortableLocalConfig({
        dataDir: './data',
        remoteDataDir: 'D:\\华为云盘\\fanyu-agent\\data',
      }),
    ).toEqual({
      dataDir: './data',
      remoteDataDir: 'D:\\华为云盘\\fanyu-agent\\data',
    });
  });

  it('拉取时采用云盘上的云盘路径，与推上去的配置一致', () => {
    expect(
      mergePulledLocalConfig(
        { dataDir: './data', remoteDataDir: 'E:\\华为云盘\\fanyu-agent\\data' },
        { dataDir: './data', remoteDataDir: 'D:\\华为云盘\\fanyu-agent\\data' },
      ),
    ).toEqual({
      dataDir: './data',
      remoteDataDir: 'D:\\华为云盘\\fanyu-agent\\data',
    });
    expect(
      mergePulledLocalConfig(
        { dataDir: './data', remoteDataDir: 'D:\\云盘\\data' },
        { dataDir: './data' },
      ),
    ).toEqual({
      dataDir: './data',
      remoteDataDir: 'D:\\云盘\\data',
    });
  });
});

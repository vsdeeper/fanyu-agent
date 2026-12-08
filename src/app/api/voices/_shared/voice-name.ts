import { VOICE_NAME_PREFIX } from './constants';

const NUMBERED_NAME = new RegExp(`^${VOICE_NAME_PREFIX}(\\d+)$`);

/**
 * 下一个默认音色名。已有「音色1」「音色3」时返回「音色4」。
 * 只认这个前缀加数字，自定义名称不占序号。
 */
export function nextVoiceName(names: readonly string[]): string {
  let max = 0;
  for (const name of names) {
    const match = NUMBERED_NAME.exec(name.trim());
    if (!match) continue;
    max = Math.max(max, Number(match[1]));
  }
  return `${VOICE_NAME_PREFIX}${max + 1}`;
}

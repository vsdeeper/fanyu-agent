import type { UserLocation } from './types';

/** 只有城市或地区才算这次运行可用的定位。仅有国家或时区时不传给模型。 */
export function hasApproximatePlace(location: UserLocation | undefined): boolean {
  return Boolean(location?.city?.trim() || location?.region?.trim());
}

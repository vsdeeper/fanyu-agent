import { useLayoutEffect, useState } from 'react';
import { SHORT_VIEWPORT_QUERY } from '../constants';

/** 当前视口是否为矮屏。矮屏时刻度列改成贴顶向下铺开 */
export function useShortViewport(): boolean {
  const [short, setShort] = useState(false);

  useLayoutEffect(() => {
    const media = window.matchMedia(SHORT_VIEWPORT_QUERY);
    const apply = () => setShort(media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  return short;
}

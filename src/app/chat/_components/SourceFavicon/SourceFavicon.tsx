import { useState } from 'react';
import { GlobalOutlined } from '@ant-design/icons';
import { DEFAULT_SIZE } from './constants';
import styles from './SourceFavicon.module.css';
import { getHostname } from './utils';

export type SourceFaviconProps = {
  url: string;
  /** 搜索结果给出的图标；加载失败或未提供时改按域名取 */
  iconUrl?: string;
  /** 像素边长，默认 16 */
  size?: number;
  /** 圆形裁切，用于来源条堆叠与侧栏卡片 */
  circle?: boolean;
};

/** 优先用搜索结果图标，否则按域名向 ico.n3v.cn 取 favicon */
export default function SourceFavicon({
  url,
  iconUrl,
  size = DEFAULT_SIZE,
  circle,
}: SourceFaviconProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const host = getHostname(url)?.replace(/^www\./, '') ?? null;
  const hostSrc = host ? `https://ico.n3v.cn/get.php?url=${encodeURIComponent(host)}` : null;
  let src: string | null = null;
  if (iconUrl && failedSrc !== iconUrl) src = iconUrl;
  else if (hostSrc && failedSrc !== hostSrc) src = hostSrc;

  const fallback = (
    <GlobalOutlined className={styles.fallback} style={{ fontSize: Math.max(10, size - 4) }} />
  );

  const inner = !src ? (
    fallback
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- 搜索结果图标或第三方 favicon，无需 next/image
    <img
      className={circle ? styles.circleImg : styles.favicon}
      src={src}
      alt=""
      width={size}
      height={size}
      onError={() => setFailedSrc(src)}
    />
  );

  if (!circle) return inner;

  return (
    <span className={styles.circle} style={{ width: size, height: size }}>
      {inner}
    </span>
  );
}

import { Typography } from 'antd';
import type { WorkflowSource } from '@/app/api/workflow/_shared/types';
import styles from './SourceList.module.css';
import { formatSourceDate, isHttpSourceUrl } from './utils';

type SourceListProps = {
  sources: WorkflowSource[];
};

/**
 * 参考来源：每条为可点标题链接 + 发布日期 + 摘要，右侧圆形序号。
 * 检索数据不含类型分类，故不渲染事实/观点等标签；无来源时不占位。
 */
export default function SourceList({ sources }: SourceListProps) {
  if (sources.length === 0) return null;
  return (
    <div className={styles.wrapper}>
      <p className={styles.title}>参考来源</p>
      <ul className={styles.list}>
        {sources.map((source, index) => (
          <li key={`${source.url}-${index}`} className={styles.item}>
            <span className={styles.index} aria-hidden>
              {index + 1}
            </span>
            <div className={styles.body}>
              {isHttpSourceUrl(source.url) ? (
                <Typography.Link href={source.url} target="_blank" rel="noreferrer">
                  {source.title}
                </Typography.Link>
              ) : (
                <span>{source.title}</span>
              )}
              {source.publishedAt ? (
                <span className={styles.date}>{formatSourceDate(source.publishedAt)}</span>
              ) : null}
              {source.blurb ? <span className={styles.blurb}> — {source.blurb}</span> : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

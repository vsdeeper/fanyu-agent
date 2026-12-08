import type { ReactNode } from 'react';
import { Layout, Typography } from 'antd';
import HeaderActions from '../HeaderActions';
import styles from './PageShell.module.css';

export type PageShellProps = {
  title?: ReactNode;
  leading?: ReactNode;
  headerExtra?: ReactNode;
  actions?: ReactNode;
  /** 根 Layout 的 className，默认铺满主列 */
  className?: string;
  /** Content 的 className；默认带滚动与 24px 内边距 */
  contentClassName?: string;
  children: ReactNode;
};

/**
 * 通用页面壳：顶栏左槽由页面填，右侧固定主题切换与应用配置。
 */
export default function PageShell({
  title,
  leading,
  headerExtra,
  actions,
  className,
  contentClassName,
  children,
}: PageShellProps) {
  return (
    <Layout className={className ?? styles.page}>
      <Layout.Header className={styles.header}>
        {leading}
        {title ? (
          typeof title === 'string' || typeof title === 'number' ? (
            <Typography.Title level={5} className={styles.title} ellipsis>
              {title}
            </Typography.Title>
          ) : (
            title
          )
        ) : null}
        {headerExtra}
        <div className={styles.headerSpacer} />
        {actions}
        <HeaderActions />
      </Layout.Header>
      <Layout.Content className={contentClassName ?? styles.content}>{children}</Layout.Content>
    </Layout>
  );
}

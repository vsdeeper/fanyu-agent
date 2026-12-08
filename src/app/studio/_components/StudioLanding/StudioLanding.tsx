'use client';

import { Flex } from 'antd';
import PageShell from '@/components/AppLayout/PageShell';
import StudioCard from './StudioCard';
import { STUDIO_ENTRIES, STUDIO_TITLE } from './constants';
import styles from './StudioLanding.module.css';

/** 工作室落地页：以卡片陈列产品精修 / 产品模特 / 电商设计入口。 */
export default function StudioLanding() {
  return (
    <PageShell title={STUDIO_TITLE} contentClassName={styles.content}>
      <Flex wrap gap={16} align="flex-start">
        {STUDIO_ENTRIES.map((entry) => (
          <StudioCard key={entry.key} entry={entry} />
        ))}
      </Flex>
    </PageShell>
  );
}

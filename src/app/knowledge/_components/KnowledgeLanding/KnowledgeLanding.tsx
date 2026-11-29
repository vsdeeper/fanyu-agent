'use client';

import { useState } from 'react';
import { Empty, Flex, Input, Layout, Pagination, Result, Spin, Typography } from 'antd';
import HeaderActions from '@/components/AppLayout/HeaderActions';
import KnowledgeEntryDrawer from './KnowledgeEntryDrawer';
import KnowledgeEntryEditDrawer from './KnowledgeEntryEditDrawer';
import KnowledgeEntryItem from './KnowledgeEntryItem';
import {
  EMPTY_LIST_DESCRIPTION,
  EMPTY_SEARCH_DESCRIPTION,
  KNOWLEDGE_TITLE,
  SEARCH_PLACEHOLDER,
  UNAVAILABLE_DESCRIPTION,
  UNAVAILABLE_TITLE,
} from './constants';
import { useKnowledgeLanding } from './hooks/useKnowledgeLanding';
import styles from './KnowledgeLanding.module.css';

/** 知识库页：顶部检索，下方是检索结果或按更新时间倒序的条目列表，可查看、编辑、删除。 */
export default function KnowledgeLanding() {
  const landing = useKnowledgeLanding();
  const [viewId, setViewId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [savedVersion, setSavedVersion] = useState(0);
  const searching = Boolean(landing.query);

  const handleSaved = () => {
    setSavedVersion((value) => value + 1);
    landing.reload();
  };

  const renderBody = () => {
    if (landing.unavailable) {
      return (
        <Result status="warning" title={UNAVAILABLE_TITLE} subTitle={UNAVAILABLE_DESCRIPTION} />
      );
    }
    if (landing.loading) {
      return (
        <div className={styles.loading}>
          <Spin />
        </div>
      );
    }
    if (searching) {
      if (!landing.hits.length) return <Empty description={EMPTY_SEARCH_DESCRIPTION} />;
      return (
        <Flex vertical gap={12}>
          {landing.hits.map((hit) => (
            <KnowledgeEntryItem
              key={hit.entry.id}
              entry={hit.entry}
              snippet={hit.snippet}
              sourceKind={hit.sourceKind}
              onOpen={() => setViewId(hit.entry.id)}
              onEdit={() => setEditId(hit.entry.id)}
              onDelete={() => landing.remove(hit.entry.id)}
            />
          ))}
        </Flex>
      );
    }
    if (!landing.items.length) return <Empty description={EMPTY_LIST_DESCRIPTION} />;
    return (
      <Flex vertical gap={12}>
        {landing.items.map((entry) => (
          <KnowledgeEntryItem
            key={entry.id}
            entry={entry}
            onOpen={() => setViewId(entry.id)}
            onEdit={() => setEditId(entry.id)}
            onDelete={() => landing.remove(entry.id)}
          />
        ))}
        {landing.total > landing.pageSize ? (
          <Pagination
            className={styles.pagination}
            current={landing.page}
            pageSize={landing.pageSize}
            total={landing.total}
            showSizeChanger={false}
            onChange={landing.setPage}
          />
        ) : null}
      </Flex>
    );
  };

  return (
    <Layout className={styles.page}>
      <Layout.Header className={styles.header}>
        <Typography.Title level={5} className={styles.title}>
          {KNOWLEDGE_TITLE}
        </Typography.Title>
        <div className={styles.headerSpacer} />
        <HeaderActions />
      </Layout.Header>
      <Layout.Content className={styles.content}>
        <div className={styles.inner}>
          <Input.Search
            className={styles.search}
            size="large"
            allowClear
            placeholder={SEARCH_PLACEHOLDER}
            enterButton="搜索"
            maxLength={500}
            onSearch={landing.search}
          />
          {!landing.unavailable && !searching && landing.total > 0 ? (
            <Typography.Text type="secondary" className={styles.count}>
              共 {landing.total} 条
            </Typography.Text>
          ) : null}
          {renderBody()}
        </div>
      </Layout.Content>
      <KnowledgeEntryDrawer
        entryId={viewId}
        version={savedVersion}
        onClose={() => setViewId(null)}
        onEdit={setEditId}
        onChanged={landing.reload}
      />
      <KnowledgeEntryEditDrawer
        entryId={editId}
        onClose={() => setEditId(null)}
        onSaved={handleSaved}
      />
    </Layout>
  );
}

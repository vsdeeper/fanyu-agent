---
description: 表格用 middle 尺寸，行操作用文字链接
alwaysApply: false
paths:
  - 'src/**/*.tsx'
---

# 表格

列表表格用 `rowKey="id"` 和 `size="middle"`。列定义放在旁边的 `columns.tsx`。参照工作室任务列表。

```tsx
<Table
  rowKey="id"
  size="middle"
  columns={columns}
  dataSource={items}
  pagination={{
    current,
    pageSize,
    total,
    showSizeChanger: true,
  }}
/>
```

一次把数据全部取出时，`pagination={false}`。

操作列用 `Space size="middle"` 和 `Typography.Link`。删除是危险链接，确认仍用 `Popconfirm`。

```tsx
{
  title: '操作',
  key: 'actions',
  width: 190,
  render: (_, record) => (
    <Space size="middle">
      <Typography.Link onClick={() => onEdit(record)}>编辑</Typography.Link>
      <Popconfirm
        title="确定删除这条记录？"
        okText="删除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
        onConfirm={() => onDelete(record)}
      >
        <Typography.Link type="danger">删除</Typography.Link>
      </Popconfirm>
    </Space>
  ),
}
```

不要把行操作写成小号链接按钮：

```tsx
<Button type="link" size="small">
  编辑
</Button>
```

---
description: Modal 遮罩关闭用 mask.closable；内容高出视口时在 body 内滚动，滚动条与内容留出间隔
alwaysApply: false
paths:
  - 'src/**/*.{ts,tsx}'
---

# 遮罩关闭

Modal、Drawer 点击遮罩是否关闭，写在 `mask` 上。提交或生成过程中要拦住关闭时，把 `closable` 设为 false。

```tsx
<Modal mask={{ closable: !submitting }} onCancel={onClose} />
```

`modal.confirm` 同样写 `mask: { closable: false }`。

不要再写已经弃用的 `maskClosable`。控制台会警告，并要求改成 `mask.closable`：

```tsx
<Modal maskClosable={!submitting} />
```

# 框内滚动

内容可能高出视口、又要把标题和底部按钮留在视口里时，滚动放在 Modal 的 body 上，和「应用配置」一致。`max-height` 用 `calc(100vh - 200px)`，`overflow-y: auto`。滚动条和内容的 16px 间隔写在 body 里面的一层上。

```tsx
<Modal classNames={{ body: styles.body }}>
  <div className={styles.inset}>{children}</div>
</Modal>
```

```css
.body {
  max-height: calc(100vh - 200px);
  overflow-y: auto;
}

.inset {
  padding-inline-end: 16px;
}
```

短内容不要加这层滚动。间隔不要写在 body 上：antd 的 `.ant-modal-body { padding: 0 }` 会把它清掉，滚动条仍然贴着输入框。

```tsx
<Modal classNames={{ body: styles.body }} styles={{ body: { paddingInlineEnd: 16 } }} />
```

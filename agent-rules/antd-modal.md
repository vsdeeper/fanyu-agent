---
description: Modal 和 Drawer 点击遮罩关闭用 mask.closable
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

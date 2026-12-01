---
description: 页面表单用 antd Form；输入框占位默认请输入；选择框占位默认请选择；多行输入默认可拖动高度；数字输入撑满一行；字段说明用标签旁的问号；标签行上的操作放进 label 并靠右对齐
alwaysApply: false
paths:
  - 'src/**/*.tsx'
---

# 表单组件

页面上要收集字段（标签、输入、校验、提交）时，用 antd `Form`、`Form.Item` 排版并绑定值。控件用 `Input`、`Input.TextArea`、`Select`、`InputNumber`、`Switch` 等。重复行用 `Form.List`。栅格只包在 `Form.Item` 外面，用 `Row` / `Col`。

```tsx
const [form] = Form.useForm<FormValues>();

<Form form={form} layout="vertical" onFinish={onSave}>
  <Form.Item
    label="标题"
    name="title"
    tooltip="用于列表和检索展示"
    rules={[{ required: true, whitespace: true, message: '请填写标题' }]}
  >
    <Input placeholder="请输入" />
  </Form.Item>
  <Button type="primary" htmlType="submit">
    保存
  </Button>
</Form>;
```

不要用 `div` / `Flex` 手写标签，再用受控 state 和自己画的错误提示拼一套：

```tsx
<Flex vertical gap={8}>
  <span>标题</span>
  <Input value={title} onChange={(event) => setTitle(event.target.value)} />
  {titleError ? <span>{titleError}</span> : null}
  <Button onClick={handleSave}>保存</Button>
</Flex>
```

多个带标签的输入塞进一个自定义控件、内部再自己排版，同样不行；拆成 `Form.Item` 或 `Form.List`。`value` / `onChange` 只留给真正的单个自定义控件。

参照 `KnowledgeEntryEditDrawer`、`ProviderSettings`。对话输入、工具栏上的单个搜索框不是表单，不必套 `Form`。

# 占位提示

`Input`、`Input.TextArea` 没有更具体的提示时，`placeholder` 写「请输入」。`Select` 没有更具体的提示时，`placeholder` 写「请选择」。

```tsx
<Select placeholder="请选择" options={options} />
```

搜索框、带格式示例或需要点明选项范围的字段写自己的提示，例如「请选择音色」「例如 deepseek-v4-flash」。

# 多行输入

`Input.TextArea` 默认让用户拖右下角改变高度，用 `rows` 给定初始行数。antd 自带 `resize: vertical`。

```tsx
<Input.TextArea rows={2} placeholder="请输入" />
```

不要用 `autoSize`。它会写入 `resize: none` 和 `max-height`，拖动手柄失效：

```tsx
<Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
```

外层已经撑满高度时，仍保留 `resize: vertical`。参照 `AiStudioRun`。

# 数字输入

表单里的 `InputNumber` 撑满所在列。antd 默认宽度是 90px，运行时写在组件 class 上，行内宽度才能压过它。

```tsx
<InputNumber style={{ width: '100%' }} min={0} max={100} />
```

不要只在 CSS Module 里写 `width: 100%`，注入样式会盖掉它。一行里并排多个数字框时，撑满各自分到的那一列，不要缩回 90px。

# 字段说明

输入框、多行文本的说明放在标签旁的问号里，用 `Form.Item` 的 `tooltip`。悬停问号才出现说明。参照工作流「使用定位」。

不要把说明写成输入框下方的 `extra`：

```tsx
<Form.Item label="会话目录" extra="图片、文档和应用库都在这个目录下">
  <Input />
</Form.Item>
```

分组标题下的一句总说明可以留在标题旁边，那不是某个文本框的说明。

# 标签行上的操作

和字段标签同一行的操作（设置、刷新）写进 `Form.Item` 的 `label`，落在 `.ant-form-item-label` 里。文字在左，操作在右，和下面控件的右边缘对齐。参照声音朗读的「朗读文字」。

```tsx
<Form.Item
  className={styles.field}
  name="content"
  label={
    <span className={styles.label}>
      朗读文字
      <span onMouseDown={(event) => event.preventDefault()}>
        <Button type="text" shape="circle" icon={<SettingOutlined />} />
      </span>
    </span>
  }
>
  <Input.TextArea rows={4} />
</Form.Item>
```

```css
.field :global(.ant-form-item-label > label) {
  width: 100%;
}

/* 竖排时冒号只是 visibility:hidden，仍占在标签末尾。 */
.field :global(.ant-form-item-label > label::after) {
  display: none;
}

.label {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
}
```

按钮包在 `<label>` 里，按下时要 `preventDefault`，避免焦点被转给输入框。

不要把操作绝对定位到表单项外面：

```tsx
<div className={styles.field}>
  <div className={styles.action}>
    <Button icon={<SettingOutlined />} />
  </div>
  <Form.Item label="朗读文字" name="content">
    <Input.TextArea rows={4} />
  </Form.Item>
</div>
```

import { useRef } from 'react';
import { Form, Input } from 'antd';
import { NAME_REQUIRED_MESSAGE } from '../constants';

type NameEditorProps = {
  initialName: string;
  onSave: (name: string) => Promise<void>;
  onCancel: () => void;
};

/** 名称输入：空名留在编辑态并提示，未改动直接退出。 */
export default function NameEditor({ initialName, onSave, onCancel }: NameEditorProps) {
  const [form] = Form.useForm<{ name: string }>();
  const skipSaveRef = useRef(false);

  /** 回车和失焦都会进来，提交期间挡住第二次。 */
  const commit = () => {
    if (skipSaveRef.current) return;
    skipSaveRef.current = true;
    void form
      .validateFields()
      .then(({ name }) => {
        const next = name.trim();
        if (next === initialName) {
          onCancel();
          return;
        }
        return onSave(next).catch(() => {
          skipSaveRef.current = false;
        });
      })
      .catch(() => {
        skipSaveRef.current = false;
      });
  };

  return (
    <Form component={false} form={form} initialValues={{ name: initialName }}>
      <Form.Item
        name="name"
        style={{ margin: 0 }}
        rules={[{ required: true, whitespace: true, message: NAME_REQUIRED_MESSAGE }]}
      >
        <Input
          autoFocus
          maxLength={40}
          onBlur={commit}
          onPressEnter={commit}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            // 弹窗也监听 Esc，不拦住会连弹窗一起关掉
            event.stopPropagation();
            skipSaveRef.current = true;
            onCancel();
          }}
        />
      </Form.Item>
    </Form>
  );
}

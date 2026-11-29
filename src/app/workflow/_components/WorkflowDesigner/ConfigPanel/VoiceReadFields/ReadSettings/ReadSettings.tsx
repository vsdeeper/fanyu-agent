import { useEffect, useState } from 'react';
import { SettingOutlined } from '@ant-design/icons';
import { Button, Form, InputNumber, Modal, Tooltip } from 'antd';
import {
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';
import {
  READ_SETTINGS_ACTION,
  READ_SETTINGS_LABEL,
  SPEECH_RATE_RANGE_MESSAGE,
  SPEECH_RATE_REQUIRED_MESSAGE,
  SPEECH_VOLUME_RANGE_MESSAGE,
  SPEECH_VOLUME_REQUIRED_MESSAGE,
} from './constants';

type ReadSettingsValues = {
  rate: number;
  volume: number;
};

type ReadSettingsProps = {
  rate: number;
  volume: number;
  onChange: (value: ReadSettingsValues) => void;
};

/** 朗读设置：左侧标题、右侧按钮，点开后在弹窗里改语速和音量。取消不写回。 */
export default function ReadSettings({ rate, volume, onChange }: ReadSettingsProps) {
  const [form] = Form.useForm<ReadSettingsValues>();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({ rate, volume });
  }, [open, form, rate, volume]);

  return (
    <>
      <Form.Item
        layout="horizontal"
        colon={false}
        labelAlign="left"
        label={READ_SETTINGS_LABEL}
        labelCol={{ flex: 'auto' }}
        wrapperCol={{ flex: 'none' }}
      >
        <Tooltip title={READ_SETTINGS_ACTION}>
          <Button
            type="text"
            shape="circle"
            icon={<SettingOutlined />}
            aria-label={READ_SETTINGS_ACTION}
            onClick={() => setOpen(true)}
          />
        </Tooltip>
      </Form.Item>
      <Modal
        title={READ_SETTINGS_LABEL}
        open={open}
        destroyOnHidden
        okText="确定"
        cancelText="取消"
        onCancel={() => setOpen(false)}
        onOk={async () => {
          const values = await form.validateFields();
          onChange(values);
          setOpen(false);
        }}
      >
        <Form form={form} layout="vertical" initialValues={{ rate, volume }}>
          <Form.Item
            name="rate"
            label="语速"
            rules={[
              { required: true, message: SPEECH_RATE_REQUIRED_MESSAGE },
              {
                type: 'number',
                min: SPEECH_RATE_MIN,
                max: SPEECH_RATE_MAX,
                message: SPEECH_RATE_RANGE_MESSAGE,
              },
            ]}
          >
            <InputNumber
              style={{ width: '100%' }}
              min={SPEECH_RATE_MIN}
              max={SPEECH_RATE_MAX}
              step={0.1}
            />
          </Form.Item>
          <Form.Item
            name="volume"
            label="音量"
            rules={[
              { required: true, message: SPEECH_VOLUME_REQUIRED_MESSAGE },
              {
                type: 'integer',
                min: SPEECH_VOLUME_MIN,
                max: SPEECH_VOLUME_MAX,
                message: SPEECH_VOLUME_RANGE_MESSAGE,
              },
            ]}
          >
            <InputNumber
              style={{ width: '100%' }}
              min={SPEECH_VOLUME_MIN}
              max={SPEECH_VOLUME_MAX}
              step={1}
              precision={0}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

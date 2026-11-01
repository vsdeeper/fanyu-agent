import { useEffect, useState } from 'react';
import { DeleteOutlined, PlusOutlined, SettingOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Col,
  Divider,
  FloatButton,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Tag,
} from 'antd';
import {
  PROVIDER_CAPABILITIES,
  PROVIDER_KINDS,
  PROVIDER_LABELS,
  type ProviderCredential,
  type ProviderKind,
} from '@/app/api/chat/_shared/chat-settings';
import { useChatSettingsStore } from '@/stores/chat-settings';

import {
  ADD_PROVIDER,
  API_KEY_FIELD,
  BASE_URL_FIELD,
  CAPABILITY_TAG_LABEL,
  DELETE_PROVIDER_CANCEL,
  DELETE_PROVIDER_CONFIRM,
  DELETE_PROVIDER_OK,
  PROVIDER_FIELD,
  PROVIDER_SETTINGS_TITLE,
  SAVE_OK,
} from './constants';
import styles from './ProviderSettings.module.css';

type FormValues = {
  providerConfigs: ProviderCredential[];
};

function providerSelectLabel(kind: ProviderKind) {
  const caps = PROVIDER_CAPABILITIES[kind];
  return (
    <Space size={4}>
      <span>{PROVIDER_LABELS[kind]}</span>
      {caps.map((cap) => (
        <Tag key={cap} style={{ marginInlineEnd: 0 }}>
          {CAPABILITY_TAG_LABEL[cap]}
        </Tag>
      ))}
    </Space>
  );
}

const PROVIDER_OPTIONS = PROVIDER_KINDS.map((kind) => ({
  value: kind,
  label: providerSelectLabel(kind),
}));

/** 全局供应商凭据：各页同一右下角位置，打开后写入对话设置的 providerConfigs。 */
export default function ProviderSettings() {
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<FormValues>();
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);
  const setProviderConfigs = useChatSettingsStore((state) => state.setProviderConfigs);
  const watched = Form.useWatch('providerConfigs', form) ?? providerConfigs;

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({ providerConfigs });
  }, [open, providerConfigs, form]);

  return (
    <>
      <FloatButton
        className={styles.trigger}
        icon={<SettingOutlined />}
        tooltip={PROVIDER_SETTINGS_TITLE}
        aria-label={PROVIDER_SETTINGS_TITLE}
        onClick={() => setOpen(true)}
      />
      <Modal
        title={PROVIDER_SETTINGS_TITLE}
        open={open}
        destroyOnHidden
        width={900}
        onCancel={() => setOpen(false)}
        onOk={async () => {
          try {
            const values = await form.validateFields();
            const result = setProviderConfigs(values.providerConfigs ?? []);
            if (!result.ok) {
              message.error(result.message);
              return;
            }
            message.success(SAVE_OK);
            setOpen(false);
          } catch {
            /* 校验失败 */
          }
        }}
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.List name="providerConfigs">
            {(fields, { add, remove }) => {
              const selectedProviders = new Set(
                (watched as { provider?: ProviderKind }[])
                  .map((row) => row?.provider)
                  .filter((value): value is ProviderKind => Boolean(value)),
              );
              const unusedProviders = PROVIDER_KINDS.filter((kind) => !selectedProviders.has(kind));

              return (
                <>
                  {fields.map(({ key, name, ...restField }, index) => {
                    const currentProvider = (watched as { provider?: ProviderKind }[])[name]
                      ?.provider;
                    const rowOptions = PROVIDER_OPTIONS.map((option) => ({
                      ...option,
                      disabled:
                        option.value !== currentProvider && selectedProviders.has(option.value),
                    }));

                    return (
                      <div key={key}>
                        {index > 0 ? <Divider className={styles.providerDivider} /> : null}
                        <div className={styles.providerRow}>
                          <div className={styles.providerFields}>
                            <Row gutter={[12, 0]} wrap>
                              <Col xs={24} sm={8} md={6} flex="1 1 160px">
                                <Form.Item
                                  {...restField}
                                  name={[name, 'provider']}
                                  label={PROVIDER_FIELD}
                                  rules={[{ required: true, message: '请选择供应商' }]}
                                >
                                  <Select
                                    options={rowOptions}
                                    optionLabelProp="label"
                                    labelRender={(option) =>
                                      PROVIDER_LABELS[option.value as ProviderKind] ??
                                      String(option.value)
                                    }
                                  />
                                </Form.Item>
                              </Col>
                              <Col xs={24} sm={16} md={8} flex="1 1 200px">
                                <Form.Item
                                  {...restField}
                                  name={[name, 'apiKey']}
                                  label={API_KEY_FIELD}
                                  rules={[{ required: true, message: '请填写 API Key' }]}
                                >
                                  <Input.Password autoComplete="off" />
                                </Form.Item>
                              </Col>
                              <Col xs={24} sm={24} md={10} flex="2 1 240px">
                                <Form.Item
                                  {...restField}
                                  name={[name, 'baseUrl']}
                                  label={BASE_URL_FIELD}
                                  rules={[{ required: true, message: '请填写 Base URL' }]}
                                >
                                  <Input
                                    placeholder={
                                      currentProvider === 'apiyi'
                                        ? 'https://api.apiyi.com/v1'
                                        : undefined
                                    }
                                  />
                                </Form.Item>
                              </Col>
                            </Row>
                          </div>
                          <div className={styles.deleteCol}>
                            <Popconfirm
                              title={DELETE_PROVIDER_CONFIRM}
                              okText={DELETE_PROVIDER_OK}
                              cancelText={DELETE_PROVIDER_CANCEL}
                              okButtonProps={{ danger: true }}
                              onConfirm={() => remove(name)}
                            >
                              <Button
                                type="text"
                                danger
                                shape="circle"
                                icon={<DeleteOutlined />}
                                aria-label="删除供应商"
                              />
                            </Popconfirm>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <Button
                    type="dashed"
                    disabled={unusedProviders.length === 0}
                    onClick={() =>
                      add({
                        provider: unusedProviders[0] ?? 'deepseek',
                        apiKey: '',
                        baseUrl: '',
                      })
                    }
                    block
                    icon={<PlusOutlined />}
                  >
                    {ADD_PROVIDER}
                  </Button>
                </>
              );
            }}
          </Form.List>
        </Form>
      </Modal>
    </>
  );
}

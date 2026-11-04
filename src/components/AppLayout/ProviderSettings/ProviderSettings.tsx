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
  Spin,
  Tag,
  Typography,
} from 'antd';
import type { AppLocalConfig, SaveAppLocalConfigResult } from '@/app/api/app-config/_shared/types';
import {
  PROVIDER_CAPABILITIES,
  PROVIDER_KINDS,
  PROVIDER_LABELS,
  type ProviderCredential,
  type ProviderKind,
} from '@/app/api/chat/_shared/chat-settings';
import { apiGet, apiPut } from '@/lib/client/api-client';
import { useChatSettingsStore } from '@/stores/chat-settings';

import {
  ADD_PROVIDER,
  AMAP_WEB_KEY_EXTRA,
  AMAP_WEB_KEY_FIELD,
  API_KEY_FIELD,
  BASE_URL_FIELD,
  CAPABILITY_TAG_LABEL,
  CHAT_STORE_DIR_EXTRA,
  CHAT_STORE_DIR_FIELD,
  CHAT_SYNC_REMOTE_DIR_EXTRA,
  CHAT_SYNC_REMOTE_DIR_FIELD,
  DELETE_PROVIDER_CANCEL,
  DELETE_PROVIDER_CONFIRM,
  DELETE_PROVIDER_OK,
  PROVIDER_FIELD,
  PROVIDER_SETTINGS_TITLE,
  SAVE_OK,
  SAVE_RESTART,
  SECTION_AMAP,
  SECTION_AMAP_HINT,
  SECTION_LOCAL,
  SECTION_LOCAL_HINT,
  SECTION_PROVIDERS,
} from './constants';
import styles from './ProviderSettings.module.css';

type FormValues = {
  providerConfigs: ProviderCredential[];
  chatStoreDir: string;
  amapWebKey: string;
  chatSyncRemoteDir: string;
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

/** 全局应用配置：供应商和高德 Key 写入浏览器，本机目录写入 data/local-config.json。 */
export default function ProviderSettings() {
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<FormValues>();
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);
  const setProviderConfigs = useChatSettingsStore((state) => state.setProviderConfigs);
  const setAmapWebKey = useChatSettingsStore((state) => state.setAmapWebKey);
  const watched = Form.useWatch('providerConfigs', form) ?? providerConfigs;

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const configs = useChatSettingsStore.getState().providerConfigs;
    apiGet<AppLocalConfig>('/api/app-config')
      .then((data) => {
        if (cancelled) return;
        form.setFieldsValue({
          providerConfigs: configs,
          amapWebKey: useChatSettingsStore.getState().amapWebKey,
          chatStoreDir: data.chatStoreDir,
          chatSyncRemoteDir: data.chatSyncRemoteDir,
        });
      })
      .catch(() => {
        if (!cancelled) form.setFieldsValue({ providerConfigs: configs });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, form]);

  return (
    <>
      <FloatButton
        className={styles.trigger}
        icon={<SettingOutlined />}
        tooltip={PROVIDER_SETTINGS_TITLE}
        aria-label={PROVIDER_SETTINGS_TITLE}
        onClick={() => {
          setLoading(true);
          setOpen(true);
        }}
      />
      <Modal
        title={PROVIDER_SETTINGS_TITLE}
        open={open}
        destroyOnHidden
        width={900}
        styles={{ body: { maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' } }}
        confirmLoading={saving}
        okButtonProps={{ disabled: loading }}
        onCancel={() => setOpen(false)}
        onOk={async () => {
          try {
            const values = await form.validateFields();
            setSaving(true);
            setAmapWebKey((values.amapWebKey ?? '').trim());
            const result = setProviderConfigs(values.providerConfigs ?? []);
            if (!result.ok) {
              message.error(result.message);
              return;
            }
            const saved = await apiPut<SaveAppLocalConfigResult>('/api/app-config', {
              chatStoreDir: values.chatStoreDir.trim(),
              chatSyncRemoteDir: values.chatSyncRemoteDir.trim(),
            });
            message.success(saved.restartRequired ? SAVE_RESTART : SAVE_OK);
            setOpen(false);
          } catch {
            /* 校验失败，或请求失败（api client 已提示） */
          } finally {
            setSaving(false);
          }
        }}
      >
        <Spin spinning={loading}>
          <Form form={form} layout="vertical" preserve={false}>
            <div className={styles.sectionTitle}>{SECTION_PROVIDERS}</div>
            <Form.List name="providerConfigs">
              {(fields, { add, remove }) => {
                const selectedProviders = new Set(
                  (watched as { provider?: ProviderKind }[])
                    .map((row) => row?.provider)
                    .filter((value): value is ProviderKind => Boolean(value)),
                );
                const unusedProviders = PROVIDER_KINDS.filter(
                  (kind) => !selectedProviders.has(kind),
                );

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
            <div className={styles.localSection}>
              <div className={styles.sectionTitle}>{SECTION_AMAP}</div>
              <Typography.Text type="secondary" className={styles.sectionHint}>
                {SECTION_AMAP_HINT}
              </Typography.Text>
              <Form.Item
                name="amapWebKey"
                label={AMAP_WEB_KEY_FIELD}
                tooltip={AMAP_WEB_KEY_EXTRA}
                rules={[{ required: true, whitespace: true, message: '请填写高德 Key' }]}
              >
                <Input.Password autoComplete="off" />
              </Form.Item>
            </div>
            <div className={styles.localSection}>
              <div className={styles.sectionTitle}>{SECTION_LOCAL}</div>
              <Typography.Text type="secondary" className={styles.sectionHint}>
                {SECTION_LOCAL_HINT}
              </Typography.Text>
              <Form.Item
                name="chatStoreDir"
                label={CHAT_STORE_DIR_FIELD}
                tooltip={CHAT_STORE_DIR_EXTRA}
                rules={[{ required: true, whitespace: true, message: '请填写会话目录' }]}
              >
                <Input placeholder="./data/chats" />
              </Form.Item>
              <Form.Item
                name="chatSyncRemoteDir"
                label={CHAT_SYNC_REMOTE_DIR_FIELD}
                tooltip={CHAT_SYNC_REMOTE_DIR_EXTRA}
                rules={[{ required: true, whitespace: true, message: '请填写云盘备份目录' }]}
              >
                <Input />
              </Form.Item>
            </div>
          </Form>
        </Spin>
      </Modal>
    </>
  );
}

import { useEffect, useState } from 'react';
import { SettingOutlined } from '@ant-design/icons';
import { Button, Form, Modal, Radio, Select, Slider, Tooltip } from 'antd';
import {
  SPEECH_AUDIO_FORMATS,
  SPEECH_PITCH_MAX,
  SPEECH_PITCH_MIN,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_SAMPLE_RATES,
  SPEECH_STYLES,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';
import { speechSampleRateLabel } from '@/app/api/voices/_shared/speech-settings';
import type {
  SpeechAudioFormat,
  SpeechSampleRate,
  SpeechStyleId,
} from '@/app/api/voices/_shared/types';
import {
  READ_SECTION_EFFECT,
  READ_SECTION_OUTPUT,
  READ_SECTION_SPEECH,
  READ_SETTINGS_ACTION,
  READ_SETTINGS_LABEL,
  SPEECH_FORMAT_LABELS,
  SPEECH_FORMAT_REQUIRED_MESSAGE,
  SPEECH_PITCH_RANGE_MESSAGE,
  SPEECH_PITCH_REQUIRED_MESSAGE,
  SPEECH_PITCH_TOOLTIP,
  SPEECH_RATE_RANGE_MESSAGE,
  SPEECH_RATE_REQUIRED_MESSAGE,
  SPEECH_SAMPLE_RATE_REQUIRED_MESSAGE,
  SPEECH_SAMPLE_RATE_TOOLTIP,
  SPEECH_STYLE_REQUIRED_MESSAGE,
  SPEECH_VOLUME_RANGE_MESSAGE,
  SPEECH_VOLUME_REQUIRED_MESSAGE,
} from './constants';
import BassBoostButton from './BassBoostButton';
import styles from './ReadSettings.module.css';
import { shownNumber } from './utils';

export type ReadSettingsValues = {
  rate: number;
  pitch: number;
  volume: number;
  style: SpeechStyleId;
  bassBoost: boolean;
  format: SpeechAudioFormat;
  sampleRate: SpeechSampleRate;
};

type ReadSettingsProps = {
  value: ReadSettingsValues;
  onChange: (value: ReadSettingsValues) => void;
};

/** 朗读设置：弹窗里按朗读、效果、音频输出三组修改。取消不写回。 */
export default function ReadSettings({ value, onChange }: ReadSettingsProps) {
  const [form] = Form.useForm<ReadSettingsValues>();
  const [open, setOpen] = useState(false);
  const format = Form.useWatch('format', form);
  const rate = Form.useWatch('rate', form);
  const pitch = Form.useWatch('pitch', form);
  const volume = Form.useWatch('volume', form);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue(value);
  }, [open, form, value]);

  const wav = (format ?? value.format) === 'wav';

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
        <Form
          form={form}
          layout="vertical"
          initialValues={value}
          onValuesChange={(changed) => {
            if (changed.format && changed.format !== 'wav') {
              form.setFieldValue('bassBoost', false);
            }
          }}
        >
          <section className={styles.section}>
            <div className={styles.sectionTitle}>{READ_SECTION_SPEECH}</div>
            <Form.Item
              className={styles.sliderField}
              name="rate"
              label={
                <>
                  语速
                  <span className={styles.sliderValue}>
                    {shownNumber(rate, value.rate).toFixed(1)}
                  </span>
                </>
              }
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
              <Slider min={SPEECH_RATE_MIN} max={SPEECH_RATE_MAX} step={0.1} />
            </Form.Item>
            <Form.Item
              className={styles.sliderField}
              name="pitch"
              label={
                <>
                  音调
                  <span className={styles.sliderValue}>
                    {Math.round(shownNumber(pitch, value.pitch))}
                  </span>
                </>
              }
              tooltip={SPEECH_PITCH_TOOLTIP}
              rules={[
                { required: true, message: SPEECH_PITCH_REQUIRED_MESSAGE },
                {
                  type: 'integer',
                  min: SPEECH_PITCH_MIN,
                  max: SPEECH_PITCH_MAX,
                  message: SPEECH_PITCH_RANGE_MESSAGE,
                },
              ]}
            >
              <Slider min={SPEECH_PITCH_MIN} max={SPEECH_PITCH_MAX} step={1} />
            </Form.Item>
            <Form.Item
              className={styles.sliderField}
              name="volume"
              label={
                <>
                  音量
                  <span className={styles.sliderValue}>
                    {Math.round(shownNumber(volume, value.volume))}
                  </span>
                </>
              }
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
              <Slider min={SPEECH_VOLUME_MIN} max={SPEECH_VOLUME_MAX} step={1} />
            </Form.Item>
            <Form.Item
              name="style"
              label="风格"
              rules={[{ required: true, message: SPEECH_STYLE_REQUIRED_MESSAGE }]}
            >
              <Select
                allowClear
                placeholder="请选择"
                options={SPEECH_STYLES.map((item) => ({ value: item.id, label: item.label }))}
              />
            </Form.Item>
          </section>
          <section className={styles.section}>
            <div className={styles.sectionTitle}>{READ_SECTION_EFFECT}</div>
            <Form.Item name="bassBoost">
              <BassBoostButton disabled={!wav} />
            </Form.Item>
          </section>
          <section className={styles.section}>
            <div className={styles.sectionTitle}>{READ_SECTION_OUTPUT}</div>
            <Form.Item
              name="format"
              label="输出格式"
              rules={[{ required: true, message: SPEECH_FORMAT_REQUIRED_MESSAGE }]}
            >
              <Radio.Group
                className={styles.choices}
                optionType="button"
                buttonStyle="solid"
                options={SPEECH_AUDIO_FORMATS.map((item) => ({
                  value: item,
                  label: SPEECH_FORMAT_LABELS[item],
                }))}
              />
            </Form.Item>
            <Form.Item
              name="sampleRate"
              label="采样率"
              tooltip={SPEECH_SAMPLE_RATE_TOOLTIP}
              rules={[{ required: true, message: SPEECH_SAMPLE_RATE_REQUIRED_MESSAGE }]}
            >
              <Radio.Group
                className={styles.choices}
                optionType="button"
                buttonStyle="solid"
                options={SPEECH_SAMPLE_RATES.map((item) => ({
                  value: item,
                  label: speechSampleRateLabel(item),
                }))}
              />
            </Form.Item>
          </section>
        </Form>
      </Modal>
    </>
  );
}

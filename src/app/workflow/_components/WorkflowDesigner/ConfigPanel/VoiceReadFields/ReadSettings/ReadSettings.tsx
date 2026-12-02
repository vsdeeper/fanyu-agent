import { useEffect, useRef, useState } from 'react';
import { SettingOutlined } from '@ant-design/icons';
import { Button, Flex, Form, Modal, Radio, Slider, Tooltip } from 'antd';
import {
  SPEECH_AUDIO_FORMATS,
  SPEECH_PITCH_MAX,
  SPEECH_PITCH_MIN,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_RATE_STEP,
  SPEECH_SAMPLE_RATES,
  SPEECH_STYLES,
} from '@/app/api/voices/_shared/constants';
import { speechSampleRateLabel } from '@/app/api/voices/_shared/speech-settings';
import type { ProviderCredential } from '@/lib/model/types';
import {
  READ_SECTION_BASIC,
  READ_SECTION_EFFECT,
  READ_SECTION_OUTPUT,
  READ_SECTION_STYLE,
  READ_SETTINGS_ACTION,
  READ_SETTINGS_AUDITION,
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
  SPEECH_VOLUME_OFFSET_MAX,
  SPEECH_VOLUME_OFFSET_MIN,
  SPEECH_VOLUME_RANGE_MESSAGE,
  SPEECH_VOLUME_REQUIRED_MESSAGE,
  SPEECH_VOLUME_TOOLTIP,
} from './constants';
import BassBoostButton from './BassBoostButton';
import { useSpeechAudition } from './hooks/useSpeechAudition';
import styles from './ReadSettings.module.css';
import {
  formatSpeechPitch,
  formatSpeechRate,
  formatSpeechVolume,
  offsetToVolume,
  shownNumber,
  toStoredReadSettings,
  volumeToOffset,
  type ReadSettingsValues,
} from './utils';

export type { ReadSettingsValues };

type ReadSettingsProps = {
  value: ReadSettingsValues;
  onChange: (value: ReadSettingsValues) => void;
  /** 当前选中音色的本地 id。不在列表里时不试听。 */
  voiceId: string | null;
  providerConfigs: readonly ProviderCredential[];
};

/** 朗读设置。改动立刻写回节点，自动保存能带上。试听只按当前参数播放。 */
export default function ReadSettings({
  value,
  onChange,
  voiceId,
  providerConfigs,
}: ReadSettingsProps) {
  const [form] = Form.useForm<ReadSettingsValues>();
  const [open, setOpen] = useState(false);
  const format = Form.useWatch('format', form);
  const rate = Form.useWatch('rate', form);
  const pitch = Form.useWatch('pitch', form);
  const volume = Form.useWatch('volume', form);
  const { playNow, stop, busy } = useSpeechAudition({ voiceId, providerConfigs });
  const openRef = useRef(false);

  // 只在打开时把节点参数灌进表单。自动保存会换掉节点对象并重渲染，
  // 开着时跟着 value 再写，会把正在改的语速、音量盖回打开前的值。
  useEffect(() => {
    const becameOpen = open && !openRef.current;
    openRef.current = open;
    if (!becameOpen) return;
    form.setFieldsValue({ ...value, volume: volumeToOffset(value.volume) });
  }, [form, open, value]);

  const wav = (format ?? value.format) === 'wav';

  const close = () => {
    stop();
    setOpen(false);
  };

  /** 按弹窗里的当前参数立刻试听。校验不通过时不请求。 */
  const preview = () => {
    void form
      .validateFields()
      .then((values) => playNow({ ...values, volume: offsetToVolume(values.volume) }))
      .catch(() => undefined);
  };

  return (
    <>
      <Tooltip title={READ_SETTINGS_ACTION}>
        <Button
          type="text"
          shape="circle"
          htmlType="button"
          icon={<SettingOutlined />}
          aria-label={READ_SETTINGS_ACTION}
          // 按钮在「朗读文字」label 里：挡住 mousedown，避免点设置时焦点被抢走。
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen(true)}
        />
      </Tooltip>
      <Modal
        title={READ_SETTINGS_LABEL}
        open={open}
        destroyOnHidden
        onCancel={close}
        classNames={{ body: styles.modalBody }}
        footer={
          <Flex justify="flex-end">
            <Button type="primary" loading={busy} disabled={!voiceId} onClick={preview}>
              {READ_SETTINGS_AUDITION}
            </Button>
          </Flex>
        }
      >
        <div className={styles.modalInset}>
          <Form
            form={form}
            layout="vertical"
            initialValues={{ ...value, volume: volumeToOffset(value.volume) }}
            onValuesChange={(changed, values) => {
              const bassBoost =
                changed.format && changed.format !== 'wav' ? false : values.bassBoost;
              if (bassBoost !== values.bassBoost) form.setFieldValue('bassBoost', false);
              onChange(toStoredReadSettings({ ...values, bassBoost }));
            }}
          >
            <section className={styles.section}>
              <div className={styles.sectionTitle}>{READ_SECTION_BASIC}</div>
              <Form.Item
                className={styles.sliderField}
                name="rate"
                label={
                  <>
                    语速
                    <span className={styles.sliderValue}>
                      {formatSpeechRate(shownNumber(rate, value.rate))}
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
                <Slider
                  min={SPEECH_RATE_MIN}
                  max={SPEECH_RATE_MAX}
                  step={SPEECH_RATE_STEP}
                  tooltip={{
                    formatter: (current) =>
                      formatSpeechRate(typeof current === 'number' ? current : value.rate),
                  }}
                />
              </Form.Item>
              <Form.Item
                className={styles.sliderField}
                name="volume"
                label={
                  <>
                    音量
                    <span className={styles.sliderValue}>
                      {formatSpeechVolume(shownNumber(volume, volumeToOffset(value.volume)))}
                    </span>
                  </>
                }
                tooltip={SPEECH_VOLUME_TOOLTIP}
                rules={[
                  { required: true, message: SPEECH_VOLUME_REQUIRED_MESSAGE },
                  {
                    type: 'integer',
                    min: SPEECH_VOLUME_OFFSET_MIN,
                    max: SPEECH_VOLUME_OFFSET_MAX,
                    message: SPEECH_VOLUME_RANGE_MESSAGE,
                  },
                ]}
              >
                <Slider min={SPEECH_VOLUME_OFFSET_MIN} max={SPEECH_VOLUME_OFFSET_MAX} step={1} />
              </Form.Item>
              <Form.Item
                className={styles.sliderField}
                name="pitch"
                label={
                  <>
                    音调
                    <span className={styles.sliderValue}>
                      {formatSpeechPitch(shownNumber(pitch, value.pitch))}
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
            </section>
            <section className={styles.section}>
              <div className={styles.sectionTitle}>{READ_SECTION_STYLE}</div>
              <Form.Item
                name="style"
                rules={[{ required: true, message: SPEECH_STYLE_REQUIRED_MESSAGE }]}
              >
                <Radio.Group
                  className={styles.choices}
                  optionType="button"
                  buttonStyle="solid"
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
        </div>
      </Modal>
    </>
  );
}

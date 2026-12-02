import type {
  SpeechAudioFormat,
  SpeechModelOption,
  SpeechProviderId,
  SpeechSampleRate,
  SpeechStyleId,
} from './types';

/** 百炼 Qwen-Audio 3.0 TTS Plus。复刻音色绑死这个模型。 */
export const BAILIAN_SPEECH_MODEL_ID = 'qwen-audio-3.0-tts-plus';

export const SPEECH_MODELS: Record<SpeechProviderId, readonly SpeechModelOption[]> = {
  bailian: [{ id: BAILIAN_SPEECH_MODEL_ID, label: 'Qwen-Audio 3.0 TTS Plus' }],
};

export const DEFAULT_SPEECH_PROVIDER: SpeechProviderId = 'bailian';

export const DEFAULT_SPEECH_MODEL_ID = BAILIAN_SPEECH_MODEL_ID;

/** 克隆时对着读的示范文稿，大约十几秒。录制页可以换下一段。 */
export const CLONE_SCRIPTS = [
  '你好，我现在用平时说话的声音读这一段。请保持自然语速，把每个字说清楚。周围尽量安静，不要播放音乐，也不要有别人说话。读完这段，就可以用这个声音来说新的内容。',
  '欢迎体验声音克隆。请用平稳的语气把这句话读完，吐字清楚，不要刻意压低或抬高声音。读的时候看着文稿，中间可以自然换气，保持和日常说话一样的语调。',
  '这段话用来采集你的声音。请在安静的房间里朗读，语速和日常聊天一样。每个字都说完整，不要漏字，也不要加口头语。读完就可以用这个声音来说新的内容。',
] as const;

/** 试听时合成的短句。 */
export const PREVIEW_TEXT = '今天天气很好，适合用这个声音读一段话。';

export const VOICE_NAME_PREFIX = '音色';

export const SAMPLE_MAX_BYTES = 10 * 1024 * 1024;

export const SAMPLE_MAX_SECONDS = 60;

export const DEFAULT_SPEECH_RATE = 1;

/** 接口音量。50 是原音色；界面减掉 50，以 0 为原点向左减小、向右增大。 */
export const DEFAULT_SPEECH_VOLUME = 50;

/** 语速下限、上限。表单、写回节点和保存校验共用。 */
export const SPEECH_RATE_MIN = 0.5;

export const SPEECH_RATE_MAX = 2;

/** 语速步进。滑块、读数和写回都精确到两位小数。 */
export const SPEECH_RATE_STEP = 0.01;

/** 音量下限、上限。表单、写回节点和保存校验共用。 */
export const SPEECH_VOLUME_MIN = 0;

export const SPEECH_VOLUME_MAX = 100;

/** 音调，单位是半音。接口 pitch 的 0.5–2 正好对应 -12–12。 */
export const SPEECH_PITCH_MIN = -12;

export const SPEECH_PITCH_MAX = 12;

export const DEFAULT_SPEECH_PITCH = 0;

export const SPEECH_STYLES = [
  { id: 'default', label: '默认', instruction: '' },
  { id: 'gentle', label: '温柔', instruction: '用温柔的语气朗读' },
  { id: 'steady', label: '沉稳', instruction: '用沉稳的语气朗读' },
  { id: 'lively', label: '活泼', instruction: '用活泼的语气朗读' },
  { id: 'announce', label: '播报', instruction: '用播报的语气朗读' },
  {
    id: 'confide',
    label: '倾诉',
    instruction: '用私下倾诉的语气朗读，语速偏慢，像对信任的人说话，带一点犹豫和停顿，不要播音腔',
  },
  {
    id: 'narrative',
    label: '叙事',
    instruction: '用讲故事的叙事语气朗读，节奏稳、层次清楚，情绪克制，不要夸张表演',
  },
  {
    id: 'sincere',
    label: '真诚',
    instruction: '用真诚直白的语气朗读，认真、不油滑，把句子说清楚，带一点分量感',
  },
  {
    id: 'melancholy',
    label: '感伤',
    instruction: '用感伤、低回的语气朗读，略慢，情绪内敛，不要哭腔，也不要过于明亮',
  },
] as const satisfies readonly { id: SpeechStyleId; label: string; instruction: string }[];

export const SPEECH_STYLE_IDS = [
  'default',
  'gentle',
  'steady',
  'lively',
  'announce',
  'confide',
  'narrative',
  'sincere',
  'melancholy',
] as const satisfies readonly SpeechStyleId[];

export const DEFAULT_SPEECH_STYLE: SpeechStyleId = 'default';

export const DEFAULT_SPEECH_BASS_BOOST = true;

export const SPEECH_AUDIO_FORMATS = ['mp3', 'wav'] as const satisfies readonly SpeechAudioFormat[];

/** 默认 WAV。这是接口里浏览器和抖音都能直接当音频文件用的无损格式。 */
export const DEFAULT_SPEECH_AUDIO_FORMAT: SpeechAudioFormat = 'wav';

export const SPEECH_SAMPLE_RATES = [
  8000, 16000, 22050, 24000, 44100,
] as const satisfies readonly SpeechSampleRate[];

export const DEFAULT_SPEECH_SAMPLE_RATE: SpeechSampleRate = 44100;

export const VOICE_NAME_CONFLICT_MESSAGE = '名称已存在';

export const VOICE_NAME_REQUIRED_MESSAGE = '请填写名称';

export const VOICE_NOT_FOUND_MESSAGE = '音色不存在';

export const SAMPLE_TOO_LARGE_MESSAGE = '音频不能超过 10MB';

export const SAMPLE_TOO_LONG_MESSAGE = '音频请控制在 60 秒以内';

export const SAMPLE_UNREADABLE_MESSAGE = '无法读取这段音频';

export const SAMPLE_RATE_MESSAGE = '采样率不能低于 16 kHz';

export const SPEECH_UPSTREAM_MESSAGE = '语音服务暂不可用，请稍后重试';

export const SPEECH_RATE_LIMIT_MESSAGE = '语音请求过于频繁，请稍后再试';

export const VOICE_MISSING_MESSAGE = '音色已删除，请重新选择';

export const SAMPLE_TYPE_MESSAGE = '请上传 WAV、MP3 或 M4A';

export const SAMPLE_REQUIRED_MESSAGE = '请先录音或上传音频';

export const CLONE_HINT = '请使用本人或已授权的录音。音色保存在供应商账号上，并绑定当前模型。';

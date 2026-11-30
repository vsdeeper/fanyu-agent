import type {
  SpeechAudioFormat,
  SpeechProviderId,
  SpeechSampleRate,
  SpeechStyleId,
} from '@/app/api/voices/_shared/types';
import type { ChatProviderId } from '@/lib/model/types';

/** 节点种类：开始、大模型、条件、确认、声音朗读、结束。 */
export type WorkflowNodeKind = 'start' | 'llm' | 'condition' | 'confirm' | 'voiceRead' | 'end';

/** 确认方式：从列表里选一项，或确认整段正文。 */
export type ConfirmMode = 'choice' | 'text';

/** 条件比较：等于、包含、为空、不为空。 */
export type ConditionOperator = 'eq' | 'contains' | 'empty' | 'notEmpty';

/** 开始节点的一项输入。 */
export type StartVariable = {
  /** 技术标识，运行传值、模板占位都用它。 */
  key: string;
  /** 给人看的变量名，必填非空。 */
  name: string;
  required: boolean;
};

export type StartNodeData = {
  kind: 'start';
  title: string;
  variables: StartVariable[];
};

/** 大模型节点。密钥不在这里，运行时从全局供应商配置读取。 */
export type LlmNodeData = {
  kind: 'llm';
  title: string;
  provider: ChatProviderId;
  modelId: string;
  systemPrompt: string;
  userPrompt: string;
  /** 允许把本次已获得的城市带进该节点。没有城市时不生效。 */
  useLocation: boolean;
  /** 允许该节点联网搜索。 */
  webSearch: boolean;
  /** 是否在查看节点内容时展示字数统计。 */
  wordCount: boolean;
};

/** 条件的一条分支，对应一条出边的 sourceHandle。 */
export type ConditionCase = {
  id: string;
  sourceNodeId: string;
  sourceField: string;
  operator: ConditionOperator;
  value: string;
};

export type ConditionNodeData = {
  kind: 'condition';
  title: string;
  cases: ConditionCase[];
};

/**
 * 确认节点。不调用模型。
 * choice 从上游正文的 options 里选一项；text 确认整段正文。
 */
export type ConfirmNodeData = {
  kind: 'confirm';
  title: string;
  mode: ConfirmMode;
};

/** 结束节点要展示的一个上游字段。 */
export type EndOutput = {
  name: string;
  sourceNodeId: string;
  sourceField: string;
};

export type EndNodeData = {
  kind: 'end';
  title: string;
  outputs: EndOutput[];
};

/** 声音朗读。复刻在配置弹框里完成，节点只记下选中的音色。 */
export type VoiceReadNodeData = {
  kind: 'voiceRead';
  title: string;
  provider: SpeechProviderId;
  modelId: string;
  /** 全局音色库里的供应商音色 ID。空字符串表示还没选。 */
  voiceId: string;
  userPrompt: string;
  /** 语速。范围见 SPEECH_RATE_MIN、SPEECH_RATE_MAX。 */
  rate: number;
  /** 音量。范围见 SPEECH_VOLUME_MIN、SPEECH_VOLUME_MAX。 */
  volume: number;
  /** 音调，半音。范围见 SPEECH_PITCH_MIN、SPEECH_PITCH_MAX。0 是原调。 */
  pitch: number;
  /** 风格。default 不传合成指令。 */
  style: SpeechStyleId;
  /** 合成后是否对 WAV 做低架提升。输出不是 WAV 时忽略。 */
  bassBoost: boolean;
  /** 输出文件格式。 */
  format: SpeechAudioFormat;
  /** 输出采样率。 */
  sampleRate: SpeechSampleRate;
};

export type WorkflowNodeData =
  | StartNodeData
  | LlmNodeData
  | ConditionNodeData
  | ConfirmNodeData
  | VoiceReadNodeData
  | EndNodeData;

export type WorkflowNode = {
  id: string;
  type: 'workflow';
  position: { x: number; y: number };
  data: WorkflowNodeData;
  /** 是否选中。缺省是未选中，旧图不用迁移。 */
  selected?: boolean;
};

export type WorkflowEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
};

export type WorkflowViewport = {
  x: number;
  y: number;
  zoom: number;
};

/** 画布排布方向。缺省是横向，旧图不用迁移。 */
export type WorkflowDirection = 'horizontal' | 'vertical';

/** 设计器右栏当前页。 */
export type WorkflowPanel = 'config' | 'run';

export type WorkflowGraph = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  viewport?: WorkflowViewport;
  direction?: WorkflowDirection;
  /** 画布是否可编辑。false 为锁定。缺省是可编辑，旧图不用迁移。 */
  interactive?: boolean;
  /** 右栏停在配置还是运行。没选过不写，避免暂停时临时打开运行被当成修改。 */
  panel?: WorkflowPanel;
};

export type WorkflowListItem = {
  id: string;
  name: string;
  updatedAt: string;
  /** 仍有 AI 工作室绑着这条工作流。 */
  bound: boolean;
};

export type WorkflowDetail = {
  id: string;
  name: string;
  graph: WorkflowGraph;
  createdAt: string;
  updatedAt: string;
  /** 仍有 AI 工作室绑着这条工作流。 */
  bound: boolean;
};

/**
 * 大模型节点联网搜索的参考来源（查看弹窗展示用）。
 * 检索数据不含事实/观点等分类，故不设 kind；摘要或日期缺失时对应片段不渲染。
 */
export type WorkflowSource = {
  title: string;
  url: string;
  /** 内容摘要，来自搜索结果 snippet。 */
  blurb?: string;
  /** 来源发布日期。 */
  publishedAt?: string;
};

/** 运行时每个节点的字符串输出。大模型固定用 text 字段。 */
export type NodeOutputMap = Record<string, Record<string, string>>;

/**
 * 打开设计器时带回的最近一次运行。
 * 不含被新运行顶掉的暂停记录。paused 与运行中的暂停事件同形，runId 用本对象的 id。
 */
export type WorkflowRunView = {
  id: string;
  status: 'paused' | 'done' | 'failed';
  inputs: Record<string, string>;
  nodeOutputs: NodeOutputMap;
  paused: {
    nodeId: string;
    mode: ConfirmMode;
    preview: string;
    choices: { id: string; title: string; summary: string; detail: string }[];
  } | null;
};

import type { ConditionOperator } from './types';

export const WORKFLOW_NODE_TYPE = 'workflow' as const;

export const LLM_OUTPUT_FIELD = 'text';

/** 声音朗读合成出的本地音频地址。 */
export const VOICE_READ_AUDIO_FIELD = 'url';

/** 声音朗读实际使用的音色 ID。 */
export const VOICE_READ_VOICE_FIELD = 'voiceId';

export const VOICE_READ_AUDIO_LABEL = '音频';

export const VOICE_READ_VOICE_LABEL = '音色';

/** 选项 JSON 只留给确认卡解析，不进正文，也不传给下游模型。 */
export const WORKFLOW_CHOICES_SOURCE_FIELD = 'optionsJson';

/** 系统提示里出现这句话时，正文结束后另取结构化选项，不从正文里抢救 JSON。 */
export const WORKFLOW_CHOICES_TRIGGER = 'options 给出';

/** 参考来源 JSON 只供查看弹窗解析，不进正文，也不传给下游模型。 */
export const WORKFLOW_SOURCES_FIELD = 'sourcesJson';

/** 条件节点未命中任何分支时的出边。 */
export const ELSE_HANDLE = 'else';

export const DEFAULT_WORKFLOW_NAME = '未命名工作流';

export const WORKFLOW_NAME_MAX = 40;

export const VARIABLE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,31}$/;

export const VARIABLE_KEY_INVALID_MESSAGE = '字母或下划线开头';

export const VARIABLE_NAME_REQUIRED_MESSAGE = '请填写变量名';

/** 新建开始变量的展示名。key 仍是技术标识，节点摘要和提示词占位用这个名字。 */
export const DEFAULT_START_VARIABLE_NAME = '提示词';

/** 结束节点新建一组输出时的输出名。 */
export const DEFAULT_END_OUTPUT_NAME = '成果';

export const DUPLICATE_VARIABLE_KEY_MESSAGE = '变量 Key 不能重复';

export const CONDITION_OPERATORS: readonly ConditionOperator[] = [
  'eq',
  'contains',
  'empty',
  'notEmpty',
];

export const GRAPH_INVALID_MESSAGE = '流程图无效';
export const GRAPH_CYCLE_MESSAGE = '流程图有环';
export const GRAPH_START_MESSAGE = '流程需要且只能有一个开始节点';
export const GRAPH_END_MESSAGE = '流程需要且只能有一个结束节点';
export const GRAPH_NAME_MESSAGE = '请填写名称';
export const GRAPH_NAME_TOO_LONG_MESSAGE = '名称不能超过 40 个字';

export const END_NOT_REACHED_MESSAGE = '流程没有到达结束节点';
export const RUN_STUCK_MESSAGE = '流程无法继续执行';
export const EMPTY_USER_PROMPT_MESSAGE = '请填写用户提示词';
export const EMPTY_SPEECH_TEXT_MESSAGE = '请填写朗读文字';
export const EMPTY_VOICE_MESSAGE = '请选择音色';
export const EMPTY_MODEL_MESSAGE = '请填写模型';
export const EMPTY_OUTPUT_NAME_MESSAGE = '请填写输出名';
export const DUPLICATE_OUTPUT_NAME_MESSAGE = '输出名不能重复';
export const MISSING_CREDENTIAL_MESSAGE = '请先在右上角的应用配置里填写该供应商的密钥';
export const MODEL_FAILED_MESSAGE = '模型调用失败，请稍后重试';
export const SERVICE_UNAVAILABLE_MESSAGE = '服务暂时不可用，请稍后重试';
export const WORKFLOW_NOT_FOUND_MESSAGE = '工作流不存在';
export const RUN_NOT_FOUND_MESSAGE = '运行记录不存在';
export const RUN_NOT_PAUSED_MESSAGE = '这次运行已经结束';
export const CONFIRM_NODE_CHANGED_MESSAGE = '确认节点已变化，请重新运行';
export const CONFIRM_NO_CHOICES_MESSAGE = '没有可选项，请调整提示词后重新运行';
export const CONFIRM_CHOICE_REQUIRED_MESSAGE = '请选择一项后再继续';
export const CONFIRM_TEXT_REQUIRED_MESSAGE = '请填写确认内容';
export const WORKFLOW_NAME_CONFLICT_MESSAGE = '名称已存在';
export const WORKFLOW_BOUND_MESSAGE = '该工作流已被 AI 工作室绑定，解除绑定后才能修改';
export const WORKFLOW_SAVE_FAILED_MESSAGE = '保存失败，请稍后重试';

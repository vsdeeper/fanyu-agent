import type {
  ConditionNodeData,
  ConditionOperator,
  EndNodeData,
  LlmNodeData,
  StartNodeData,
  StartVariable,
} from '@/app/api/workflow/_shared/types';

/** 上游字段在表单里收成一个值，写回节点时再拆开。 */
export type FieldRefValue = {
  sourceNodeId: string;
  sourceField: string;
};

export type StartFormValues = {
  title: string;
  variables: StartVariable[];
};

export type LlmFormValues = Omit<LlmNodeData, 'kind'>;

export type ConditionFormCase = {
  id: string;
  source: FieldRefValue;
  operator: ConditionOperator;
  value: string;
};

export type ConditionFormValues = {
  title: string;
  cases: ConditionFormCase[];
};

export type EndFormOutput = {
  name: string;
  source: FieldRefValue;
};

export type EndFormValues = {
  title: string;
  outputs: EndFormOutput[];
};

/** 新分支的出线点编号，和画布 sourceHandle 对应。 */
export function newCaseId(): string {
  const rand = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;
  return `case_${rand.replace(/-/g, '').slice(0, 8)}`;
}

/**
 * 在提示词末尾另起一行插入预设或变量。
 * 分段后模型更容易看出占位和正文的边界。空正文直接插入，已换行则不再多空一行。
 */
export function appendPrompt(current: string, token: string): string {
  const base = current.replace(/\s+$/, '');
  if (!base) return token;
  return `${base}\n${token}`;
}

/** 开始节点表单初始值。 */
export function toStartForm(data: StartNodeData): StartFormValues {
  return { title: data.title, variables: data.variables };
}

/** 把开始节点表单写回节点。列表还没进表单时保留原变量。 */
export function fromStartForm(
  values: Partial<StartFormValues>,
  current: StartNodeData,
): StartNodeData {
  return {
    kind: 'start',
    title: values.title ?? current.title,
    variables: (values.variables ?? current.variables).map((item) => ({
      key: item?.key ?? '',
      name: item?.name ?? '',
      required: Boolean(item?.required),
    })),
  };
}

/** 大模型节点表单初始值。 */
export function toLlmForm(data: LlmNodeData): LlmFormValues {
  return {
    title: data.title,
    provider: data.provider,
    modelId: data.modelId,
    systemPrompt: data.systemPrompt,
    userPrompt: data.userPrompt,
    useLocation: data.useLocation,
    webSearch: data.webSearch,
  };
}

/** 把大模型表单写回节点。未出现的字段保留原值，避免一次局部变更清掉开关。 */
export function fromLlmForm(values: Partial<LlmFormValues>, current: LlmNodeData): LlmNodeData {
  return {
    kind: 'llm',
    title: values.title ?? current.title,
    provider: values.provider ?? current.provider,
    modelId: values.modelId ?? current.modelId,
    systemPrompt: values.systemPrompt ?? current.systemPrompt,
    userPrompt: values.userPrompt ?? current.userPrompt,
    useLocation: values.useLocation ?? current.useLocation,
    webSearch: values.webSearch ?? current.webSearch,
  };
}

/** 条件节点表单初始值。来源字段收成一个选择值。 */
export function toConditionForm(data: ConditionNodeData): ConditionFormValues {
  return {
    title: data.title,
    cases: data.cases.map((item) => ({
      id: item.id,
      source: { sourceNodeId: item.sourceNodeId, sourceField: item.sourceField },
      operator: item.operator,
      value: item.value,
    })),
  };
}

/** 把条件表单写回节点。分支编号必须来自表单，不能按行号回退，否则删除后会串线。 */
export function fromConditionForm(
  values: Partial<ConditionFormValues>,
  current: ConditionNodeData,
): ConditionNodeData {
  const cases = values.cases ?? toConditionForm(current).cases;
  return {
    kind: 'condition',
    title: values.title ?? current.title,
    cases: cases.map((item) => ({
      id: item?.id ?? '',
      sourceNodeId: item?.source?.sourceNodeId ?? '',
      sourceField: item?.source?.sourceField ?? '',
      operator: item?.operator ?? 'eq',
      value: item?.value ?? '',
    })),
  };
}

/** 结束节点表单初始值。 */
export function toEndForm(data: EndNodeData): EndFormValues {
  return {
    title: data.title,
    outputs: data.outputs.map((item) => ({
      name: item.name,
      source: { sourceNodeId: item.sourceNodeId, sourceField: item.sourceField },
    })),
  };
}

/** 把结束节点表单写回节点。 */
export function fromEndForm(values: Partial<EndFormValues>, current: EndNodeData): EndNodeData {
  const outputs = values.outputs ?? toEndForm(current).outputs;
  return {
    kind: 'end',
    title: values.title ?? current.title,
    outputs: outputs.map((item) => ({
      name: item?.name ?? '',
      sourceNodeId: item?.source?.sourceNodeId ?? '',
      sourceField: item?.source?.sourceField ?? '',
    })),
  };
}

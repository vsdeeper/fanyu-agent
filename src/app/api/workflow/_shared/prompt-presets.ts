import { DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS } from '@/app/api/studio/_shared/de-ai-flavor';

export type SystemPromptPreset = {
  id: string;
  label: string;
  body: string;
};

/**
 * 大模型系统提示词可插入的预设。
 * 提示词里写 `{{中文名}}`，运行时再换成正文。旧的 `{{id}}` 仍然认得。
 * 反AI味是写作约束；医疗与精修只复述各自已有口径，不带画面或批次规则。
 */
export const SYSTEM_PROMPT_PRESETS: SystemPromptPreset[] = [
  {
    id: 'workflow-options',
    label: '输出可选项',
    body: `正文写完后，末尾只附一个 JSON 代码块，不要在 JSON 外面再解释格式。

\`\`\`json
{
  "options": [
    {
      "id": "1",
      "title": "一句话标题",
      "summary": "供人工确认的摘要，120 字以内",
      "detail": "该项的完整内容，选中后传给下游"
    }
  ]
}
\`\`\`

options 给出 3～5 项，id 用短字符串且不重复。title 是一句可点选的标题。summary 只用于确认卡展示：提炼 2～3 条核心要点并保留关键数字，不超过 120 字，禁止照抄原文整句，也不要写“数据翔实”“逻辑清晰”这类空泛评价。detail 写该项的完整内容，结构按用户要求组织，不要套固定栏目；summary 再短也不能压缩 detail，detail 该写多长写多长。所有字段值里需要引号时，一律用全角中文引号「」或“”，禁止在字符串内写未转义的半角双引号。`,
  },
  {
    id: 'de-ai',
    label: '反AI味',
    body: DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS,
  },
  {
    id: 'medical-compliance',
    label: '反医疗科普违规',
    body: `写医疗科普时只去掉违规表述，其余内容保留。不要把这些规则写进正文。

高风险名称不得出现：急性阑尾炎、阑尾炎、细菌性痢疾、痢疾、腹泻、不孕、阳痿、高血压、鼻塞。删掉该名称，不要换成近义说法（不要把「高血压」写成「血压偏高」）。它只是并列中的一项时，只删这一项；整段只在讲它时，删整段。

不得写疗效承诺：治愈、根治、药到病除、必定有效、马上见效、有效率、百分之百、一按就好、一按即效、不用愁、得以痊愈、按了就能见效、病症必然消失、健脾宁神。不得写「极致」「口眼歪斜」，也不要把「口眼歪斜」改成近义说法。

成品不得保留「健」：例如「健脾和胃」写成「补脾和胃」，「健脾养胃」写成「补脾养胃」；无法改写就删该词，不新增效果。删去「补肾」，不要改成「益肾」「养肾」「温肾」「补益肾」。删去「壮阳气」，不要改成「壮阳」「益阳气」「养阳气」「温阳气」。

「排便畅通」「排便通畅」写成「日常排便规律，身体少负担」。「消水肿」写成「身体感觉轻盈顺畅」。「滋阴养血」写成「助力维持轻盈状态」。「调理肠胃」写成「呵护肠胃」。这四句原样保留，不要再改成近义功效。

不得写诊断宣称：可诊断、诊断为、确诊，以及「测几次即可诊断」。删去「治」「主治」「医治」「诊疗」「诊治」。

不要把操作和疗效连在一起，例如「按摩某穴能……」「可改善……」「有助于……」「从而……」「起到……作用」「达到……效果」。不要用命令、劝导或针对个人的口吻。症状名称只作为名称出现，不写判断标准、表现、原因、机制和关联疾病，也不写「描述为」「表现为」「器质性病变」「功能失常」「感染」「肿瘤」「可能与……有关」。

书籍引用里出现上述违规字时，只把那几个字换成「……」，引用的其余文字保留。不要写「仅供了解，非诊疗建议」，也不要另写免责套话。`,
  },
  {
    id: 'product-refine',
    label: '产品精修',
    body: `按产品精修处理当前这张原图。这张原图是唯一产品事实源。生成恰好一张精修图，保持该原图的拍摄角度、构图与产品朝向。不得改成其它角度，不得把多张原图合成一张，不得混合不同 SKU。

产品形状、颜色、比例、结构、材质、纹理和关键识别细节必须与原图一致。按钮、旋钮、开关、接口、指示灯等控制部件的数量、形状、颜色、尺寸和安装位置必须逐一对应原图。只呈现当前视角真实可见的部件，背面或被遮挡的部件不得搬移、复制或补画到其它位置。产品表面已有的 Logo、品牌文字、标签和图案必须原样、清晰、完整保留，禁止删除、改写、替换、模糊或错拼。禁止新增原图不存在的 Logo、文字、标签、功能、配件或结构。原图无法确认的细节不得臆造。

可做的只有：修复瑕疵，优化材质质感、光影、高光、阴影和边缘。背景保持简洁、明亮。与上述保真冲突时，以保真为准。`,
  },
];

const PRESET_TOKEN = /\{\{\s*([^{}\n.]+?)\s*\}\}/g;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findPreset(key: string): SystemPromptPreset | undefined {
  return SYSTEM_PROMPT_PRESETS.find((item) => item.id === key || item.label === key);
}

/** 插入预设时写入提示词的占位，用中文名，形式和变量一样。 */
export function presetToken(id: string): string {
  const preset = findPreset(id);
  return `{{${preset?.label ?? id}}}`;
}

/** 提示词里是否已经有这个预设占位。中文名和旧 id 都算。 */
export function promptHasPreset(text: string, id: string): boolean {
  const preset = findPreset(id);
  const keys = preset ? [preset.id, preset.label] : [id];
  return keys.some((key) => new RegExp(`\\{\\{\\s*${escapeRegExp(key)}\\s*\\}\\}`).test(text));
}

/**
 * 把 `{{预设中文名}}` 换成预设正文。旧的 `{{预设id}}` 同样替换。
 * 不是预设的占位原样留下，节点字段 `{{节点.字段}}` 不在这里处理。
 */
export function expandPromptPresets(template: string): string {
  return template.replace(PRESET_TOKEN, (match, key: string) => {
    return findPreset(key.trim())?.body ?? match;
  });
}

import 'server-only';

import { IMAGE_TEXT_DISCLAIMER } from '@/app/api/studio/image-text/_shared/constants';

import {
  BRAND_LOGO_PROMPT,
  DETAIL_IMAGE_CONTINUITY_PROMPT,
  DETAIL_IMAGE_COPY_TYPOGRAPHY_PROMPT,
  DETAIL_IMAGE_FIDELITY_NO_REFERENCE_PROMPT,
  DETAIL_IMAGE_FRAMING_NO_REFERENCE_PROMPT,
  DETAIL_IMAGE_FRAMING_PROMPT,
  TASK_TYPE_PROMPT_BY_TYPE,
  MAIN_IMAGE_COPY_REFERENCE_PROMPT,
  MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT,
  MAIN_IMAGE_COPY_TYPOGRAPHY_WITH_REFERENCE_PROMPT,
  MAIN_IMAGE_FIDELITY_NO_REFERENCE_PROMPT,
  MARKETING_COPY_TYPOGRAPHY_PROMPT,
  MARKETING_FIDELITY_NO_REFERENCE_PROMPT,
  PRODUCT_FIDELITY_PROMPT_GUARD,
  PRODUCT_PLACEMENT_PROMPT_GUARD,
  PRODUCT_REFINE_FIDELITY_PROMPT_GUARD,
  PRODUCT_SCALE_PROMPT_GUARD,
  THEME_PLAN_TEXTLESS_PROMPT,
  VISUAL_AD_PROMPT_GUARD,
} from './constants';

/**
 * 产品精修出站 prompt：每张原图独立精修一张；以用户要求为主体，并锁定同批背景与产品保真底线。
 * `batchSize` 为本批原图张数。
 */
export function buildProductRefinePrompt(refineRequirement: string, batchSize = 1): string {
  const batchRule =
    batchSize > 1
      ? `本批共 ${batchSize} 张原图，当前参考图只对应其中一张：生成恰好一张精修图，保持该原图的拍摄角度、构图与产品朝向。`
      : '当前参考图就是待精修的原图：生成恰好一张精修图，保持该原图的拍摄角度、构图与产品朝向。';
  return [
    batchRule,
    '【精修要求】',
    refineRequirement.trim(),
    PRODUCT_REFINE_FIDELITY_PROMPT_GUARD,
  ].join('\n');
}

/**
 * 产品多视角出站 prompt：以已选精修标准图锁定同一产品，并按用户要求生成单张视图板。
 */
export function buildProductMultiviewPrompt(multiviewRequirement: string): string {
  return [
    '生成恰好一张电商产品多视角视图板，不要拆成多张图。',
    '已选精修标准图均为同一产品的事实依据：第1张锁定外观、颜色、比例、结构、材质与细节；其余各张补充该产品其它可见角度与细节，不得混合不同 SKU。',
    '【多视角要求】',
    multiviewRequirement.trim(),
    PRODUCT_FIDELITY_PROMPT_GUARD,
  ].join('\n');
}

/**
 * 产品多视角出站 prompt：参考图已是产品精修图，只从同一精修基准生成单张视图板。
 */
export function buildProductViewPrompt(): string {
  return [
    '生成恰好一张电商产品多视角视图板，不要拆成多张图。',
    '参考图均为已精修的同一产品事实依据：第1张锁定外观、颜色、比例、结构、材质与细节；其余各张补充该产品其它可见角度与细节，不得混合不同 SKU。',
    '保持产品外观完全一致，在同一画幅内生成产品正面、侧面、背面、45度、俯视、仰视等多个角度。',
    '使用纯色背景和统一光线，各视角产品比例一致；不要添加无关道具或营销装饰。',
    PRODUCT_FIDELITY_PROMPT_GUARD,
  ].join('\n');
}

/** `buildMainImagePrompt` 入参：尾部可选值同型，一律走具名键，避免位置传错后只静默串值。 */
export type MainImagePromptInput = {
  /** 本张主题卡正文 */
  requirement: string;
  /** 产品精修图张数（不含文案标准参考图与品牌 Logo） */
  productImageCount: number;
  hasCopyReference: boolean;
  hasBrandLogo: boolean;
  productDocumentsText?: string;
  visualMoodSummary?: string;
  /** 缺省视为否 */
  textlessVisual?: boolean;
  /** 缺省视为是 */
  unifyVisualMood?: boolean;
};

type ThemePlanVisualResolved = {
  injectMood: boolean;
  mood: string;
  textlessVisual: boolean;
  unifyVisualMood: boolean;
};

/**
 * 解析气质摘要与两个出图开关；缺省与表单默认一致（统一气质是、无文字否）。
 */
function resolveThemePlanVisual(input: {
  visualMoodSummary?: string;
  textlessVisual?: boolean;
  unifyVisualMood?: boolean;
}): ThemePlanVisualResolved {
  const unifyVisualMood = input.unifyVisualMood !== false;
  const mood = input.visualMoodSummary?.trim() ?? '';
  return {
    unifyVisualMood,
    textlessVisual: input.textlessVisual === true,
    mood,
    injectMood: unifyVisualMood && Boolean(mood),
  };
}

/**
 * 电商主图出站 prompt：气质摘要定整套氛围（可关），本张主题卡定文案与拍法；精修图为产品事实。
 *
 * `productImageCount` / `hasCopyReference` / `hasBrandLogo` 必填：参考图数组顺序为
 * 产品精修图 → 文案标准参考图 → 品牌 Logo，必须按真实张数点名序号，否则默认那句
 * 「其余参考图仅补充同一产品的可见角度」会把后两张图误当成同一产品的另一角度。
 * 产品精修图非必填：`productImageCount === 0` 时没有产品角度可言，产品图那句与产品保真底线都要换成无参考图的说法。
 * 纯视觉无文字时调用方不得再传文案标准参考图，`hasCopyReference` 应为 false。
 */
export function buildMainImagePrompt(input: MainImagePromptInput): string {
  const { productImageCount, hasBrandLogo } = input;
  const visual = resolveThemePlanVisual(input);
  const hasCopyReference = visual.textlessVisual ? false : input.hasCopyReference;
  const productDocsText = input.productDocumentsText?.trim();
  const hasProductReference = productImageCount > 0;
  const productRange =
    productImageCount <= 1 ? '第1个参考图' : `第1至第${productImageCount}个参考图`;
  // 序号按参考图数组的真实位置算，不能用 max(1, P) 兜底：P=0 时文案标准参考图就是第 1 张
  const copyReferenceIndex = productImageCount + 1;
  // Logo 排在文案标准参考图之后
  const logoReferenceIndex = copyReferenceIndex + (hasCopyReference ? 1 : 0);
  const productRule = !hasProductReference
    ? '本张没有产品精修图参考：产品本体按【本张主题卡】与【产品资料】的描述呈现，不得臆造品牌、规格、结构或资料未提及的细节。'
    : hasCopyReference || hasBrandLogo
      ? productImageCount <= 1
        ? '第1个参考图=用户上传的产品精修图，定义产品本体；本张只有这一张产品图，没有其它产品角度参考。产品外观、颜色、比例、结构、材质与细节如下方产品保真底线为准。'
        : `${productRange}=用户上传的产品精修图，定义产品本体；该范围内的图都属于同一产品，仅补充其可见角度与细节，不得混合不同 SKU。产品外观、颜色、比例、结构、材质与细节如下方产品保真底线为准。`
      : '第1个参考图=用户上传的产品精修图，定义产品本体；其余参考图仅补充同一产品的可见角度与细节，不得混合不同 SKU。产品外观、颜色、比例、结构、材质与细节如下方产品保真底线为准。';
  const referenceRules = [
    productRule,
    ...(hasCopyReference
      ? [
          `第${copyReferenceIndex}个参考图（即【文案标准参考图】）=已生成并被用户点选的主图成品，只作画面文案的字体与文案配色标准，不作任何画面内容依据。`,
          MAIN_IMAGE_COPY_REFERENCE_PROMPT,
        ]
      : []),
    ...(hasBrandLogo
      ? [
          `第${logoReferenceIndex}个参考图（即【品牌 Logo】）=用户上传的品牌 Logo 原图，是画面中品牌标识的呈现依据。`,
          BRAND_LOGO_PROMPT,
        ]
      : []),
  ];
  return [
    '生成恰好一张电商主图，不要输出说明、草图或多方案拼图。',
    ...referenceRules,
    '产品底座必须贴实支撑面：四边接触、接触阴影贴边连续，禁止腾空、半边离地或阴影与底座分离；主图不允许悬浮创意。',
    visual.injectMood
      ? '根据【视觉气质摘要】确定整套配色、光影气质、材质与品牌氛围；本张空间、道具、机位与构图切片以【本张主题卡】的展示重点为准。'
      : visual.unifyVisualMood
        ? '本张空间、道具、机位与构图切片以【本张主题卡】的展示重点为准。'
        : '本张配色、光影与品牌氛围以【本张主题卡】为准，不必与其它张统一视觉气质；本张空间、道具、机位与构图切片以【本张主题卡】的展示重点为准。',
    visual.textlessVisual
      ? THEME_PLAN_TEXTLESS_PROMPT
      : '本张出现的画面文案只来自【本张主题卡】的「画面文案」列表；禁止把展示重点里的拍法说明当文字写进画面。',
    '禁止把空洞白底棚拍或同一套通用生活方式模板当作所有主题的默认背景；套图之间构图与场景须按各自展示重点区分。',
    ...(visual.injectMood ? ['【视觉气质摘要】', visual.mood] : []),
    ...(productDocsText
      ? [
          '【产品资料】',
          productDocsText,
          '品牌、产品名与规格数值等第一手产品事实以【产品资料】为准，缺失时以【本张主题卡】为准。',
        ]
      : []),
    '【本张主题卡】',
    input.requirement.trim(),
    ...(visual.textlessVisual
      ? []
      : [
          hasCopyReference
            ? MAIN_IMAGE_COPY_TYPOGRAPHY_WITH_REFERENCE_PROMPT
            : MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT,
        ]),
    VISUAL_AD_PROMPT_GUARD,
    PRODUCT_SCALE_PROMPT_GUARD,
    PRODUCT_PLACEMENT_PROMPT_GUARD,
    // 无产品参考图时「第1个参考图定义产品本体」无从对位，换成按描述呈现 + 跨张一致的说法
    hasProductReference ? PRODUCT_FIDELITY_PROMPT_GUARD : MAIN_IMAGE_FIDELITY_NO_REFERENCE_PROMPT,
  ].join('\n');
}

/** `buildDetailImagePrompt` 入参：尾部可选值同型，一律走具名键，避免位置传错后只静默串值。 */
export type DetailImagePromptInput = {
  /** 本屏主题卡正文 */
  requirement: string;
  /** 产品精修图张数（不含上一屏与品牌 Logo）；可为 0（非必填，无参考图时降级为文生图） */
  productImageCount: number;
  hasPreviousScreen: boolean;
  hasBrandLogo: boolean;
  productDocumentsText?: string;
  visualMoodSummary?: string;
  textlessVisual?: boolean;
  unifyVisualMood?: boolean;
};

/**
 * 电商详情图出站 prompt：气质摘要定整套氛围（可关），当前屏主题卡定本张内容；精修图为产品事实。
 *
 * `productImageCount` / `hasPreviousScreen` / `hasBrandLogo` 必填：参考图数组顺序为
 * 产品精修图 → 上一屏 → 品牌 Logo，必须按真实张数点名序号，否则「其余精修图仅补充同一产品的其它角度」
 * 会把后两张图误当成同一产品的另一角度或另一屏。
 * 产品精修图非必填：`productImageCount === 0` 时没有产品角度可言，产品图那句、取景句与产品保真底线
 * 都要换成无参考图的说法（否则模型会去对位一张并不存在的第 1 张）。
 */
export function buildDetailImagePrompt(input: DetailImagePromptInput): string {
  const { productImageCount, hasPreviousScreen, hasBrandLogo } = input;
  const visual = resolveThemePlanVisual(input);
  const productDocsText = input.productDocumentsText?.trim();
  const hasProductReference = productImageCount > 0;
  // 取景句与保真底线都由「有没有产品精修图」决定、必须同进同退，故取一次值，
  // 不让两处各写一个基于同一条件的独立三元（漏改一处就会留下与不存在的参考图对位的句子）
  const productReference = hasProductReference
    ? { framing: DETAIL_IMAGE_FRAMING_PROMPT, fidelity: PRODUCT_FIDELITY_PROMPT_GUARD }
    : {
        framing: DETAIL_IMAGE_FRAMING_NO_REFERENCE_PROMPT,
        fidelity: DETAIL_IMAGE_FIDELITY_NO_REFERENCE_PROMPT,
      };
  const productRange =
    productImageCount <= 1 ? '第1个参考图' : `第1至第${productImageCount}个参考图`;
  // 序号按参考图数组的真实位置算，不能用 max(1, P) 兜底：P=0 时上一屏就是第 1 张
  const previousIndex = productImageCount + 1;
  const logoReferenceIndex = previousIndex + (hasPreviousScreen ? 1 : 0);
  const referenceRules = [
    hasProductReference
      ? `${productRange}=用户上传的产品精修图，定义产品本体外观、颜色、材质与结构；不得把精修图的拍摄角度、取景远近或产品占画面大小复制到本屏。其余精修图仅补充同一产品的其它可见角度与细节，供本屏按展示重点选用合适机位，不得混合不同 SKU。产品外观、颜色、结构、材质与细节如下方产品保真底线为准。`
      : '本屏没有产品精修图参考：产品本体按【当前屏主题卡】与【产品资料】的描述呈现，不得臆造品牌、规格、结构或资料未提及的细节。',
    ...(hasPreviousScreen
      ? [
          `第${previousIndex}个参考图=上一屏详情图，只锁定整套详情页的视觉语言，不是当前屏要复制的构图、主题或产品机位。`,
          DETAIL_IMAGE_CONTINUITY_PROMPT,
          '上一屏只作风格参考，画面信息、构图切片、文案以及产品角度/远近/占比必须按【当前屏主题卡】重新设计，禁止复刻上一屏版式、卖点或同一产品机位。',
        ]
      : []),
    ...(hasBrandLogo
      ? [
          `第${logoReferenceIndex}个参考图（即【品牌 Logo】）=用户上传的品牌 Logo 原图，是画面中品牌标识的呈现依据。`,
          BRAND_LOGO_PROMPT,
        ]
      : []),
  ];

  return [
    '生成恰好一张电商详情页当前屏，不要输出说明、草图或多方案拼图。',
    ...referenceRules,
    visual.injectMood
      ? '根据【视觉气质摘要】确定整套配色、光影气质、材质与品牌氛围。'
      : visual.unifyVisualMood
        ? undefined
        : '本屏配色、光影与品牌氛围以【当前屏主题卡】为准，不必与其它屏统一视觉气质。',
    visual.textlessVisual
      ? THEME_PLAN_TEXTLESS_PROMPT
      : '本张画面信息、产品机位（角度/远近/占比）与构图切片只来自【当前屏主题卡】的设计目标与展示重点；若需上字，从设计目标转化短句，禁止照搬展示重点里的拍法说明。',
    ...(visual.injectMood ? ['【视觉气质摘要】', visual.mood] : []),
    ...(productDocsText
      ? [
          '【产品资料】',
          productDocsText,
          '品牌、产品名与规格数值等第一手产品事实以【产品资料】为准，缺失时以【当前屏主题卡】为准。',
        ]
      : []),
    '【当前屏主题卡】',
    input.requirement.trim(),
    productReference.framing,
    ...(visual.textlessVisual ? [] : [DETAIL_IMAGE_COPY_TYPOGRAPHY_PROMPT]),
    VISUAL_AD_PROMPT_GUARD,
    PRODUCT_SCALE_PROMPT_GUARD,
    PRODUCT_PLACEMENT_PROMPT_GUARD,
    productReference.fidelity,
  ]
    .filter((line): line is string => Boolean(line))
    .join('\n');
}

/** `buildVisualPrompt` 入参：尾部可选值同型，一律走具名键，避免位置传错后只静默串值。 */
export type VisualPromptInput = {
  /** 商业分析正文 */
  analysisText: string;
  /** 产品精修图张数（不含品牌 Logo）；可为 0（非必填，无参考图时降级为文生图） */
  productImageCount: number;
  hasBrandLogo: boolean;
};

/**
 * 营销主视觉出站 prompt：商业分析为内容依据，上传的全部产品图为改图参考。
 *
 * `productImageCount` / `hasBrandLogo` 必填：参考图数组顺序为 产品精修图 → 品牌 Logo，
 * 必须按真实张数点名序号，否则默认那句「其余参考图仅补充同一产品的可见角度」会把 Logo 误当成同一产品的另一角度。
 * 产品精修图非必填：`productImageCount === 0` 时没有产品角度可言，产品图那句与产品保真底线都要换成无参考图的说法。
 */
export function buildVisualPrompt(input: VisualPromptInput): string {
  const { productImageCount, hasBrandLogo } = input;
  const hasProductReference = productImageCount > 0;
  const productRange =
    productImageCount <= 1 ? '第1个参考图' : `第1至第${productImageCount}个参考图`;
  // 序号按参考图数组的真实位置算，不能用 max(1, P) 兜底：P=0 时品牌 Logo 就是第 1 张
  const logoReferenceIndex = productImageCount + 1;
  const productRule = !hasProductReference
    ? '本批没有产品精修图参考：产品本体按【商业分析】的描述呈现，不得臆造品牌、规格、结构或资料未提及的细节。'
    : hasBrandLogo
      ? productImageCount <= 1
        ? '第1个参考图=用户上传的产品精修图，定义产品本体；本批只有这一张产品图，没有其它产品角度参考。产品外观、颜色、比例、结构、材质与细节如下方产品保真底线为准。'
        : `${productRange}=用户上传的产品精修图，定义产品本体；该范围内的图都属于同一产品，仅补充其可见角度与细节，不得混合不同 SKU。产品外观、颜色、比例、结构、材质与细节如下方产品保真底线为准。`
      : '第1个参考图=用户上传的产品精修图，定义产品本体；其余参考图仅补充同一产品的可见角度与细节，不得混合不同 SKU。主视觉只输出一张完整广告图。';

  return [
    '生成一张电商营销主视觉图，作为后续所有设计物料的统一视觉标准。',
    productRule,
    ...(hasBrandLogo
      ? [
          `第${logoReferenceIndex}个参考图（即【品牌 Logo】）=用户上传的品牌 Logo 原图，是画面中品牌标识的呈现依据。`,
          BRAND_LOGO_PROMPT,
        ]
      : []),
    '根据商业分析确定整体配色、场景、光影、构图、品牌氛围与视觉风格。',
    '画面突出产品主体，具有商业广告品质；一张图一个主焦点。',
    '【商业分析】',
    input.analysisText.trim(),
    MARKETING_COPY_TYPOGRAPHY_PROMPT,
    PRODUCT_SCALE_PROMPT_GUARD,
    PRODUCT_PLACEMENT_PROMPT_GUARD,
    hasProductReference ? PRODUCT_FIDELITY_PROMPT_GUARD : MARKETING_FIDELITY_NO_REFERENCE_PROMPT,
    VISUAL_AD_PROMPT_GUARD,
  ].join('\n');
}

/** `buildDesignPrompt` 入参：尾部可选值同型，一律走具名键，避免位置传错后只静默串值。 */
export type DesignPromptInput = {
  taskType: string;
  /** 商业分析正文 */
  analysisText: string;
  includeModel: boolean;
  /** 产品精修图张数（不含主视觉、品牌 Logo 与模特图）；可为 0（非必填，无参考图时降级为文生图） */
  productImageCount: number;
  /** 是否点选了营销主视觉作视觉标准；未点选时风格全按商业分析定 */
  hasVisualStandard: boolean;
  hasBrandLogo: boolean;
};

/**
 * 视觉设计出站 prompt：以分析和任务类型定目标，产品标准图定产品，视觉标准（若点选）定风格，可选 Logo 与模特图补品牌标识与人物身份。
 *
 * `productImageCount` / `hasVisualStandard` / `hasBrandLogo` 必填：参考图数组顺序为
 * 产品精修图 → 主视觉 → 品牌 Logo → 模特图（前三段都可缺省），必须按真实张数点名序号，
 * 否则「其余参考图仅补充同一产品的可见角度」会把主视觉、Logo 与模特图一并误当成产品图，
 * 模特那句「第 N 个及之后」也会指到 Logo 上。
 * 产品精修图非必填：`productImageCount === 0` 时第 1 张就是主视觉或 Logo，产品图那句与产品保真底线都要换成无参考图的说法。
 * 视觉标准非必选：`hasVisualStandard === false` 时没有主视觉可延续，配色与光影全按商业分析定。
 */
export function buildDesignPrompt(input: DesignPromptInput): string {
  const { taskType, includeModel, productImageCount, hasVisualStandard, hasBrandLogo } = input;
  const hasProductReference = productImageCount > 0;
  const productRange =
    productImageCount <= 1 ? '第1个参考图' : `第1至第${productImageCount}个参考图`;
  const visualReferenceIndex = productImageCount + 1;
  // Logo 紧随主视觉，模特图排在 Logo 之后：模特那句是「第 N 个及之后」，Logo 若排在其后会被一并算成模特
  const logoReferenceIndex = visualReferenceIndex + (hasVisualStandard ? 1 : 0);
  const modelFromIndex = logoReferenceIndex + (hasBrandLogo ? 1 : 0);
  const referenceRules = [
    hasProductReference
      ? productImageCount <= 1
        ? '第1个参考图=用户上传的产品精修图，定义产品本体；本批只有这一张产品图，没有其它产品角度参考。产品外观、颜色、比例、结构、材质与细节如下方产品保真底线为准。'
        : `${productRange}=用户上传的产品精修图，定义产品本体；该范围内的图都属于同一产品，仅补充其可见角度与细节，不得混合不同 SKU。产品外观、颜色、比例、结构、材质与细节如下方产品保真底线为准。`
      : '本批没有产品精修图参考：产品本体按【商业分析】的描述呈现，不得臆造品牌、规格、结构或资料未提及的细节。',
    ...(hasVisualStandard
      ? [
          `第${visualReferenceIndex}个参考图=已选营销主视觉，用于延续配色、光影、品牌氛围与视觉语言，不要求照搬原构图。`,
        ]
      : [
          '本批没有已选营销主视觉参考：整体配色、光影与品牌氛围按【商业分析】确定，不要照搬任何外部版式。',
        ]),
    ...(hasBrandLogo
      ? [
          `第${logoReferenceIndex}个参考图（即【品牌 Logo】）=用户上传的品牌 Logo 原图，是画面中品牌标识的呈现依据。`,
          BRAND_LOGO_PROMPT,
        ]
      : []),
    ...(includeModel
      ? [
          `第${modelFromIndex}个及之后的参考图=同一位模特的身份与着装参考，必须把该人物融合进成品画面并参与构图，不得省略人物或换成别人。`,
          '锁定性别、五官、脸型、肤色、发型、气质，以及服装款式、颜色、材质与关键服饰细节。',
          '姿势、站位、动作与取景可按当前物料的广告设计需要调整，不必照搬参考图。',
        ]
      : ['未带入模特参考图：除非物料表达确有必要，否则不要凭空加入人物。']),
  ];

  return [
    `生成恰好一张“${taskType}”视觉设计成品，不要输出说明、草图或多方案拼图。`,
    ...(TASK_TYPE_PROMPT_BY_TYPE[taskType] ? [TASK_TYPE_PROMPT_BY_TYPE[taskType]] : []),
    ...(taskType === '营销海报' && includeModel
      ? [
          '上传了模特参考后，该人物必须出现在海报中，与产品、场景、光影和文案自然融为一体；不得只拍产品而把人物裁掉，也不得做成与画面割裂的贴图。',
        ]
      : []),
    ...referenceRules,
    '根据商业分析确定目标人群、卖点优先级、品牌调性、使用场景与信息层级；最终画面须是可直接评审的完整设计成品。',
    MARKETING_COPY_TYPOGRAPHY_PROMPT,
    '【商业分析】',
    input.analysisText.trim(),
    VISUAL_AD_PROMPT_GUARD,
    PRODUCT_SCALE_PROMPT_GUARD,
    PRODUCT_PLACEMENT_PROMPT_GUARD,
    hasProductReference ? PRODUCT_FIDELITY_PROMPT_GUARD : MARKETING_FIDELITY_NO_REFERENCE_PROMPT,
  ].join('\n');
}

/**
 * 独立产品模特 prompt：产品图定品类与整体气质，可选模特图只锁定人物身份。
 */
export function buildProductModelPrompt(
  viewRequirement: string,
  productImageCount: number,
  hasPortrait: boolean,
): string {
  const productRange =
    productImageCount === 1 ? '第1个参考图' : `第1至第${productImageCount}个参考图`;
  const portraitRule = hasPortrait
    ? [
        `第${productImageCount + 1}个及之后的参考图=同一位模特的身份参考照片。`,
        '综合这些照片锁定并补全人物的性别、五官、脸型、肤色、发型与气质；全部视角必须保持同一人物。',
        '模特参考照片仅用于人物身份与外貌，不得沿用其姿态、动作、身体朝向、拍摄角度、取景、服装或构图。',
      ].join('\n')
    : '未提供模特身份参考图：根据产品的目标人群、视觉气质与风格自动匹配中国模特（东亚面孔、自然妆发），全部视角保持同一人物。';

  return [
    '生成恰好一张电商产品模特 lookbook 拼图，不要拆成多张图，不要输出说明。',
    `${productRange}=同一产品的事实参考，用于识别产品品类，并决定模特的视觉、气质、造型、配色、光影与整体风格。`,
    '须先根据产品图判断产品是否属于可穿戴品类，再严格二选一执行：',
    '- 可穿戴品类（服装、鞋帽、箱包、配饰、首饰等）：模特须正确穿戴参考产品，各视角清晰展示穿着效果与版型细节；产品外观、颜色、比例、结构、材质、纹理、Logo 与关键识别细节须忠于参考图。',
    '- 非可穿戴品类（家电、数码、美妆瓶罐、食品等）：画面中不得出现产品本体；模特不得持用、触碰、操作或演示产品，只通过造型、配色、光影与气质呼应产品风格。',
    portraitRule,
    '人物商业级修饰硬约束（与构图硬约束同级）：参考图仅用于锁定可识别的身份特征（性别、五官结构与比例、脸型、发色发长与轮廓、肤色基调整体气质）；最终人物须保留这些可辨特征，但不得复刻参考图这张照片上的模糊、瑕疵、油光、杂发或随意妆造，须按商业电商目录标准做精细化修饰——整体画面清晰锐利，皮肤匀净细腻、去除明显瑕疵与油光，发丝发际整齐，五官轮廓精致，表情自然；人物保持真实可辨识，勿修成失真变形或千篇一律的美颜脸。',
    '整体干净简洁，造型、妆发、场景与画面元素克制；浅灰或白色无缝影棚背景，均匀柔光，模特旁边、身后和手里不得出现无关杂物或道具。',
    '构图硬约束（优先级高于下方补充要求）：只允许单行四栏横向拼图。左侧约占总宽度40%，使用一张从顶部贯通到底部的胸以上正面半身特写；右侧约占总宽度60%，平均切分为三个从顶部贯通到底部的等宽竖栏，从左到右严格依次为正视、侧视、背视全身站姿。',
    '左栏半身特写姿态硬约束（与构图硬约束同级，贯穿四格生成全过程）：人物必须正对镜头、头部端正、双眼平视前方，双肩保持水平且左右对称，躯干保持直立，不得侧身、转体、歪头、仰头、低头或耸肩；采用人眼高度平视机位，正面居中构图，身体中轴线与画面垂直。',
    '人体完整性硬约束：先分别生成四张解剖结构正确、自然完整的人像，再按上述栏位等比缩放拼合；禁止为塞入窄栏而横向压扁、拉伸、扭曲身体。三个全身栏均须完整保留头顶至鞋底并留少量边距，头颈、双肩、躯干、骨盆、双臂、双手、双腿与双脚比例自然、连接正确。',
    '侧视栏必须是自然的90度全身侧面站姿：头、胸腔、骨盆与双脚朝向一致，近侧手臂从肩部到手掌连续可辨并自然下垂，远侧肢体允许符合透视地部分遮挡，但不得缺失、粘连躯干或长出额外肢体。',
    '禁止人体畸形：禁止肢体缺失或重复、额外手脚、断臂、融肢、关节反折、手指异常、肩胯错位、躯干过窄、头身比例异常、悬空脚、人物穿过分隔线或相邻栏人物互相重叠。',
    '禁止任何版式漂移：禁止2×2宫格、上下两排、右侧四宫格、大小图嵌套、错位拼贴、额外第五格或重复视角；四栏等高、分隔线垂直、背景连续统一。',
    '【视角要求】',
    viewRequirement.trim(),
  ].join('\n');
}

/** 长文配图：槽位画面描述 + 可选整套视觉约束，文生图。 */
export function buildLongArticleInlinePrompt(prompt: string, visualStyle?: string): string {
  const lines = [
    '生成恰好一张适合长文的配图，不要输出说明文字。',
    '画面干净、清爽且简洁、高级：构图上乘，留白是有意图的负空间而不是空荡，色彩克制，画面讲究质感与光影层次；信息层级清晰，避免杂乱文字墙；若提示词要求画面内文字，保持可读。',
    '禁止廉价感画风：扁平矢量插画、细描边涂鸦、简笔画、PPT 与素材库风的扁平小人、卡通表情风；简洁不等于简陋，不得用无细节色块与空画面充数。',
    '用摄影质感时须是布光讲究、背景干净、设计过的商业质感：禁止纪实、新闻、抓拍、生活随拍那种随手一拍的味道。',
    '若画面有人物：以中国人为主（东亚面孔、自然妆发与着装、中国大陆生活语境）；同一套配图人物形象须统一，禁止中西面孔或国内外气质混用。',
    '人物一律按虚构、非特指的普通人处理：禁止出现可辨识的真实人物或公众人物形象，禁止暴露、性化着装与政治、宗教、民族、军警等敏感身份符号。',
    '画面不得出现清晰可辨的人物面容：优先不出现人物；确需人物时用背影、侧影、剪影、远景、身体局部（手、肩、器物）或虚化、遮挡处理，禁止正面或半侧面的清晰面部特写、证件照式构图与五官可辨的肖像。',
  ];
  const style = visualStyle?.trim();
  if (style) {
    lines.push(
      '【整套配图视觉约束】以下对本张强制生效，不得改用其它媒介、画风、光影气质或人物外貌设定：',
      style,
      '【本张画面】只描述本张主体、构图与情节；媒介、画风、色调、光影与人物形象须服从上方整套约束。',
    );
  } else {
    lines.push('【配图要求】');
  }
  lines.push(prompt.trim());
  return lines.join('\n');
}

/**
 * 图文配图：按图文卡片内容出一张图。
 * 不预设媒介或色调；有视觉参考时对齐画风、配色、字体与排版风格。
 * 正文一律作事实与文案来源：允许取舍精简上屏，禁止全文塞进画面；有「我的要求」时再按其优先筛选（仍低于科普口径）。
 * 主标题与画面可读文字必须以正文为准，禁止沿用视觉参考图上的标题/文案（GPT Image 等易复刻参考字）。
 * Markdown `#` / `##` 等是结构标记，禁止画进画面（否则标题前会出现字面量 `#`）。
 * 穴位标记只在正文确属穴位、按摩或疾病时注入，避免饮食等选题被示例穴名带进画面。
 * 免责句只在 includeDisclaimer 为开时注入；关闭时提示词不提该句，避免被画进画面。缺省开启。
 */
export function buildImageTextPrompt(
  prompt: string,
  refs?: {
    hasStyleReference?: boolean;
    characterRequirement?: string;
    /** 缺省 true。关闭时不注入免责句。 */
    includeDisclaimer?: boolean;
  },
): string {
  const requirement = refs?.characterRequirement?.trim();
  // 饮食、食谱若始终带上穴位约束，出图会凭空画出取穴图。
  const wellness = needsWellnessImageGuard(`${prompt}\n${requirement ?? ''}`);
  const includeDisclaimer = refs?.includeDisclaimer !== false;
  const lines = ['生成恰好一张图文卡片成品图，不要输出说明文字。'];

  if (wellness) {
    // 手形优先、短硬：放在最前；构图先降难度。配穴只留文字，避免模型把每个穴名画成错位人体图。
    lines.push(
      '若画面含手：优先单手特写；穴位标记只标标题本穴，只用一个小而干净的圆点加穴名，不要方框、光晕、多层圆环，也不要套用经络装饰线上的大光点。避免双手交叠、互握、互掐或手指缠绕。',
      '手形硬约束：每只手恰好 1 拇指 + 4 指共 5 指；指长比例自然（食指略短于中指），禁止多指、少指、融指、乱线手指、单指拉长或畸形。',
      '穴位标记硬约束：全图只标标题那一个穴位（主图一处；局部特写仅在版面剩余空间充裕时可选，且须为同一穴、最多一张；空间不足或主图已够清晰则不要加）。配穴、配伍、其他相关穴位只写穴名文字名单（禁止旁注病名），禁止再画头面、颈项、背部、足部或其他肢体的取穴示意图，禁止给这些配穴打点或拉指向该配穴的标注线。这条只约束配穴，不要因此删掉经络装饰线：不指向配穴、不标其他穴名的曲线或光点连线要保留。装饰线上的光点只留在那条线上，不要画到人体的穴位标记上。',
    );
  } else {
    lines.push('按正文主题出图，不要改成穴位、按摩或疾病科普。');
  }

  lines.push(
    '画面须为完整卡片：留足边距、少字清晰；禁止贴边排满与手机/App 外框截图效果。',
    // GPT Image 等易把 `# 标题` 中的 `#` 原样画进画面，须显式禁止。示例不用具体穴名，否则会被画进非穴位选题。
    'Markdown 硬约束：正文里的 `#`、`##`、`>`、`-`、`*` 等仅为结构标记，禁止出现在画面任何可读文字中；主标题只取 `#` 后的文字（例如 `# 主题标题` → 画面写「主题标题」）。',
    // 摘要行已在客户端剥离；仍显式禁止，避免模型自造副标题条或把拼音注音画进各级标题。
    '标题硬约束：画面所有标题（主标题与小节标题）都不要带拼音或注音（不要括号内 rǔ zhōng 一类）；不要另画副标题条或内容摘要条，标题下直接接要点。',
  );
  if (includeDisclaimer) {
    lines.push(
      `免责声明硬约束：画面须含小字「${IMAGE_TEXT_DISCLAIMER}」（角落或文末，不抢主标题）。正文没有这句也要补上。本条高于用户额外要求与正文。`,
    );
  }

  // 与图文正文同一口径：始终生效；免责句不在本段，只随开关注入。
  lines.push(
    '科普口径硬约束：全文生效。避免形成面向读者的诊疗建议，优先中性转述而非删除一般内容。归因放在小节标题一次即可，条目直接写事实：疾病、症状或身体不适用「相关记载」类标题下列名称，条目勿反复写「相关记载涉及 / 还涉及」；传统功用用「传统资料」类标题下直接列功用词，勿每条套「传统资料中有……相关表述」；取穴、按揉与配穴直接写手法、力度、时间、步骤或「症状：穴名」搭配，禁止「常见介绍中会提到」「以下搭配」等归因/过渡导语。画面不得使用「按摩/按揉某穴能……」「可改善……」「有助于……」「从而……」「起到……作用」「达到……效果」等结果性句式把操作与疗效相连，也不要使用命令、劝导或针对个人的口吻。只转换表达方式，不新增效果；无法中性改写时删除对应句段。症状名称最小化：月经不调等症状名称只允许作为独立名称出现，例如在「相关记载」下只列「月经不调」；无对应小节、须写成单句时用「相关记载：月经不调」，不要叠套「相关记载涉及」。画面禁止展示症状的判断标准、具体表现、形成原因、病理机制、关联疾病及疾病清单；禁止「描述为」「表现为」「器质性病变」「功能失常」「感染」「肿瘤」「可能与……有关」等诊断分析语义。正文存在此类展开时，只保留症状名称列表或「相关记载：【症状名称】」，不得补充近义表述。主标题以正文 `#` 为准。画面禁止出现以下高风险疾病、症状或生殖健康名称：急性阑尾炎、阑尾炎、细菌性痢疾、痢疾、腹泻、不孕、阳痿、高血压；正文含这些名称时，删除名称所在的整条列表项或整个小节，不要换成近义名称（例如不要把「高血压」写成「血压偏高」），也不要保留对应的配穴、按压顺序或操作步骤。禁止疗效承诺：治愈、根治、药到病除、必定有效、马上见效、有效率、百分之百、一按就好、一按即效、不用愁、得以痊愈、按了就能见效、病症必然消失、健脾宁神。禁用词：极致，画面文字不得保留。画面文字含「健」字须转换，不得保留「健」：例如「健脾和胃」写成「补脾和胃」，「健脾养胃」写成「补脾养胃」；其它含「健」的功用、标题或句子同样改成不含「健」的同义说法，只转换表达、不新增效果，无法改写时删去该词。「补肾」为违规表述，画面文字任何位置都不得保留「补肾」：能拆开的功用去掉「补肾」后保留其余，例如「调肝补肾」写成「调肝」；整条只剩「补肾」或无法拆开时，删除该词或所在条目。不要改写成「益肾」「养肾」「温肾」「补益肾」等近义功效。书籍引用（书名、篇名，或「出自《…》」所引原文）里出现本条任一违规点时，不要改写、不要换成日常感受或同义说法，只把违规的那几个字换成「……」，引用的其余文字保留，并原样留在画面上。不在书籍引用中时：「排便畅通」「排便通畅」写成「日常排便规律，身体少负担」；「消水肿」写成「身体感觉轻盈顺畅」；「滋阴养血」写成「助力维持轻盈状态」；「调理肠胃」写成「呵护肠胃」。这四处替换结果必须原样留在画面上，不要因为含「助力」再删掉，也不要把「呵护肠胃」再改成别的说法。禁止诊断宣称：可诊断、诊断为、确诊，以及「测几次即可诊断」。画面文字去掉「治」「主治」「医治」「诊疗」「诊治」。本条高于用户额外要求与正文，冲突时先中性改写，无法改写再删除。',
  );

  if (requirement) {
    lines.push(
      '【我的要求】优先于正文与视觉参考（仍低于上方科普口径硬约束）；下列原文必须逐条落实：',
      requirement,
      '姿态硬约束：写明的姿态与动作必须改到位，禁止照搬视觉参考图姿态。',
    );
    // 仅当用户写到方向/掌心时再注入细则，避免无姿态任务被长释义抢权重。
    if (needsPoseDetail(requirement)) {
      lines.push(
        '手臂方向：若写「向左伸 / 向右伸」，默认按画面左右（镜头所见），除非原文写明人物自身左右；须保持前臂大致水平侧伸。',
        '手心朝向：若写「掌心向前 / 朝向镜头」等，仅旋转前臂使掌心朝向镜头；禁止竖掌「停车」手势、掌心朝天或只露手背。',
      );
    }
    lines.push('写明须保留的板块与版式密度必须落实；未写明则仍克制，勿扩成信息墙。');
  }

  if (refs?.hasStyleReference) {
    lines.push(
      '第1个参考图=【视觉参考图】：画风硬对齐（媒介、底色、配色、字体、装饰），禁止另起一套色调或媒介。',
      '参考图里的经络装饰线（曲线、光点连线）属于装饰，必须按参考保留，不要当成取穴标注线去掉。',
      '参考图里的局部特写框不是必仿元素，仅在本张版面剩余空间充裕时可选保留。',
      '【视觉参考图】只借画风与人物外貌；禁止照搬参考图姿态、标题与原文案。',
      '人物外貌：主要用于锁定身份、五官、发型、体型、着装气质；若参考为多人分栏，人数与性别一致并全部出镜，肢体各自独立、勿克隆同一只手。',
      '文案硬约束：画面可读中文必须来自【本张画面 / 图文内容】；主标题取正文 `#` 后的文字（不含 `#`）；禁止复刻参考图文案与标注落点。',
    );
  }

  if (requirement) {
    lines.push(
      '【本张画面 / 图文内容】为文案与事实来源（知识库），非必须全文上屏；主标题取正文 `#` 后的文字（不含 `#`），其余按【我的要求】提炼。',
      prompt.trim(),
    );
  } else if (refs?.hasStyleReference) {
    lines.push(
      '【本张画面 / 图文内容】为文案与事实来源，非必须全文上屏：主标题取正文 `#` 后的文字（不含 `#`），其余取舍精简（通常再保留 1～3 个要点）；画风锁死在【视觉参考图】。',
      prompt.trim(),
    );
  } else {
    lines.push(
      '【本张画面 / 图文内容】为文案与事实来源，非必须全文上屏：主标题取正文 `#` 后的文字（不含 `#`），其余取舍精简（通常再保留 1～3 个要点）。',
      prompt.trim(),
    );
  }
  return lines.join('\n');
}

/** 「我的要求」是否触及手臂方向 / 掌心朝向，需注入姿态细则。 */
function needsPoseDetail(requirement: string): boolean {
  return /向左|向右|手臂|掌心|手心|朝向镜头|面向观众|手背|侧伸/.test(requirement);
}

/**
 * 正文或「我的要求」是否在讲穴位、按摩或疾病。
 * 饮食、食谱、食养方不命中；命中后才注入穴位标记。免责句另由开关控制。
 */
function needsWellnessImageGuard(text: string): boolean {
  const stripped = text.replaceAll(IMAGE_TEXT_DISCLAIMER, '');
  return /穴位|经络|取穴|配穴|配伍穴|本穴|穴名|按摩|艾灸|推拿|归经|经脉|症状|疾病|主治|鼻炎|面瘫|面神经|鼻出血|鼻衄|口歪|胆道蛔虫|肩周炎|荨麻疹|中风|偏瘫|高血压|高血糖|高血脂|糖尿病|甲状腺|流行性感冒|流感|肠炎|气喘|哮喘|喘促/.test(
    stripped,
  );
}

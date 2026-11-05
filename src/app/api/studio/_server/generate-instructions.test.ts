import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { ECOMMERCE_TASK_TYPES } from '@/app/api/studio/ecommerce/_shared/task-constants';
import {
  BRAND_LOGO_PROMPT,
  DETAIL_IMAGE_CONTINUITY_PROMPT,
  DETAIL_IMAGE_FIDELITY_NO_REFERENCE_PROMPT,
  DETAIL_IMAGE_FRAMING_NO_REFERENCE_PROMPT,
  MAIN_IMAGE_COPY_REFERENCE_PROMPT,
  MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT,
  MAIN_IMAGE_COPY_TYPOGRAPHY_WITH_REFERENCE_PROMPT,
  MAIN_IMAGE_FIDELITY_NO_REFERENCE_PROMPT,
  PRODUCT_FIDELITY_PROMPT_GUARD,
  THEME_PLAN_TEXTLESS_PROMPT,
} from './constants';
import {
  buildDesignPrompt,
  buildDetailImagePrompt,
  buildImageTextPrompt,
  buildMainImagePrompt,
  buildProductModelPrompt,
  buildProductMultiviewPrompt,
  buildProductRefinePrompt,
  buildProductViewPrompt,
  buildVisualPrompt,
} from './generate-instructions';
import { parseGenerateBody } from './parse-generate-request';

const SPEC_FIELDS = {
  model: 'gpt-image-2.5-flare-vip',
  aspectRatio: '16:9',
  quality: 'max',
  clarity: '2K',
};

describe('电商生图指令', () => {
  it('独立产品精修按原图一对一出图', () => {
    const prompt = buildProductRefinePrompt('清理划痕并优化金属高光', 3);

    expect(prompt).toContain('本批共 3 张原图');
    expect(prompt).toContain('当前参考图只对应其中一张');
    expect(prompt).toContain('【精修要求】\n清理划痕并优化金属高光');
    expect(prompt).toContain('Logo、品牌文字、标签和图案必须原样、清晰、完整保留');
    expect(prompt).not.toContain('第1个参考图定义产品本体');
    expect(prompt).not.toContain('其余参考图仅补充同一产品的可见角度与细节');
    expect(prompt).not.toContain('【多视角要求】');

    const single = buildProductRefinePrompt('清理划痕并优化金属高光');
    expect(single).toContain('当前参考图就是待精修的原图');
    expect(single).not.toContain('本批共');
  });

  it('独立产品多视角以已选精修标准图为事实依据', () => {
    const prompt = buildProductMultiviewPrompt('生成正面、侧面与背面视角');

    expect(prompt).toContain('已选精修标准图均为同一产品的事实依据');
    expect(prompt).toContain('第1张锁定外观');
    expect(prompt).toContain('其余各张补充该产品其它可见角度与细节');
    expect(prompt).toContain('【多视角要求】\n生成正面、侧面与背面视角');
    expect(prompt).toContain('背面或被遮挡的部件不得搬移、复制或补画');
  });

  it('产品多视角基于精修图出视图板，不重复精修提示、不依赖商业分析', () => {
    const prompt = buildProductViewPrompt();

    expect(prompt).toContain('参考图均为已精修的同一产品事实依据');
    expect(prompt).toContain('Logo、品牌文字、标签和图案必须原样、清晰、完整保留');
    expect(prompt).toContain('背面或被遮挡的部件不得搬移、复制或补画');
    expect(prompt).toContain('纯色背景和统一光线');
    expect(prompt).not.toContain('【第一阶段：产品精修】');
    expect(prompt).not.toContain('修复产品瑕疵');
    expect(prompt).not.toContain('先精修、再出多视角');
    expect(prompt).not.toContain('【商业分析】');
    expect(prompt).not.toContain('电影感');
  });

  it('独立产品模特以产品图确定品类、视觉气质与风格', () => {
    const prompt = buildProductModelPrompt('正面、侧面、背面三种全身视角', 2, false);

    expect(prompt).toContain('第1至第2个参考图=同一产品的事实参考');
    expect(prompt).toContain('决定模特的视觉、气质、造型、配色、光影与整体风格');
    expect(prompt).toContain('可穿戴品类');
    expect(prompt).toContain('模特须正确穿戴参考产品');
    expect(prompt).toContain('非可穿戴品类');
    expect(prompt).toContain('画面中不得出现产品本体');
    expect(prompt).toContain('只允许单行四栏横向拼图');
    expect(prompt).toContain('左侧约占总宽度40%');
    expect(prompt).toContain('右侧约占总宽度60%');
    expect(prompt).toContain('先分别生成四张解剖结构正确、自然完整的人像');
    expect(prompt).toContain('禁止为塞入窄栏而横向压扁、拉伸、扭曲身体');
    expect(prompt).toContain('侧视栏必须是自然的90度全身侧面站姿');
    expect(prompt).toContain('不得缺失、粘连躯干或长出额外肢体');
    expect(prompt).toContain('左栏半身特写姿态硬约束');
    expect(prompt).toContain('双肩保持水平且左右对称');
    expect(prompt).toContain('人物商业级修饰硬约束');
    expect(prompt).toContain('不得复刻参考图这张照片上的模糊、瑕疵');
    expect(prompt).toContain('身体中轴线与画面垂直');
    expect(prompt).toContain('禁止2×2宫格、上下两排');
    expect(prompt).toContain('【视角要求】\n正面、侧面、背面三种全身视角');
  });

  it('独立产品模特用后续参考图锁定人物身份而不继承姿态', () => {
    const prompt = buildProductModelPrompt('四格视角', 2, true);

    expect(prompt).toContain('第3个及之后的参考图=同一位模特的身份参考照片');
    expect(prompt).toContain('全部视角必须保持同一人物');
    expect(prompt).toContain('不得沿用其姿态、动作、身体朝向');
  });

  it('营销主视觉保留商业分析并叠加广告视觉规则', () => {
    const prompt = buildVisualPrompt({
      analysisText: '品牌采用克制的暖色调',
      productImageCount: 1,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('【商业分析】\n品牌采用克制的暖色调');
    expect(prompt).toContain('Logo、品牌文字、标签和图案必须原样、清晰、完整保留');
    expect(prompt).toContain('控制部件的数量、形状、颜色、尺寸和安装位置必须逐一对应原图');
    expect(prompt).toContain('电影感定向光');
    expect(prompt).toContain('产品必须稳定放置在场景中的支撑面');
    expect(prompt).toContain('不得悬空、悬浮、漂浮');
    expect(prompt).toContain('产品与人物、场景的比例关系必须真实协调');
    expect(prompt).toContain('显著小于成人人体尺度');
    expect(prompt).toContain('文字编排');
    expect(prompt).toContain('层次分明');
    expect(prompt).not.toContain('显著小于画面主视觉');
  });

  it('电商主图以商业分析定气质、本张主题卡定文案与拍法', () => {
    const prompt = buildMainImagePrompt({
      requirement:
        '设计目标：一眼记住哑光金属机身与轻巧体量。\n展示重点：\n- 正视特写整机轮廓，突出冷白金属壳\n- 书房书桌近景，午后窗光侧打，留白构图',
      visualMoodSummary: '目标人群偏好冷白，Logo 克制',
      productImageCount: 1,
      hasCopyReference: false,
      hasBrandLogo: false,
    });

    expect(prompt).toContain(
      '【本张主题卡】\n设计目标：一眼记住哑光金属机身与轻巧体量。\n展示重点：\n- 正视特写整机轮廓，突出冷白金属壳\n- 书房书桌近景，午后窗光侧打，留白构图',
    );
    expect(prompt).toContain('【视觉气质摘要】\n目标人群偏好冷白，Logo 克制');
    expect(prompt).not.toContain('【套图视觉规范】');
    expect(prompt).toContain('以【本张主题卡】的展示重点为准');
    expect(prompt).toContain('画面文案只来自【本张主题卡】的「画面文案」列表');
    expect(prompt).toContain('禁止把展示重点里的拍法说明当文字写进画面');
    expect(prompt).toContain('电影感定向光');
    expect(prompt).toContain('简洁、清晰、易读');
    expect(prompt).toContain('只采用【本张主题卡】「画面文案」列表中的短句');
    expect(prompt).not.toContain('必要时辅以 3～5 条卖点要点');
    expect(prompt).toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).not.toContain('已选营销主视觉');
    expect(prompt).toContain('产品必须稳定放置在场景中的支撑面');
    expect(prompt).toContain('主图不允许悬浮创意');
    expect(prompt).toContain('字体家族、文案配色必须整套统一');
    expect(prompt).not.toContain('【视觉气质摘要】里的字体与文案配色');
    expect(prompt).not.toContain('【文案标准参考图】');
    expect(prompt).toContain('构图、光影、场景与道具以本张展示重点为准');
    expect(prompt).not.toContain('主标题：');
  });

  it('主图带产品资料时叠加【产品资料】段与事实优先级', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。\n展示重点：\n- 正视特写整机轮廓',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasCopyReference: false,
      hasBrandLogo: false,
      productDocumentsText: '容量 500ml，品牌 凡域',
    });

    expect(prompt).toContain('【视觉气质摘要】\n目标人群偏好冷白');
    expect(prompt).toContain('【产品资料】\n容量 500ml，品牌 凡域');
    expect(prompt).toContain('第一手产品事实以【产品资料】为准，缺失时以【本张主题卡】为准');
    expect(prompt.indexOf('【视觉气质摘要】')).toBeLessThan(prompt.indexOf('【产品资料】'));
    expect(prompt.indexOf('【产品资料】')).toBeLessThan(prompt.indexOf('\n【本张主题卡】\n'));
  });

  it('主图无产品资料时不出现【产品资料】段', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。\n展示重点：\n- 正视特写整机轮廓',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasCopyReference: false,
      hasBrandLogo: false,
    });

    expect(prompt).not.toContain('【产品资料】');
  });

  it('主图点选文案标准参考图后按序号点名，且只锁文案字体与配色', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。\n展示重点：\n- 正视特写整机轮廓',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 2,
      hasCopyReference: true,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('第1至第2个参考图=用户上传的产品精修图');
    expect(prompt).toContain('第3个参考图（即【文案标准参考图】）');
    expect(prompt).toContain(MAIN_IMAGE_COPY_REFERENCE_PROMPT);
    expect(prompt).toContain(MAIN_IMAGE_COPY_TYPOGRAPHY_WITH_REFERENCE_PROMPT);
    expect(prompt).not.toContain(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT);
    expect(prompt).toContain('禁止复制其产品主体呈现');
    expect(prompt).toContain('也禁止因它改变本张的主色板');
    // 配色来源为【视觉气质摘要】
    expect(prompt).toContain(
      '画面整体配色仍以【视觉气质摘要】为准，未提供摘要时以【本张主题卡】为准',
    );
    // 防与详情图的「上一屏」机制串味
    expect(prompt).not.toContain(DETAIL_IMAGE_CONTINUITY_PROMPT);
  });

  it('主图仅一张精修图时文案标准参考图序号为 2', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasCopyReference: true,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).toContain('第2个参考图（即【文案标准参考图】）');
  });

  it('主图未点选参考图时不含文案标准参考图的角色说明与锁定语', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 2,
      hasCopyReference: false,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).toContain('其余参考图仅补充同一产品的可见角度与细节');
    expect(prompt).toContain(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT);
    expect(prompt).not.toContain('【文案标准参考图】');
    expect(prompt).not.toContain(MAIN_IMAGE_COPY_REFERENCE_PROMPT);
  });

  it('主图上传品牌 Logo 时按序号点名，并限定产品图范围不把 Logo 当成产品角度', () => {
    // 无文案标准参考图时 Logo 紧随产品图，此时产品图那句不得再用「其余参考图」泛指
    const withoutCopyRef = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 2,
      hasCopyReference: false,
      hasBrandLogo: true,
    });

    // 产品图那条规则必须限定范围，否则 Logo 会被当成产品的另一个角度
    expect(withoutCopyRef).toContain(
      '第1至第2个参考图=用户上传的产品精修图，定义产品本体；该范围内的图都属于同一产品',
    );
    expect(withoutCopyRef).toContain('第3个参考图（即【品牌 Logo】）');
    expect(withoutCopyRef).toContain(BRAND_LOGO_PROMPT);

    // 两者都有时 Logo 顺延到第 4，文案标准参考图序号不变
    const withBoth = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 2,
      hasCopyReference: true,
      hasBrandLogo: true,
    });

    expect(withBoth).toContain('第3个参考图（即【文案标准参考图】）');
    expect(withBoth).toContain('第4个参考图（即【品牌 Logo】）');
    expect(withBoth.indexOf('【文案标准参考图】')).toBeLessThan(
      withBoth.indexOf('第4个参考图（即【品牌 Logo】）'),
    );
  });

  it('主图仅一张精修图且有 Logo 时 Logo 序号为 2', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasCopyReference: false,
      hasBrandLogo: true,
    });

    expect(prompt).toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).toContain('本张只有这一张产品图，没有其它产品角度参考');
    expect(prompt).toContain('第2个参考图（即【品牌 Logo】）');
  });

  it('主图未上传 Logo 时不含 Logo 角色说明与 Logo 注入语', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasCopyReference: false,
      hasBrandLogo: false,
    });

    expect(prompt).not.toContain('【品牌 Logo】');
    expect(prompt).not.toContain(BRAND_LOGO_PROMPT);
  });

  it('主图无产品精修图时不点名产品参考图，保真底线换成按描述呈现', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 0,
      hasCopyReference: false,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('本张没有产品精修图参考');
    expect(prompt).not.toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).not.toContain('其余参考图仅补充同一产品的可见角度与细节');
    // 「第1个参考图定义产品本体」无从对位，必须换成无参考图的那条底线
    expect(prompt).not.toContain(PRODUCT_FIDELITY_PROMPT_GUARD);
    expect(prompt).toContain(MAIN_IMAGE_FIDELITY_NO_REFERENCE_PROMPT);
    expect(prompt).toContain('整套主图必须是同一个产品');
  });

  it('主图无产品精修图时文案标准参考图序号为 1、Logo 顺延', () => {
    // 参考图数组此时只剩文案标准参考图 → 它是第 1 张（用 max(1, P)+1 会错算成第 2 张）
    const onlyCopyRef = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 0,
      hasCopyReference: true,
      hasBrandLogo: true,
    });

    expect(onlyCopyRef).toContain('第1个参考图（即【文案标准参考图】）');
    expect(onlyCopyRef).toContain('第2个参考图（即【品牌 Logo】）');

    const onlyLogo = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 0,
      hasCopyReference: false,
      hasBrandLogo: true,
    });

    expect(onlyLogo).toContain('第1个参考图（即【品牌 Logo】）');
  });

  it('主图排版常量保留套图内部一致性规则，且不再指向商业分析', () => {
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT).toContain('字体家族、文案配色必须整套统一');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT).toContain('禁止一张衬线一张无衬线');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT).toContain('禁止各张自选字色');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT).toContain('离画面四边留出安全边距');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT).toContain('场景仍铺满四边');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT).not.toContain('【视觉气质摘要】');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT).not.toContain('【文案标准参考图】');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_WITH_REFERENCE_PROMPT).toContain('【文案标准参考图】');
    expect(MAIN_IMAGE_COPY_TYPOGRAPHY_WITH_REFERENCE_PROMPT).toContain('离画面四边留出安全边距');
  });

  it('主图统一气质关闭时不贴摘要，并声明各张不必统一', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '冷白克制',
      productImageCount: 1,
      hasCopyReference: false,
      hasBrandLogo: false,
      unifyVisualMood: false,
    });

    expect(prompt).not.toContain('【视觉气质摘要】');
    expect(prompt).toContain('不必与其它张统一视觉气质');
    expect(prompt).not.toContain(THEME_PLAN_TEXTLESS_PROMPT);
  });

  it('主图纯视觉无文字时禁止可读文案且不注入文字编排', () => {
    const prompt = buildMainImagePrompt({
      requirement: '设计目标：一眼记住哑光金属机身。',
      visualMoodSummary: '冷白克制',
      productImageCount: 1,
      hasCopyReference: true,
      hasBrandLogo: false,
      textlessVisual: true,
    });

    expect(prompt).toContain(THEME_PLAN_TEXTLESS_PROMPT);
    expect(prompt).not.toContain(MAIN_IMAGE_COPY_TYPOGRAPHY_PROMPT);
    expect(prompt).not.toContain(MAIN_IMAGE_COPY_TYPOGRAPHY_WITH_REFERENCE_PROMPT);
    expect(prompt).not.toContain('【文案标准参考图】');
  });

  it('详情图有上一屏时标明参考图角色、当前屏主题卡与连贯句', () => {
    const prompt = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。\n展示重点：Logo 与定位。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 2,
      hasPreviousScreen: true,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('第1至第2个参考图=用户上传的产品精修图');
    expect(prompt).toContain('不得把精修图的拍摄角度、取景远近或产品占画面大小复制到本屏');
    expect(prompt).toContain('第3个参考图=上一屏详情图');
    expect(prompt).toContain('【当前屏主题卡】');
    expect(prompt).toContain('设计目标：建立品牌第一印象。');
    expect(prompt).toContain(DETAIL_IMAGE_CONTINUITY_PROMPT);
    expect(prompt).toContain(
      '产品拍摄角度、取景远近与占画面比例必须按【当前屏主题卡】的展示重点重新决定',
    );
    expect(prompt).toContain('从设计目标转化短句');
    expect(prompt).not.toContain('画面上的字只来自「画面文案」列表');
    expect(prompt).toContain('【视觉气质摘要】\n目标人群偏好冷白');
  });

  it('详情图无上一屏时不含上一屏角色说明与连贯句', () => {
    const prompt = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasPreviousScreen: false,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).not.toContain('上一屏');
    expect(prompt).not.toContain(DETAIL_IMAGE_CONTINUITY_PROMPT);
    expect(prompt).toContain('【当前屏主题卡】');
    expect(prompt).toContain(
      '产品拍摄角度、取景远近与占画面比例必须按【当前屏主题卡】的展示重点重新决定',
    );
  });

  it('详情图上传品牌 Logo 时按真实序号点名，并排在上一屏之后', () => {
    // 有上一屏时 Logo 顺延到第 3；产品精修图那条规则必须限定范围，否则 Logo 会被当成产品的另一个角度
    const withPrevious = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasPreviousScreen: true,
      hasBrandLogo: true,
    });

    expect(withPrevious).toContain('第2个参考图=上一屏详情图');
    expect(withPrevious).toContain('第3个参考图（即【品牌 Logo】）');
    expect(withPrevious).toContain(BRAND_LOGO_PROMPT);

    // 无上一屏时 Logo 紧随产品精修图
    const withoutPrevious = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 2,
      hasPreviousScreen: false,
      hasBrandLogo: true,
    });

    expect(withoutPrevious).toContain('第3个参考图（即【品牌 Logo】）');
  });

  it('详情图未上传 Logo 时不含 Logo 角色说明与 Logo 注入语', () => {
    const prompt = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasPreviousScreen: false,
      hasBrandLogo: false,
    });

    expect(prompt).not.toContain('【品牌 Logo】');
    expect(prompt).not.toContain(BRAND_LOGO_PROMPT);
  });

  it('详情图无产品精修图时不点名产品参考图，取景句与保真底线都换成无参考图口径', () => {
    const prompt = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 0,
      hasPreviousScreen: false,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('本屏没有产品精修图参考');
    expect(prompt).not.toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).not.toContain('其余精修图仅补充同一产品的其它可见角度');
    // 「第1个参考图定义产品本体」无从对位，且取景句里对位的精修参考图并不存在
    expect(prompt).not.toContain(PRODUCT_FIDELITY_PROMPT_GUARD);
    expect(prompt).not.toContain('与精修参考图冲突时以此为准');
    expect(prompt).toContain(DETAIL_IMAGE_FIDELITY_NO_REFERENCE_PROMPT);
    expect(prompt).toContain(DETAIL_IMAGE_FRAMING_NO_REFERENCE_PROMPT);
    expect(prompt).toContain('整套详情页必须是同一个产品');
    // 与有无参考图无关的互斥诉求必须留下
    expect(prompt).toContain('各屏机位与占比必须互斥');
  });

  it('详情图无产品精修图时上一屏序号为 1、Logo 顺延', () => {
    // 参考图数组此时只剩上一屏 → 它是第 1 张（用 max(1, P)+1 会错算成第 2 张）
    const onlyPrevious = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 0,
      hasPreviousScreen: true,
      hasBrandLogo: true,
    });

    expect(onlyPrevious).toContain('第1个参考图=上一屏详情图');
    expect(onlyPrevious).toContain('第2个参考图（即【品牌 Logo】）');
  });

  it('详情图带产品资料时叠加【产品资料】段与事实优先级', () => {
    const prompt = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。\n展示重点：Logo 与定位。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasPreviousScreen: false,
      hasBrandLogo: false,
      productDocumentsText: '容量 500ml，品牌 凡域',
    });

    expect(prompt).toContain('【视觉气质摘要】\n目标人群偏好冷白');
    expect(prompt).toContain('【产品资料】\n容量 500ml，品牌 凡域');
    expect(prompt).toContain('第一手产品事实以【产品资料】为准，缺失时以【当前屏主题卡】为准');
    expect(prompt.indexOf('【视觉气质摘要】')).toBeLessThan(prompt.indexOf('【产品资料】'));
    expect(prompt.indexOf('【产品资料】')).toBeLessThan(prompt.indexOf('\n【当前屏主题卡】\n'));
  });

  it('详情图无产品资料时不出现【产品资料】段', () => {
    const prompt = buildDetailImagePrompt({
      requirement: '设计目标：建立品牌第一印象。\n展示重点：Logo 与定位。',
      visualMoodSummary: '目标人群偏好冷白',
      productImageCount: 1,
      hasPreviousScreen: false,
      hasBrandLogo: false,
    });

    expect(prompt).not.toContain('【产品资料】');
  });

  it.each(ECOMMERCE_TASK_TYPES)('视觉设计为“%s”时包含类型要求与商业分析', (taskType) => {
    const prompt = buildDesignPrompt({
      taskType,
      analysisText: '目标人群偏好暖色',
      includeModel: true,
      productImageCount: 1,
      hasBrandLogo: false,
      hasVisualStandard: true,
    });

    expect(prompt).toContain(`“${taskType}”视觉设计成品`);
    expect(prompt).toContain('【商业分析】\n目标人群偏好暖色');
    expect(prompt).toContain('第1个参考图=用户上传的产品精修图');
    expect(prompt).toContain('第2个参考图=已选营销主视觉');
    expect(prompt).toContain('第3个及之后的参考图=同一位模特的身份与着装参考');
    expect(prompt).toContain('必须把该人物融合进成品画面并参与构图');
    expect(prompt).toContain('姿势、站位、动作与取景可按当前物料的广告设计需要调整');
    expect(prompt).toContain('产品必须稳定放置在场景中的支撑面');
    expect(prompt).toContain('产品与人物、场景的比例关系必须真实协调');
    expect(prompt).toContain('文字编排');
    expect(prompt).toContain('电影感定向光');
  });

  it('营销海报在有模特参考时将人物融入构图并锁定外貌与服装', () => {
    const prompt = buildDesignPrompt({
      taskType: '营销海报',
      analysisText: '分析',
      includeModel: true,
      productImageCount: 1,
      hasBrandLogo: false,
      hasVisualStandard: true,
    });

    expect(prompt).toContain('该人物必须出现在海报中');
    expect(prompt).toContain('第2个参考图=已选营销主视觉');
    expect(prompt).toContain(
      '锁定性别、五官、脸型、肤色、发型、气质，以及服装款式、颜色、材质与关键服饰细节',
    );
    expect(prompt).toContain(
      '姿势、站位、动作与取景可按当前物料的广告设计需要调整，不必照搬参考图',
    );
    expect(prompt).not.toContain('不得沿用');
  });

  it('视觉设计未点选视觉标准时不出现主视觉规则，序号按真实位置重排', () => {
    const prompt = buildDesignPrompt({
      taskType: '营销海报',
      analysisText: '分析',
      includeModel: true,
      productImageCount: 1,
      hasVisualStandard: false,
      hasBrandLogo: true,
    });

    expect(prompt).toContain('本批没有已选营销主视觉参考');
    expect(prompt).not.toContain('=已选营销主视觉，用于延续');
    // 主视觉缺位后 Logo 与模特图各前移一位
    expect(prompt).toContain('第2个参考图（即【品牌 Logo】）');
    expect(prompt).toContain('第3个及之后的参考图=同一位模特的身份与着装参考');
  });

  it('营销海报未带模特参考时不强制入画', () => {
    const prompt = buildDesignPrompt({
      taskType: '营销海报',
      analysisText: '分析',
      includeModel: false,
      productImageCount: 1,
      hasBrandLogo: false,
      hasVisualStandard: true,
    });

    expect(prompt).not.toContain('该人物必须出现在海报中');
    expect(prompt).toContain('未带入模特参考图');
    expect(prompt).toContain('第2个参考图=已选营销主视觉');
  });

  it('营销主视觉无产品精修图时按商业分析描述呈现产品', () => {
    const prompt = buildVisualPrompt({
      analysisText: '目标人群偏好冷白',
      productImageCount: 0,
      hasBrandLogo: false,
    });

    expect(prompt).toContain('本批没有产品精修图参考');
    expect(prompt).toContain('不得臆造品牌、规格、功能、配件、结构或资料未提及的细节');
    // 无参考图可对位时不能留下「第1个参考图定义产品本体」那句，否则模型会去对一张并不存在的图
    expect(prompt).not.toContain('第1个参考图');
    expect(prompt).toContain('按【商业分析】的描述呈现');
  });

  it('营销主视觉带品牌 Logo 时点名 Logo 序号，无产品图时就是第 1 张', () => {
    const withProduct = buildVisualPrompt({
      analysisText: '分析',
      productImageCount: 1,
      hasBrandLogo: true,
    });
    expect(withProduct).toContain('第2个参考图（即【品牌 Logo】）');
    expect(withProduct).toContain('该参考图是画面中唯一允许新增的品牌标识来源');
    // 有 Logo 时产品图那句要收窄到「只有这一张」，否则「其余参考图」会把 Logo 算成产品另一角度
    // （末尾的产品保真底线仍带「其余参考图仅补充同一产品的可见角度」，与主图同款：冲突由 BRAND_LOGO_PROMPT 声明优先级）
    expect(withProduct).toContain('本批只有这一张产品图，没有其它产品角度参考');

    const logoOnly = buildVisualPrompt({
      analysisText: '分析',
      productImageCount: 0,
      hasBrandLogo: true,
    });
    expect(logoOnly).toContain('第1个参考图（即【品牌 Logo】）');
    expect(logoOnly).toContain('本批没有产品精修图参考');
  });

  it('视觉设计带品牌 Logo 时点名 Logo 序号，模特序号随之后移', () => {
    const prompt = buildDesignPrompt({
      taskType: '营销海报',
      analysisText: '分析',
      includeModel: true,
      productImageCount: 2,
      hasBrandLogo: true,
      hasVisualStandard: true,
    });

    expect(prompt).toContain('第3个参考图=已选营销主视觉');
    expect(prompt).toContain('第4个参考图（即【品牌 Logo】）');
    expect(prompt).toContain('第5个及之后的参考图=同一位模特的身份与着装参考');
    expect(prompt).toContain('该参考图是画面中唯一允许新增的品牌标识来源');
  });

  it('视觉设计无产品精修图时主视觉顺位成为第 1 张', () => {
    const prompt = buildDesignPrompt({
      taskType: '营销海报',
      analysisText: '分析',
      includeModel: true,
      productImageCount: 0,
      hasBrandLogo: false,
      hasVisualStandard: true,
    });

    expect(prompt).toContain('第1个参考图=已选营销主视觉');
    expect(prompt).toContain('第2个及之后的参考图=同一位模特的身份与着装参考');
    expect(prompt).toContain('本批没有产品精修图参考');
    expect(prompt).not.toContain('第1个参考图=用户上传的产品精修图');
  });
});

describe('产品多视角请求契约', () => {
  it('接受独立产品精修请求', () => {
    const parsed = parseGenerateBody({
      kind: 'productRefine',
      ...SPEC_FIELDS,
      count: 1,
      refineRequirement: '优化材质与光影',
      images: [
        {
          filename: 'product.png',
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,AA==',
        },
      ],
    });

    expect(parsed?.kind).toBe('productRefine');
  });

  it('拒绝产品精修修改生成数量', () => {
    expect(
      parseGenerateBody({
        kind: 'productRefine',
        ...SPEC_FIELDS,
        count: 2,
        refineRequirement: '优化材质与光影',
        images: [
          {
            filename: 'product.png',
            mediaType: 'image/png',
            dataUrl: 'data:image/png;base64,AA==',
          },
        ],
      }),
    ).toBeNull();
  });

  it('接受基于精修标准图的独立多视角请求', () => {
    const parsed = parseGenerateBody({
      kind: 'productMultiview',
      ...SPEC_FIELDS,
      count: 1,
      multiviewRequirement: '统一光线生成六个角度',
      refinedImageDataUrls: ['data:image/png;base64,REFINED', 'data:image/png;base64,SIDE'],
    });

    expect(parsed?.kind).toBe('productMultiview');
    if (parsed?.kind === 'productMultiview') {
      expect(parsed.refinedImageDataUrls).toHaveLength(2);
      expect(parsed.count).toBe(1);
    }
  });

  it('拒绝产品多视角修改生成数量或缺少标准图', () => {
    expect(
      parseGenerateBody({
        kind: 'productMultiview',
        ...SPEC_FIELDS,
        count: 2,
        multiviewRequirement: '统一光线生成六个角度',
        refinedImageDataUrls: ['data:image/png;base64,REFINED'],
      }),
    ).toBeNull();
    expect(
      parseGenerateBody({
        kind: 'productMultiview',
        ...SPEC_FIELDS,
        count: 1,
        multiviewRequirement: '统一光线生成六个角度',
        refinedImageDataUrls: [],
      }),
    ).toBeNull();
  });

  it('拒绝空要求或缺失精修标准图', () => {
    expect(
      parseGenerateBody({
        kind: 'productRefine',
        ...SPEC_FIELDS,
        count: 1,
        refineRequirement: ' ',
        images: [
          {
            filename: 'product.png',
            mediaType: 'image/png',
            dataUrl: 'data:image/png;base64,AA==',
          },
        ],
      }),
    ).toBeNull();
    expect(
      parseGenerateBody({
        kind: 'productMultiview',
        ...SPEC_FIELDS,
        count: 1,
        multiviewRequirement: '生成六视图',
      }),
    ).toBeNull();
  });

  it('只需规格与产品图，不要求分析文本和产品要求', () => {
    const parsed = parseGenerateBody({
      kind: 'productView',
      ...SPEC_FIELDS,
      count: 1,
      images: [
        {
          filename: 'product.png',
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,AA==',
        },
      ],
    });

    expect(parsed?.kind).toBe('productView');
  });

  it('接受产品图、视角要求和可选模特形象的独立产品模特请求', () => {
    const parsed = parseGenerateBody({
      kind: 'productModel',
      ...SPEC_FIELDS,
      count: 2,
      viewRequirement: '左侧半身，右侧正面、侧面、背面全身',
      images: [
        {
          filename: 'product.png',
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,PRODUCT',
        },
      ],
      modelImages: [
        {
          filename: 'model.png',
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,MODEL',
        },
      ],
    });

    expect(parsed?.kind).toBe('productModel');
  });

  it('拒绝缺少产品图、空视角要求或超过三张模特图的请求', () => {
    const base = {
      kind: 'productModel',
      ...SPEC_FIELDS,
      count: 1,
      viewRequirement: '四格视角',
      images: [
        {
          filename: 'product.png',
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,PRODUCT',
        },
      ],
    } as const;
    const modelImage = {
      filename: 'model.png',
      mediaType: 'image/png',
      dataUrl: 'data:image/png;base64,MODEL',
    };

    expect(parseGenerateBody({ ...base, images: [] })).toBeNull();
    expect(parseGenerateBody({ ...base, viewRequirement: ' ' })).toBeNull();
    expect(parseGenerateBody({ ...base, modelImages: Array(4).fill(modelImage) })).toBeNull();
  });
});

describe('视觉设计请求契约', () => {
  const BASE_DESIGN_REQUEST = {
    kind: 'design',
    ...SPEC_FIELDS,
    count: 1,
    taskType: '主图',
    analysisText: '商业分析',
    productViewImages: [
      {
        filename: 'product.png',
        mediaType: 'image/png',
        dataUrl: 'data:image/png;base64,PRODUCT',
      },
    ],
  } as const;

  it('接受可选模特形象参考图', () => {
    const parsed = parseGenerateBody({
      ...BASE_DESIGN_REQUEST,
      includeModel: true,
      visualDataUrl: 'data:image/png;base64,VISUAL',
      modelImages: [
        {
          filename: 'model.png',
          mediaType: 'image/png',
          dataUrl: 'data:image/png;base64,MODEL',
        },
      ],
    });

    expect(parsed?.kind).toBe('design');
    expect(parsed && parsed.kind === 'design' ? parsed.modelImages : []).toHaveLength(1);
  });

  it('未带模特时仍需主视觉参考图', () => {
    const parsed = parseGenerateBody({
      ...BASE_DESIGN_REQUEST,
      includeModel: false,
      visualDataUrl: 'data:image/png;base64,VISUAL',
    });

    expect(parsed?.kind).toBe('design');
  });

  it('视觉标准非必选，但模特开关与参考图不一致时拒绝', () => {
    const withoutVisual = parseGenerateBody({
      ...BASE_DESIGN_REQUEST,
      includeModel: false,
    });
    expect(withoutVisual?.kind).toBe('design');
    expect(
      withoutVisual && withoutVisual.kind === 'design' ? withoutVisual.visualDataUrl : '',
    ).toBeUndefined();

    expect(
      parseGenerateBody({
        ...BASE_DESIGN_REQUEST,
        includeModel: true,
        visualDataUrl: 'data:image/png;base64,VISUAL',
      }),
    ).toBeNull();

    expect(
      parseGenerateBody({
        ...BASE_DESIGN_REQUEST,
        includeModel: false,
        visualDataUrl: 'https://x/y.png',
      }),
    ).toBeNull();
  });

  it('接受空产品精修图（非必填）与可选品牌 Logo', () => {
    const parsed = parseGenerateBody({
      ...BASE_DESIGN_REQUEST,
      productViewImages: [],
      includeModel: false,
      visualDataUrl: 'data:image/png;base64,VISUAL',
      brandLogoDataUrl: 'data:image/png;base64,LOGO',
    });

    expect(parsed && parsed.kind === 'design' ? parsed.productViewImages : null).toEqual([]);
    expect(parsed && parsed.kind === 'design' ? parsed.brandLogoDataUrl : '').toBe(
      'data:image/png;base64,LOGO',
    );

    const withoutLogo = parseGenerateBody({
      ...BASE_DESIGN_REQUEST,
      includeModel: false,
      visualDataUrl: 'data:image/png;base64,VISUAL',
    });
    expect(
      withoutLogo && withoutLogo.kind === 'design' ? withoutLogo.brandLogoDataUrl : '',
    ).toBeUndefined();

    expect(
      parseGenerateBody({
        ...BASE_DESIGN_REQUEST,
        includeModel: false,
        visualDataUrl: 'data:image/png;base64,VISUAL',
        brandLogoDataUrl: 'https://x/y.png',
      }),
    ).toBeNull();
  });
});

describe('营销主视觉请求契约', () => {
  const BASE_VISUAL_REQUEST = {
    kind: 'visual',
    ...SPEC_FIELDS,
    count: 1,
    analysisText: '商业分析',
    productViewImages: [
      {
        filename: 'product.png',
        mediaType: 'image/png',
        dataUrl: 'data:image/png;base64,PRODUCT',
      },
    ],
  } as const;

  it('接受商业分析与全部产品图', () => {
    const parsed = parseGenerateBody(BASE_VISUAL_REQUEST);

    expect(parsed?.kind).toBe('visual');
    expect(parsed && parsed.kind === 'visual' ? parsed.productViewImages : []).toHaveLength(1);
  });

  it('接受空产品精修图（非必填），但缺商业分析时拒绝', () => {
    const withoutProductImages = parseGenerateBody({
      ...BASE_VISUAL_REQUEST,
      productViewImages: [],
    });
    expect(withoutProductImages?.kind).toBe('visual');
    expect(
      withoutProductImages && withoutProductImages.kind === 'visual'
        ? withoutProductImages.productViewImages
        : null,
    ).toEqual([]);

    expect(parseGenerateBody({ ...BASE_VISUAL_REQUEST, analysisText: '' })).toBeNull();
  });

  it('可附带品牌 Logo data URL，缺省为 undefined，且必须是 data URL', () => {
    const parsed = parseGenerateBody({
      ...BASE_VISUAL_REQUEST,
      brandLogoDataUrl: 'data:image/png;base64,LOGO',
    });
    expect(parsed && parsed.kind === 'visual' ? parsed.brandLogoDataUrl : '').toBe(
      'data:image/png;base64,LOGO',
    );

    const withoutLogo = parseGenerateBody(BASE_VISUAL_REQUEST);
    expect(withoutLogo && withoutLogo.kind === 'visual' ? withoutLogo.brandLogoDataUrl : '').toBe(
      undefined,
    );

    expect(
      parseGenerateBody({ ...BASE_VISUAL_REQUEST, brandLogoDataUrl: 'https://x/y.png' }),
    ).toBeNull();
  });
});

describe('电商主图请求契约', () => {
  const BASE_MAIN_IMAGE_REQUEST = {
    kind: 'mainImage',
    ...SPEC_FIELDS,
    count: 2,
    requirements: [{ themeId: 'scene', title: '使用场景', requirement: '本轮只出使用场景' }],
    productViewImages: [
      {
        filename: 'product.png',
        mediaType: 'image/png',
        dataUrl: 'data:image/png;base64,PRODUCT',
      },
    ],
  } as const;

  it('接受主题要求与产品精修图，商业分析不再必填', () => {
    const parsed = parseGenerateBody(BASE_MAIN_IMAGE_REQUEST);

    expect(parsed?.kind).toBe('mainImage');
    expect(parsed && parsed.kind === 'mainImage' ? parsed.requirements : []).toEqual([
      { themeId: 'scene', title: '使用场景', requirement: '本轮只出使用场景' },
    ]);
    expect(parsed).not.toHaveProperty('analysisText');
  });

  it('接受空产品精修图（非必填），但缺主题要求时拒绝', () => {
    const withoutProductImages = parseGenerateBody({
      ...BASE_MAIN_IMAGE_REQUEST,
      productViewImages: [],
    });
    expect(withoutProductImages?.kind).toBe('mainImage');
    expect(
      withoutProductImages && withoutProductImages.kind === 'mainImage'
        ? withoutProductImages.productViewImages
        : null,
    ).toEqual([]);

    expect(parseGenerateBody({ ...BASE_MAIN_IMAGE_REQUEST, requirements: [] })).toBeNull();
  });

  it('主图不再要求商业分析字段', () => {
    expect(parseGenerateBody({ ...BASE_MAIN_IMAGE_REQUEST, analysisText: '' })?.kind).toBe(
      'mainImage',
    );
    expect(parseGenerateBody({ ...BASE_MAIN_IMAGE_REQUEST, analysisText: '  ' })?.kind).toBe(
      'mainImage',
    );
  });

  it('可附带品牌 Logo data URL，缺省为 undefined，且必须是 data URL', () => {
    const parsed = parseGenerateBody({
      ...BASE_MAIN_IMAGE_REQUEST,
      brandLogoDataUrl: 'data:image/png;base64,LOGO',
    });
    expect(parsed && parsed.kind === 'mainImage' ? parsed.brandLogoDataUrl : '').toBe(
      'data:image/png;base64,LOGO',
    );

    const withoutLogo = parseGenerateBody(BASE_MAIN_IMAGE_REQUEST);
    expect(
      withoutLogo && withoutLogo.kind === 'mainImage' ? withoutLogo.brandLogoDataUrl : '',
    ).toBeUndefined();

    expect(
      parseGenerateBody({ ...BASE_MAIN_IMAGE_REQUEST, brandLogoDataUrl: 'https://x/y.png' }),
    ).toBeNull();
  });

  it('可附带气质摘要与出图开关；空白摘要视为未传', () => {
    const parsed = parseGenerateBody({
      ...BASE_MAIN_IMAGE_REQUEST,
      visualMoodSummary: ' 冷白克制 ',
      textlessVisual: true,
      unifyVisualMood: false,
    });
    expect(parsed && parsed.kind === 'mainImage' ? parsed.visualMoodSummary : '').toBe('冷白克制');
    expect(parsed && parsed.kind === 'mainImage' ? parsed.textlessVisual : undefined).toBe(true);
    expect(parsed && parsed.kind === 'mainImage' ? parsed.unifyVisualMood : undefined).toBe(false);

    const blankMood = parseGenerateBody({
      ...BASE_MAIN_IMAGE_REQUEST,
      visualMoodSummary: '   ',
    });
    expect(
      blankMood && blankMood.kind === 'mainImage' ? blankMood.visualMoodSummary : 'x',
    ).toBeUndefined();
  });

  it('可附带产品资料正文，缺省为 undefined', () => {
    const withDocs = { ...BASE_MAIN_IMAGE_REQUEST, productDocumentsText: '容量 500ml' };
    const parsed = parseGenerateBody(withDocs);
    expect(parsed && parsed.kind === 'mainImage' ? parsed.productDocumentsText : '').toBe(
      '容量 500ml',
    );

    const withoutDocs = parseGenerateBody(BASE_MAIN_IMAGE_REQUEST);
    expect(
      withoutDocs && withoutDocs.kind === 'mainImage' ? withoutDocs.productDocumentsText : '',
    ).toBeUndefined();
  });

  it('可附带文案标准参考图，缺省为 undefined，且必须是 data URL', () => {
    const parsed = parseGenerateBody({
      ...BASE_MAIN_IMAGE_REQUEST,
      copyStyleReferenceDataUrl: 'data:image/png;base64,REF',
    });
    expect(parsed && parsed.kind === 'mainImage' ? parsed.copyStyleReferenceDataUrl : '').toBe(
      'data:image/png;base64,REF',
    );

    const withoutRef = parseGenerateBody(BASE_MAIN_IMAGE_REQUEST);
    expect(
      withoutRef && withoutRef.kind === 'mainImage' ? withoutRef.copyStyleReferenceDataUrl : '',
    ).toBeUndefined();

    expect(
      parseGenerateBody({
        ...BASE_MAIN_IMAGE_REQUEST,
        copyStyleReferenceDataUrl: 'https://x/y.png',
      }),
    ).toBeNull();
  });
});

describe('电商详情图请求契约', () => {
  const BASE_DETAIL_IMAGE_REQUEST = {
    kind: 'detailImage',
    ...SPEC_FIELDS,
    count: 1,
    requirements: [{ themeId: 'brand', title: '品牌认知', requirement: '建立品牌第一印象' }],
    productViewImages: [
      {
        filename: 'product.png',
        mediaType: 'image/png',
        dataUrl: 'data:image/png;base64,PRODUCT',
      },
    ],
  } as const;

  it('接受当前屏主题卡与产品精修图，商业分析不再必填', () => {
    const parsed = parseGenerateBody(BASE_DETAIL_IMAGE_REQUEST);

    expect(parsed?.kind).toBe('detailImage');
    expect(parsed && parsed.kind === 'detailImage' ? parsed.requirements : []).toEqual([
      { themeId: 'brand', title: '品牌认知', requirement: '建立品牌第一印象' },
    ]);
  });

  it('可附带上一屏参考图', () => {
    const parsed = parseGenerateBody({
      ...BASE_DETAIL_IMAGE_REQUEST,
      previousScreenDataUrl: 'data:image/png;base64,PREV',
    });

    expect(parsed?.kind).toBe('detailImage');
    expect(parsed && parsed.kind === 'detailImage' ? parsed.previousScreenDataUrl : '').toBe(
      'data:image/png;base64,PREV',
    );
  });

  it('产品精修图非必填（可空数组，生图侧降级为文生图）', () => {
    const parsed = parseGenerateBody({ ...BASE_DETAIL_IMAGE_REQUEST, productViewImages: [] });

    expect(parsed && parsed.kind === 'detailImage' ? parsed.productViewImages : null).toEqual([]);
  });

  it('可附带品牌 Logo，缺省为 undefined，且必须是 data URL', () => {
    const parsed = parseGenerateBody({
      ...BASE_DETAIL_IMAGE_REQUEST,
      brandLogoDataUrl: 'data:image/png;base64,LOGO',
    });
    expect(parsed && parsed.kind === 'detailImage' ? parsed.brandLogoDataUrl : '').toBe(
      'data:image/png;base64,LOGO',
    );

    const withoutLogo = parseGenerateBody(BASE_DETAIL_IMAGE_REQUEST);
    expect(
      withoutLogo && withoutLogo.kind === 'detailImage' ? withoutLogo.brandLogoDataUrl : '',
    ).toBeUndefined();

    expect(
      parseGenerateBody({
        ...BASE_DETAIL_IMAGE_REQUEST,
        brandLogoDataUrl: 'https://x/y.png',
      }),
    ).toBeNull();
  });

  it('缺少主题要求时拒绝，空白商业分析不影响校验', () => {
    expect(parseGenerateBody({ ...BASE_DETAIL_IMAGE_REQUEST, analysisText: ' ' })?.kind).toBe(
      'detailImage',
    );
    expect(parseGenerateBody({ ...BASE_DETAIL_IMAGE_REQUEST, requirements: [] })).toBeNull();
  });
});

describe('图文配图指令', () => {
  const body = '# 主题卡片\n\n## 要点一\n简洁说明\n\n## 要点二\n补充细节';

  it('无「我的要求」时正文仅作来源，须取舍精简，不含「我的要求」优先语义', () => {
    const prompt = buildImageTextPrompt(body, {
      hasStyleReference: true,
      includeDisclaimer: true,
    });

    expect(prompt).toContain('【本张画面 / 图文内容】');
    expect(prompt).toContain('非必须全文上屏');
    expect(prompt).toContain('取舍精简');
    expect(prompt).toContain('留足边距');
    expect(prompt).toContain('按正文主题出图');
    expect(prompt).toContain('不要改成穴位、按摩或疾病科普');
    expect(prompt).not.toContain('优先单手特写');
    expect(prompt).not.toContain('穴位标记');
    expect(prompt).not.toContain('手形硬约束');
    expect(prompt).not.toContain('三间穴');
    expect(prompt).toContain('画面须含小字「仅供了解，非诊疗建议」');
    expect(prompt).toContain('科普口径硬约束');
    expect(prompt).toContain('疗效承诺');
    expect(prompt).toContain('诊断宣称');
    expect(prompt).toContain('冲突时先中性改写，无法改写再删除');
    expect(prompt).not.toContain('手部解剖');
    expect(prompt).not.toContain('标穴位');
    expect(prompt).not.toContain('手形须按上方手形硬约束');
    expect(prompt).not.toContain('多人肢体须各自独立生成');
    expect(prompt).not.toContain('反约束');
    expect(prompt).toContain(body);
    expect(prompt).toContain('第1个参考图=【视觉参考图】');
    expect(prompt).toContain('画风硬对齐');
    expect(prompt).toContain('禁止另起一套色调或媒介');
    expect(prompt).toContain('主要用于锁定身份、五官、发型、体型、着装气质');
    expect(prompt).toContain('画风锁死在【视觉参考图】');
    expect(prompt).toContain('禁止照搬参考图姿态、标题与原文案');
    expect(prompt).toContain('文案硬约束');
    expect(prompt).toContain('Markdown 硬约束');
    expect(prompt).toContain('禁止出现在画面任何可读文字中');
    expect(prompt).toContain('主标题取正文 `#` 后的文字（不含 `#`）');
    expect(prompt).toContain('标题硬约束');
    expect(prompt).toContain('画面所有标题（主标题与小节标题）都不要带拼音或注音');
    expect(prompt).toContain('不要另画副标题条或内容摘要条');
    expect(prompt).toContain('禁止复刻参考图文案与标注落点');
    expect(prompt).toContain('例如 `# 主题标题`');
    expect(prompt).not.toContain('人物模特');
    expect(prompt).not.toContain('【我的要求】');
    expect(prompt).not.toContain('知识库');
    expect(prompt).not.toContain('优先于正文与视觉参考');
  });

  it('有「我的要求」但无姿态词时不注入手臂/掌心细则', () => {
    const requirement = '必须保留「步骤示意」与「要点摘要」两个板块，其余精简';
    const prompt = buildImageTextPrompt(body, {
      hasStyleReference: true,
      characterRequirement: requirement,
      includeDisclaimer: true,
    });

    expect(prompt).toContain('【我的要求】');
    expect(prompt).toContain(requirement);
    expect(prompt).toContain('优先于正文与视觉参考');
    expect(prompt).toContain('仍低于上方科普口径硬约束');
    expect(prompt).toContain('科普口径硬约束');
    expect(prompt).toContain('画面须含小字「仅供了解，非诊疗建议」');
    expect(prompt).toContain('姿态硬约束');
    expect(prompt).not.toContain('手形硬约束');
    expect(prompt).not.toContain('优先单手特写');
    expect(prompt).not.toContain('手部解剖');
    expect(prompt).not.toContain('手臂方向');
    expect(prompt).not.toContain('手心朝向');
    expect(prompt).not.toContain('停车');
    expect(prompt).toContain('知识库');
    expect(prompt).toContain('非必须全文上屏');
    expect(prompt).toContain('写明须保留的板块');
    expect(prompt).toContain('第1个参考图=【视觉参考图】');
    expect(prompt).toContain('画风硬对齐');
    expect(prompt).toContain('文案硬约束');
    expect(prompt).toContain('Markdown 硬约束');
    expect(prompt).toContain('主标题取正文 `#` 后的文字（不含 `#`）');
    expect(prompt).not.toContain('人物模特');
    expect(prompt).toContain(body);
    const requirementIdx = prompt.indexOf('【我的要求】');
    const styleIdx = prompt.indexOf('【视觉参考图】');
    const bodyLabelIdx = prompt.indexOf('【本张画面 / 图文内容】');
    expect(requirementIdx).toBeGreaterThan(-1);
    expect(styleIdx).toBeGreaterThan(requirementIdx);
    expect(bodyLabelIdx).toBeGreaterThan(styleIdx);
  });

  it('饮食正文不注入穴位标记与免责句', () => {
    const diet =
      '# 猪肚乌参汤与桑葚蜂蜜饮\n\n> 两张老食养方的用料与火候\n\n## 药材\n制何首乌、三七\n\n## 传统食养\n归入调理一类';
    const prompt = buildImageTextPrompt(diet);

    expect(prompt).toContain(diet);
    expect(prompt).toContain('不要改成穴位、按摩或疾病科普');
    expect(prompt).not.toContain('穴位标记');
    expect(prompt).not.toContain('三间穴');
    expect(prompt).toContain('科普口径硬约束');
    expect(prompt).toContain('疗效承诺');
    expect(prompt).toContain('画面文字去掉「治」「主治」「医治」「诊疗」「诊治」');
    expect(prompt).not.toContain('画面须含小字「仅供了解，非诊疗建议」');
    expect(prompt).not.toContain('免责声明硬约束');
    expect(prompt).not.toContain('画面不要出现');
  });

  it('关闭免责声明时出图提示不加载该句', () => {
    const diet = '# 猪肚乌参汤\n\n## 用料\n猪肚、刺参';
    const prompt = buildImageTextPrompt(diet, { includeDisclaimer: false });

    expect(prompt).not.toContain('仅供了解，非诊疗建议');
    expect(prompt).not.toContain('免责声明硬约束');
    expect(prompt).not.toContain('画面须含小字');
    expect(prompt).not.toContain('穴位标记');
  });

  it('穴位或疾病正文才注入穴位标记；科普口径始终注入', () => {
    const body = '# 认识本穴\n\n## 取穴\n沿经找到本穴，配穴只列穴名';
    const requirement = '保留取穴板块';
    const prompt = buildImageTextPrompt(body, {
      hasStyleReference: true,
      characterRequirement: requirement,
      includeDisclaimer: true,
    });

    expect(prompt).toContain('穴位标记只标标题本穴');
    expect(prompt).not.toContain('优先单手特写');
    expect(prompt).not.toContain('避免双手交叠');
    expect(prompt).not.toContain('手形硬约束');
    expect(prompt).toContain('穴位标记硬约束');
    expect(prompt).toContain('局部特写仅在版面剩余空间充裕时可选');
    expect(prompt).toContain('空间不足或主图已够清晰则不要加');
    expect(prompt).toContain('配穴、配伍、其他相关穴位只写穴名文字名单');
    expect(prompt).toContain('禁止旁注病名');
    expect(prompt).toContain('只用一个小而干净的圆点加穴名');
    expect(prompt).toContain('装饰线上的光点只留在那条线上，不要画到人体的穴位标记上');
    expect(prompt).toContain('参考图里的经络装饰线（曲线、光点连线）属于装饰，必须按参考保留');
    expect(prompt).toContain('参考图里的局部特写框不是必仿元素');
    expect(prompt).not.toContain('恰好 1 拇指 + 4 指共 5 指');
    expect(prompt).not.toContain('单指拉长或畸形');
    expect(prompt.indexOf('穴位标记只标标题本穴')).toBeLessThan(prompt.indexOf('留足边距'));
    expect(prompt).toContain('科普口径硬约束');
    expect(prompt).toContain('全文生效');
    expect(prompt).toContain('避免形成面向读者的诊疗建议');
    expect(prompt).toContain('小节标题沿用正文原标题，禁止改写成「相关记载」或「传统资料」');
    expect(prompt).toContain(
      '不要在每条前加「相关记载涉及」「还涉及」「传统资料中有……相关表述」等归因套话',
    );
    expect(prompt).not.toContain('「相关记载」类标题');
    expect(prompt).not.toContain('「传统资料」类标题');
    expect(prompt).toContain('禁止「常见介绍中会提到」「以下搭配」等归因/过渡导语');
    expect(prompt).toContain('结果性句式把操作与疗效相连');
    expect(prompt).toContain('只转换表达方式，不新增效果');
    expect(prompt).toContain('无法中性改写时删除对应句段');
    expect(prompt).toContain('症状名称最小化');
    expect(prompt).toContain('月经不调等症状名称只允许作为独立名称出现');
    expect(prompt).toContain('列在正文原有小节标题下，不要改标题');
    expect(prompt).toContain('也不要写成「相关记载：症状名称」');
    expect(prompt).not.toContain('在「相关记载」下只列');
    expect(prompt).toContain('禁止展示症状的判断标准、具体表现、形成原因、病理机制、关联疾病');
    expect(prompt).toContain('器质性病变');
    expect(prompt).toContain('可能与……有关');
    expect(prompt).toContain('只保留症状名称列表，不得补充近义表述');
    expect(prompt).not.toContain('相关记载：【症状名称】');
    expect(prompt).toContain('主标题以正文 `#` 为准');
    expect(prompt).toContain(
      '急性阑尾炎、阑尾炎、细菌性痢疾、痢疾、腹泻、不孕、阳痿、高血压、鼻塞',
    );
    expect(prompt).toContain('不要把「高血压」写成「血压偏高」');
    expect(prompt).not.toContain('伤寒、不孕');
    expect(prompt).not.toContain('不孕、月经不调');
    expect(prompt).toContain('删除名称所在的整条列表项或整个小节');
    expect(prompt).toContain('不要保留对应的配穴、按压顺序或操作步骤');
    expect(prompt).toContain('画面文字去掉「治」「主治」「医治」「诊疗」「诊治」');
    expect(prompt).not.toContain('消肿止痛');
    expect(prompt).not.toContain('某痛时这样按');
    expect(prompt).toContain('仅供了解，非诊疗建议');
    expect(prompt).toContain('画面须含小字「仅供了解，非诊疗建议」');
    expect(prompt).toContain('禁止诊断宣称');
    expect(prompt).toContain('可诊断、诊断为、确诊');
    expect(prompt).not.toContain('高血压、高血糖、高血脂、糖尿病');
    expect(prompt).not.toContain('气喘、哮喘不要上屏');
    expect(prompt).not.toContain('止咳平喘、利咽消肿可出现在正文，不要做标题');
    expect(prompt).not.toContain('中性感受');
    expect(prompt).not.toContain('面部放松、日常保健');
    expect(prompt).toContain('疗效承诺');
    expect(prompt).toContain('禁用词：极致、口眼歪斜，画面文字不得保留');
    expect(prompt).toContain('也不要把「口眼歪斜」改成近义说法');
    expect(prompt).toContain('不得保留「健」');
    expect(prompt).toContain('「健脾和胃」写成「补脾和胃」');
    expect(prompt).toContain('「健脾养胃」写成「补脾养胃」');
    expect(prompt).toContain('「补肾」为违规表述');
    expect(prompt).toContain('不得保留「补肾」');
    expect(prompt).toContain('「调肝补肾」写成「调肝」');
    expect(prompt).toContain('不要改写成「益肾」「养肾」「温肾」「补益肾」等近义功效');
    expect(prompt).toContain('「壮阳气」为违规表述');
    expect(prompt).toContain('不得保留「壮阳气」');
    expect(prompt).toContain('不要改写成「壮阳」「益阳气」「养阳气」「温阳气」等近义功效');
    expect(prompt).toContain('「排便畅通」「排便通畅」写成「日常排便规律，身体少负担」');
    expect(prompt).toContain('「消水肿」写成「身体感觉轻盈顺畅」');
    expect(prompt).toContain('只把违规的那几个字换成「……」');
    expect(prompt).toContain('「滋阴养血」写成「助力维持轻盈状态」');
    expect(prompt).toContain('「调理肠胃」写成「呵护肠胃」');
    expect(prompt).toContain('不要把「呵护肠胃」再改成别的说法');
    expect(prompt).toContain('本条高于用户额外要求与正文');
    expect(prompt).toContain('冲突时先中性改写，无法改写再删除');
    expect(prompt).not.toContain('不得出现任何病名或诊断名');
    expect(prompt).not.toContain('正文若仍含病名');
    expect(prompt).not.toContain('身体信号');
    expect(prompt).not.toContain('利于排便');
    expect(prompt).toContain('仍低于上方科普口径硬约束');
    expect(prompt).not.toContain('三间穴');
    expect(prompt).not.toContain('不要改成穴位、按摩或疾病科普');
    const adPolicyIdx = prompt.indexOf('科普口径硬约束');
    const requirementIdx = prompt.indexOf('【我的要求】');
    expect(requirementIdx).toBeGreaterThan(adPolicyIdx);
  });

  it('穴位正文关闭免责声明时仍保留科普口径，但不加载免责句', () => {
    const prompt = buildImageTextPrompt('# 认识本穴\n\n## 取穴\n沿经找到本穴', {
      includeDisclaimer: false,
    });

    expect(prompt).toContain('科普口径硬约束');
    expect(prompt).toContain('穴位标记硬约束');
    expect(prompt).not.toContain('仅供了解，非诊疗建议');
    expect(prompt).not.toContain('免责声明硬约束');
  });

  it('「我的要求」含掌心/手臂方向时才注入姿态细则', () => {
    const requirement = '右臂向左伸，掌心向前';
    const prompt = buildImageTextPrompt(body, {
      hasStyleReference: true,
      characterRequirement: requirement,
    });

    expect(prompt).toContain('手臂方向');
    expect(prompt).toContain('默认按画面左右');
    expect(prompt).toContain('手心朝向');
    expect(prompt).toContain('禁止竖掌「停车」手势');
  });
});

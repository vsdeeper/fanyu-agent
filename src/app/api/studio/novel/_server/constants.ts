export const WORLDVIEW_FAILED = '世界观设定生成失败，请稍后重试';
export const WORLDVIEW_TRUNCATED = '世界观设定输出被截断，请重试生成';
export const CAST_FAILED = '角色设定生成失败，请稍后重试';
export const CAST_TRUNCATED = '角色设定输出被截断，请重试生成';
export const RESEARCH_FAILED = '选题调研失败，请稍后重试';
export const RESEARCH_TRUNCATED = '选题调研输出被截断，请重试';
export const PLAN_FAILED = '创作方案生成失败，请稍后重试';
export const PLAN_TRUNCATED = '创作方案输出被截断，请重试生成';
export const VOLUMES_FAILED = '卷纲生成失败，请稍后重试';
export const VOLUMES_TRUNCATED = '卷纲输出被截断，请重试生成';
export const VOLUME_CHAPTERS_FAILED = '卷章设计生成失败，请稍后重试';
export const VOLUME_CHAPTERS_TRUNCATED = '卷章设计输出被截断，请重试生成';
export const WRITING_FAILED = '正文生成失败，请稍后重试';
export const WRITING_TRUNCATED = '正文输出被截断，请重试生成';
export const POLISH_FAILED = '润色失败，请稍后重试';
export const POLISH_TRUNCATED = '润色输出被截断，请重试';
export const MISSING_WORLDVIEW_INPUT = '请上传世界观设定';
export const MISSING_RESEARCH_INPUT = '请先完成世界观设定';
export const IDEA_FILE_INVALID = '世界观设定或创作方案无法读取，请重新上传';
export const MISSING_PLAN_INPUT = '请先选定选题';
export const MISSING_CAST_INPUT = '请先完成创作方案并确认选题';
export const MISSING_VOLUMES_INPUT = '请先完成角色设定';
export const MISSING_VOLUME_CHAPTERS_INPUT = '请提供有效的卷信息';
export const MISSING_WRITING_INPUT = '请提供有效的章节写作信息';
export const MISSING_POLISH_INPUT = '请先写好要润色的正文';

/**
 * 豆包 Seed 2.1 最大回答。方舟默认只出 4K；DeepSeek 的 384K 超出方舟上限。
 * 官方「256k」按 256×1024。lite 与 pro 相同。
 */
export const NOVEL_ARK_WRITING_MAX_OUTPUT_TOKENS = 262_144;

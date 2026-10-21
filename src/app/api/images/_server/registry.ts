import type { ImageModelProfile } from './types';

export function listImageModels(): ImageModelProfile[] {
  return [
    {
      id: 'doubao-seedream-4-5-251128',
      provider: 'ark',
      capabilities: ['t2i', 'i2i'],
      label: 'Seedream 4.5',
      description:
        '方舟 Seedream 4.5，2K/4K 档位、性价比高；生图质量较 Gemini/GPT Image 略逊，艺术感与设计完成度一般，适合对设计要求不高、追求稳定省钱的日常配图与批量出图。',
    },
    {
      id: 'doubao-seedream-5-0-lite-260128',
      provider: 'ark',
      capabilities: ['t2i', 'i2i'],
      label: 'Seedream',
      description:
        '方舟新一代轻量版，生成更快、成本更低；画质同样较主力模型略逊，适合快速批量、草图占位等对质量要求不高的普通场景。',
    },
    {
      id: 'gemini-3.1-flash-lite-image',
      provider: 'laozhang',
      capabilities: ['t2i', 'i2i'],
      label: 'Gemini Flash Lite Image',
      description:
        'Nano Banana 系列轻量档，速度最快、成本最低，恒定 1K；画质较主力略减，适合草图预览、占位图与低要求简图。',
    },
    {
      id: 'gemini-3.1-flash-image',
      provider: 'laozhang',
      capabilities: ['t2i', 'i2i'],
      label: 'Gemini Flash Image',
      description:
        '谷歌 Nano Banana 2，设计出图主力之一；擅长动漫插画、艺术风格化与色彩表达，画面更有手绘质感与情绪，出图更快（约 5–10 秒）且成本更低，支持 4K 与多角色一致性；适合艺术插画、创意设计、大胆配色的表现力画面。',
    },
    {
      id: 'gpt-image-2.5-flare',
      provider: 'laozhang',
      capabilities: ['t2i', 'i2i'],
      label: 'GPT Image 2.5 Flare（官转）',
      description:
        'OpenAI 官转，按 token 计费，缺省质量 high。速度优先的日常出图；写实、指令遵从与中/日文文字渲染强，支持透明背景。适合要稳定供给的电商产品图、海报与 UI。',
    },
    {
      id: 'gpt-image-2.5-sunburst',
      provider: 'laozhang',
      capabilities: ['t2i', 'i2i'],
      label: 'GPT Image 2.5 Sunburst（官转）',
      description:
        'OpenAI 官转，按 token 计费，缺省质量 high。编辑精度优先；在保留源图主体的前提下做局部修改与文字替换，支持 mask 与透明背景。适合多轮改图与精修。',
    },
    {
      id: 'gpt-image-2.5-flare-vip',
      provider: 'laozhang',
      capabilities: ['t2i', 'i2i'],
      label: 'GPT Image 2.5 Flare VIP（官逆）',
      description:
        'OpenAI 官逆按次线路，速度优先。写实、指令遵从与文字渲染强，支持透明背景；质量档位为渠道行为。适合成本敏感的日常出图，供给紧张时改用官转。',
    },
    {
      id: 'gpt-image-2.5-sunburst-vip',
      provider: 'laozhang',
      capabilities: ['t2i', 'i2i'],
      label: 'GPT Image 2.5 Sunburst VIP（官逆）',
      description:
        'OpenAI 官逆按次线路，编辑精度优先。适合多轮改图与去底；mask 不保证只改蒙版区。供给紧张时改用官转 Sunburst。',
    },
    {
      id: 'gpt-image-2.5-web',
      provider: 'laozhang',
      capabilities: ['t2i', 'i2i'],
      label: 'GPT Image 2.5 网页版',
      description:
        '老张网页版按次线路，不能指定 Flare 或 Sunburst。支持生成与编辑；质量五档、尺寸 1K/2K/4K，档位不改单价。',
    },
  ];
}

export function getImageModelProfile(modelId: string): ImageModelProfile | undefined {
  const normalized = modelId.trim();
  return listImageModels().find((item) => item.id === normalized);
}

/**
 * 解析用户显式选择的模型；供有固定模型下拉的工作台类入口使用。
 */
export function resolveExplicitImageModelId(requestedModelId: string | undefined): string | null {
  const normalized = requestedModelId?.trim();
  if (!normalized) return null;
  return getImageModelProfile(normalized) ? normalized : null;
}

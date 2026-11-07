/**
 * 正文已经写完、但没有可点选项时，再要一次 JSON。
 * 不重写正文，避免把已展示的调研换成另一篇。
 */
export const CHOICE_REPAIR_INSTRUCTIONS = `只输出一个 JSON 代码块，不要写正文，不要解释格式。

\`\`\`json
{
  "options": [
    { "id": "1", "title": "一句话标题", "detail": "该项的具体内容" }
  ]
}
\`\`\`

从给定正文里归纳 3～5 个可点选的方向。id 用短字符串且不重复。title 是一句可点选的标题。detail 写该项的具体内容。`;

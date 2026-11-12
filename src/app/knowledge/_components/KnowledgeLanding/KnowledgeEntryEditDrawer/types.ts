/** 编辑表单的字段 */
export type KnowledgeEntryEditValues = {
  title: string;
  content: string;
};

/** 提交给 PATCH 的改动，只带变化的字段 */
export type KnowledgeEntryPatch = Partial<KnowledgeEntryEditValues>;

import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

export const chats = sqliteTable('chats', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const imageAssets = sqliteTable('image_assets', {
  id: text('id').primaryKey(),
  chatId: text('chat_id')
    .notNull()
    .references(() => chats.id, { onDelete: 'cascade' }),
  parentId: text('parent_id'),
  modelId: text('model_id').notNull(),
  prompt: text('prompt').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  chatId: text('chat_id')
    .notNull()
    .references(() => chats.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  ord: integer('ord').notNull(),
  /** 完整 UIMessage JSON，避免拆 parts 丢 reasoning / source-url 等字段 */
  data: text('data').notNull(),
});

export const ecommerceTasks = sqliteTable('ecommerce_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  taskType: text('task_type').notNull(),
  workflowVersion: integer('workflow_version').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const ecommerceTaskSteps = sqliteTable(
  'ecommerce_task_steps',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => ecommerceTasks.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    snapshotVersion: integer('snapshot_version').notNull(),
    data: text('data').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.stepKey] })],
);

export const ecommerceTaskAssets = sqliteTable('ecommerce_task_assets', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => ecommerceTasks.id, { onDelete: 'cascade' }),
  stepKey: text('step_key').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

export const productRetouchTasks = sqliteTable('product_retouch_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  workflowVersion: integer('workflow_version').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const productRetouchTaskSteps = sqliteTable(
  'product_retouch_task_steps',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => productRetouchTasks.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    snapshotVersion: integer('snapshot_version').notNull(),
    data: text('data').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.stepKey] })],
);

export const productRetouchTaskAssets = sqliteTable('product_retouch_task_assets', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => productRetouchTasks.id, { onDelete: 'cascade' }),
  stepKey: text('step_key').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

export const productModelTasks = sqliteTable('product_model_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  workflowVersion: integer('workflow_version').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const productModelTaskSteps = sqliteTable(
  'product_model_task_steps',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => productModelTasks.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    snapshotVersion: integer('snapshot_version').notNull(),
    data: text('data').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.stepKey] })],
);

export const productModelTaskAssets = sqliteTable('product_model_task_assets', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => productModelTasks.id, { onDelete: 'cascade' }),
  stepKey: text('step_key').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

export const businessAnalysisTasks = sqliteTable('business_analysis_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  workflowVersion: integer('workflow_version').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const businessAnalysisTaskSteps = sqliteTable(
  'business_analysis_task_steps',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => businessAnalysisTasks.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    snapshotVersion: integer('snapshot_version').notNull(),
    data: text('data').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.stepKey] })],
);

export const businessAnalysisTaskAssets = sqliteTable('business_analysis_task_assets', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => businessAnalysisTasks.id, { onDelete: 'cascade' }),
  stepKey: text('step_key').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

export const imageTextTasks = sqliteTable('image_text_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  workflowVersion: integer('workflow_version').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const imageTextTaskSteps = sqliteTable(
  'image_text_task_steps',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => imageTextTasks.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    snapshotVersion: integer('snapshot_version').notNull(),
    data: text('data').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.stepKey] })],
);

export const imageTextTaskAssets = sqliteTable('image_text_task_assets', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => imageTextTasks.id, { onDelete: 'cascade' }),
  stepKey: text('step_key').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

export const novelTasks = sqliteTable('novel_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  workflowVersion: integer('workflow_version').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const novelTaskSteps = sqliteTable(
  'novel_task_steps',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => novelTasks.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    snapshotVersion: integer('snapshot_version').notNull(),
    data: text('data').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.stepKey] })],
);

export const novelTaskAssets = sqliteTable('novel_task_assets', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => novelTasks.id, { onDelete: 'cascade' }),
  stepKey: text('step_key').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

export const longArticleTasks = sqliteTable('long_article_tasks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  workflowVersion: integer('workflow_version').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const longArticleTaskSteps = sqliteTable(
  'long_article_task_steps',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => longArticleTasks.id, { onDelete: 'cascade' }),
    stepKey: text('step_key').notNull(),
    snapshotVersion: integer('snapshot_version').notNull(),
    data: text('data').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.stepKey] })],
);

export const longArticleTaskAssets = sqliteTable('long_article_task_assets', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => longArticleTasks.id, { onDelete: 'cascade' }),
  stepKey: text('step_key').notNull(),
  kind: text('kind').notNull(),
  fileName: text('file_name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: text('created_at').notNull(),
});

/**
 * 工作室后台生图作业。多个产品共用一张表，故 task_id 是跨产品任务表的多态引用，
 * 外键表达不了这种指向，故不建 FK —— 删除任务时由各产品 task-runtime 显式删作业行。
 */
/**
 * 全局音色。不挂工作流，删工作流不会删这里。
 * voice_id 是供应商侧的音色，preview 只是本地试听文件。
 */
export const speechVoices = sqliteTable(
  'speech_voices',
  {
    id: text('id').primaryKey(),
    provider: text('provider').notNull(),
    modelId: text('model_id').notNull(),
    name: text('name').notNull(),
    voiceId: text('voice_id').notNull(),
    previewAssetId: text('preview_asset_id'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('speech_voices_provider_name_unique').on(table.provider, table.name),
    uniqueIndex('speech_voices_voice_id_unique').on(table.voiceId),
  ],
);

/** AI 工作流定义。graph 为节点与连线 JSON，不含供应商密钥。 */
export const workflows = sqliteTable('workflows', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  graph: text('graph').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** 工作流的一次运行。停在确认节点时靠它恢复，不存供应商密钥。 */
export const workflowRuns = sqliteTable(
  'workflow_runs',
  {
    id: text('id').primaryKey(),
    workflowId: text('workflow_id')
      .notNull()
      .references(() => workflows.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    inputs: text('inputs').notNull(),
    nodeOutputs: text('node_outputs').notNull(),
    pausedNodeId: text('paused_node_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('workflow_runs_workflow_id_idx').on(table.workflowId)],
);

/** AI 工作室。一条工作室绑定一条工作流，绑定期间该工作流不能改、不能删。 */
export const aiStudios = sqliteTable(
  'ai_studios',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    workflowId: text('workflow_id')
      .notNull()
      .references(() => workflows.id, { onDelete: 'restrict' }),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('ai_studios_workflow_id_idx').on(table.workflowId)],
);

/** AI 工作室里的一次生产任务。输入和节点产出都在这里，不含供应商密钥。 */
export const aiStudioTasks = sqliteTable(
  'ai_studio_tasks',
  {
    id: text('id').primaryKey(),
    studioId: text('studio_id')
      .notNull()
      .references(() => aiStudios.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    inputs: text('inputs').notNull(),
    status: text('status').notNull(),
    nodeOutputs: text('node_outputs').notNull(),
    pausedNodeId: text('paused_node_id'),
    activeNodeId: text('active_node_id'),
    error: text('error'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('ai_studio_tasks_studio_id_idx').on(table.studioId)],
);

export const studioJobs = sqliteTable(
  'studio_jobs',
  {
    id: text('id').primaryKey(),
    /** 与资产磁盘段一致：ecommerce / product-model / product-retouch / business-analysis / image-text / novel / long-article */
    product: text('product').notNull(),
    taskId: text('task_id').notNull(),
    stepKey: text('step_key').notNull(),
    kind: text('kind').notNull(),
    status: text('status').notNull(),
    /** JSON：{ events, pending }，见 api/studio/_shared/job-types.ts */
    data: text('data').notNull(),
    error: text('error'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    finishedAt: text('finished_at'),
  },
  (table) => [
    index('studio_jobs_task_created_idx').on(table.taskId, table.createdAt),
    index('studio_jobs_status_idx').on(table.status),
  ],
);

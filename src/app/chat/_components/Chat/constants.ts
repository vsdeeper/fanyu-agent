/** 等待首包时占位 assistant 气泡的 key（submitted 阶段 SDK 尚未追加 assistant 消息） */
export const AWAITING_ASSISTANT_BUBBLE_KEY = '__awaiting-assistant__';

/** 用户气泡根节点标记，供右侧锚点按消息 id 定位 */
export const USER_MESSAGE_ANCHOR_ATTR = 'data-user-message-id';

/** 对话根节点标记。锚点在首帧 ref 尚未挂上时用它找到滚动容器 */
export const CHAT_ROOT_ATTR = 'data-chat-root';

/** 气泡角色布局配置；variant 默认即为 filled，与文档「filled - corner right」一致 */
export const bubbleRole = {
  user: {
    placement: 'end' as const,
    shape: 'corner' as const,
  },
  ai: {
    placement: 'start' as const,
    variant: 'borderless' as const,
  },
};

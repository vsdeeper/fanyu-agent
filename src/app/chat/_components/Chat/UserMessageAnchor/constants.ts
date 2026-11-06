/** 气泡顶边与消息区上沿的目标间距 */
export const USER_ANCHOR_TOP_GAP = 16;

/** 整条露出时，气泡底边与输入区上沿之间留出的间距 */
export const USER_ANCHOR_BOTTOM_GAP = 12;

/**
 * 写在对话根节点上。消息列表 padding-bottom 会加上它，
 * 这样任意一条用户消息都能滚到上沿，而平时贴底仍只留输入区高度。
 */
export const ANCHOR_SCROLL_SPACER_VAR = '--anchor-scroll-spacer';

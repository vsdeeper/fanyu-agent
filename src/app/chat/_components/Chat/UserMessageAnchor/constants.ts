/** 气泡顶边与消息区上沿的目标间距 */
export const USER_ANCHOR_TOP_GAP = 16;

/** 整条露出时，气泡底边与输入区上沿之间留出的间距 */
export const USER_ANCHOR_BOTTOM_GAP = 12;

/**
 * 写在对话根节点上。消息列表 padding-bottom 会加上它，
 * 这样任意一条用户消息都能滚到上沿，而平时贴底仍只留输入区高度。
 */
export const ANCHOR_SCROLL_SPACER_VAR = '--anchor-scroll-spacer';

/**
 * 高亮刻度贴在锚点可视区第一条或最后一条时，向该侧再露出的相邻条数。
 * 只把高亮行滚进视口时，它会停在边缘，滚动对话也看不出前面或后面还有刻度。
 */
export const TICK_RAIL_EDGE_CONTEXT = 1;

/**
 * 矮屏。输入区占掉大半高度，刻度改成贴顶铺开，才能看见后面一列。
 * 样式里的 max-height 断点与这条查询保持一致。
 */
export const SHORT_VIEWPORT_QUERY = '(max-height: 900px)';

/** 矮屏时高亮行上方保留的刻度条数，其余高度留给后面的刻度 */
export const TICK_RAIL_SHORT_LEAD = 2;

/** 刻度条滚动过渡时长。太短的位移用下限，避免一下跳过去看不清 */
export const TICK_RAIL_SCROLL_MIN_MS = 360;

export const TICK_RAIL_SCROLL_MAX_MS = 480;

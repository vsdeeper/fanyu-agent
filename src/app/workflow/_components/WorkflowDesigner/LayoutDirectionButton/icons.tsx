/**
 * 排布方向图标。
 * 控件里的 svg 最大只有 12px。antd 线框图标笔画不到 1px，缩下去会被抗锯齿成浅灰，和放大、锁定对不齐。
 * 笔画按 xyflow 自带按钮的粗细来画，颜色跟着按钮的 currentColor。
 */

/** 横向排布：左右两格。当前是竖向时显示，表示切到横向。 */
export function HorizontalLayoutIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <path fillRule="evenodd" d="M0 8h14v16H0V8zm4 4h6v8H4v-8zM18 8h14v16H18V8zm4 4h6v8h-6v-8z" />
    </svg>
  );
}

/** 竖向排布：上下两格。当前是横向时显示，表示切到竖向。 */
export function VerticalLayoutIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <path fillRule="evenodd" d="M8 0h16v14H8V0zm4 4h8v6h-8V4zM8 18h16v14H8V18zm4 4h8v6h-8v-6z" />
    </svg>
  );
}

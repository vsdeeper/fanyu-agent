/** 滑块上要显示的数。表单还没挂上时用打开弹窗时的值。 */
export function shownNumber(current: number | undefined, fallback: number): number {
  return typeof current === 'number' && Number.isFinite(current) ? current : fallback;
}

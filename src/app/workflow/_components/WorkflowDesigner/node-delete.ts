const CONFIRM_EVENT = 'workflow-confirm-node-delete';

let armed = false;

/** 用户已在确认框里点过删除，下一次画布删除放行。 */
export function armNodeDelete(): void {
  armed = true;
}

/** 取出并清掉确认标记。还没确认时返回 false。 */
export function consumeNodeDelete(): boolean {
  if (!armed) return false;
  armed = false;
  return true;
}

/** 让这些节点弹出删除确认。点按钮和按删除键都走这里。 */
export function requestNodeDeleteConfirm(ids: string[]): void {
  window.dispatchEvent(new CustomEvent<string[]>(CONFIRM_EVENT, { detail: ids }));
}

/** 订阅某个节点的删除确认请求，返回取消订阅。 */
export function subscribeNodeDeleteConfirm(id: string, open: () => void): () => void {
  const handler = (event: Event) => {
    const ids = (event as CustomEvent<string[]>).detail;
    if (ids.includes(id)) open();
  };
  window.addEventListener(CONFIRM_EVENT, handler);
  return () => window.removeEventListener(CONFIRM_EVENT, handler);
}

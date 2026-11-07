import 'server-only';

const callbacks: Array<() => void> = [];
let installed = false;

/**
 * 进程收到 SIGINT 或 SIGTERM 时调用。
 * 多个模块必须共用这一个监听器：各自再挂一个的话，Node 不再默认退出，
 * 而每边都看到「不止自己一个监听器」，谁也不会补发信号。
 */
export function onProcessSignal(callback: () => void): void {
  callbacks.push(callback);
  if (installed) return;
  installed = true;

  const onSignal = (signal: NodeJS.Signals) => {
    for (const fn of callbacks) fn();
    if (process.listenerCount(signal) === 1) {
      process.removeListener(signal, onSignal);
      process.kill(process.pid, signal);
    }
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
}

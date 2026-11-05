import { useCallback, useEffect, useRef } from 'react';
import { App } from 'antd';
import { AUTOSAVE_INTERVAL_MS, AUTOSAVE_OK } from '../constants';

type UseWorkflowAutosaveOptions = {
  enabled: boolean;
  snapshot: string;
  /** 有变化时入库。成功返回已入库快照，跳过或失败返回 null。 */
  save: () => Promise<string | null>;
};

/**
 * 每 30 秒比较当前快照和上次入库内容。
 * 相同、尚未记下基线、或上一次保存还在进行时不请求、不提示。
 */
export function useWorkflowAutosave({ enabled, snapshot, save }: UseWorkflowAutosaveOptions) {
  const { message } = App.useApp();
  const savedRef = useRef<string | null>(null);
  const snapshotRef = useRef(snapshot);
  const saveRef = useRef(save);
  const messageRef = useRef(message);
  const inflightRef = useRef(false);

  useEffect(() => {
    snapshotRef.current = snapshot;
    saveRef.current = save;
    messageRef.current = message;
  }, [message, save, snapshot]);

  const remember = useCallback((next: string) => {
    savedRef.current = next;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      const current = snapshotRef.current;
      if (inflightRef.current || savedRef.current === null || current === savedRef.current) return;
      inflightRef.current = true;
      void saveRef
        .current()
        .then((stored) => {
          if (!stored) return;
          savedRef.current = stored;
          messageRef.current.success(AUTOSAVE_OK);
        })
        .finally(() => {
          inflightRef.current = false;
        });
    }, AUTOSAVE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [enabled]);

  return { remember };
}

'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { EMPTY_CANVAS, type RunCanvas } from './run-canvas';

const RunCanvasContext = createContext<RunCanvas>(EMPTY_CANVAS);

type RunCanvasProviderProps = {
  value: RunCanvas;
  children: ReactNode;
};

/** 节点和连线类型表是稳定引用，运行阶段不能塞进会落库的 data，用上下文传给画布。 */
export function RunCanvasProvider({ value, children }: RunCanvasProviderProps) {
  return <RunCanvasContext.Provider value={value}>{children}</RunCanvasContext.Provider>;
}

export function useRunCanvas(): RunCanvas {
  return useContext(RunCanvasContext);
}

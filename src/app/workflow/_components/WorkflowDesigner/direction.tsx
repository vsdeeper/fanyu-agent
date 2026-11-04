'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { WorkflowDirection } from '@/app/api/workflow/_shared/types';

const WorkflowDirectionContext = createContext<WorkflowDirection>('horizontal');

type WorkflowDirectionProviderProps = {
  direction: WorkflowDirection;
  children: ReactNode;
};

/** 节点类型表是稳定引用，排布方向不能塞进节点 props，用上下文传给连线点。 */
export function WorkflowDirectionProvider({ direction, children }: WorkflowDirectionProviderProps) {
  return (
    <WorkflowDirectionContext.Provider value={direction}>
      {children}
    </WorkflowDirectionContext.Provider>
  );
}

export function useWorkflowDirection(): WorkflowDirection {
  return useContext(WorkflowDirectionContext);
}

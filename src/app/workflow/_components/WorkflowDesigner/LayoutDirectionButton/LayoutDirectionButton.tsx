'use client';

import { useEffect, useRef } from 'react';
import { BorderHorizontalOutlined, BorderVerticleOutlined } from '@ant-design/icons';
import { ControlButton, useReactFlow } from '@xyflow/react';
import type { WorkflowDirection } from '@/app/api/workflow/_shared/types';

type LayoutDirectionButtonProps = {
  direction: WorkflowDirection;
  nonce: number;
  onToggle: () => void;
};

/** 左下角控件里的排布切换。切完等坐标提交后再适配视口，避免还按旧位置缩放。 */
export default function LayoutDirectionButton({
  direction,
  nonce,
  onToggle,
}: LayoutDirectionButtonProps) {
  const { fitView } = useReactFlow();
  const skip = useRef(true);
  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    void fitView();
  }, [nonce, fitView]);

  const label = direction === 'vertical' ? '横向显示' : '竖向显示';
  return (
    <ControlButton onClick={onToggle} title={label} aria-label={label}>
      {direction === 'vertical' ? <BorderHorizontalOutlined /> : <BorderVerticleOutlined />}
    </ControlButton>
  );
}

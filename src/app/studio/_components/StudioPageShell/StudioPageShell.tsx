import type { ReactNode } from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useRouter } from 'next/navigation';
import { STUDIO_PATH } from '@/components/AppLayout/constants';
import PageShell from '@/components/AppLayout/PageShell';

type StudioPageShellProps = {
  title: string;
  children: ReactNode;
};

/** 工作室列表页壳：返回工作室 + 通用 PageShell。 */
export default function StudioPageShell({ title, children }: StudioPageShellProps) {
  const router = useRouter();
  return (
    <PageShell
      title={title}
      leading={
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          shape="circle"
          aria-label="返回工作室"
          onClick={() => router.push(STUDIO_PATH)}
        />
      }
    >
      {children}
    </PageShell>
  );
}

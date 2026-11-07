import AiStudioRun from '../../_components/AiStudioRun/AiStudioRun';

type PageProps = {
  params: Promise<{ studioId: string; taskId: string }>;
};

/** 一次任务的使用页：左栏输入，右栏节点产出。 */
export default async function AiStudioRunPage({ params }: PageProps) {
  const { studioId, taskId } = await params;
  return <AiStudioRun studioId={studioId} taskId={taskId} />;
}

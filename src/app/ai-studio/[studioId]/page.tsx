import AiStudioTaskList from '../_components/AiStudioTaskList/AiStudioTaskList';

type PageProps = {
  params: Promise<{ studioId: string }>;
};

/** 某个 AI 工作室的任务列表。 */
export default async function AiStudioTasksPage({ params }: PageProps) {
  const { studioId } = await params;
  return <AiStudioTaskList studioId={studioId} />;
}

import WorkflowDesigner from '../_components/WorkflowDesigner/WorkflowDesigner';

type PageProps = {
  params: Promise<{ id: string }>;
};

/** 打开一条工作流的画布。数据由设计器请求，不在这里读库。 */
export default async function WorkflowDesignerPage({ params }: PageProps) {
  const { id } = await params;
  return <WorkflowDesigner workflowId={id} />;
}

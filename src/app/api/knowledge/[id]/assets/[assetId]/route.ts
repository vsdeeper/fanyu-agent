import { serveKnowledgeAsset } from '@/app/api/knowledge/_server/serve-asset';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string; assetId: string }> };

export async function GET(_req: Request, context: RouteContext) {
  const { id, assetId } = await context.params;
  return serveKnowledgeAsset(id, assetId);
}

import { handleSearch } from '@/app/api/knowledge/_server/handle-search';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handleSearch(req);
}

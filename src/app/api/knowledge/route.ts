import { handleCreateEntry, handleListEntries } from '@/app/api/knowledge/_server/handle-entries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: Request) {
  return handleListEntries(req);
}

export async function POST(req: Request) {
  return handleCreateEntry(req);
}

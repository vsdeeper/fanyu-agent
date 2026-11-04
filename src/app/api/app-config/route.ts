import { handleGetAppConfig } from './_server/handle-get';
import { handlePutAppConfig } from './_server/handle-put';

export function GET() {
  return handleGetAppConfig();
}

export function PUT(req: Request) {
  return handlePutAppConfig(req);
}

import 'server-only';

import { parseProviderConfigs } from '@/app/api/chat/_shared/chat-settings';
import { parseUserLocation } from '@/app/api/geo/_server/parse-request';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';
import { SERVICE_UNAVAILABLE_MESSAGE, WORKFLOW_NOT_FOUND_MESSAGE } from '../_shared/constants';
import { executeWorkflow, WorkflowAbortedError, WorkflowExecutionError } from '../_shared/execute';
import { getWorkflow } from './store';
import { runWorkflowLlm } from './run-llm';

function parseInputs(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const inputs: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string') return null;
    inputs[key] = value;
  }
  return inputs;
}

/**
 * POST /api/workflow/[id]/run
 * 成功时返回 SSE：node-start、text-delta、node-end、done、error。
 */
export async function handleRunWorkflow(id: string, req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }

  const body = json as { providerConfigs?: unknown; inputs?: unknown; userLocation?: unknown };
  const configs = parseProviderConfigs(body.providerConfigs);
  if (!configs.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, configs.message, 400);
  const inputs = parseInputs(body.inputs);
  if (!inputs) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  const userLocation = parseUserLocation(body.userLocation);

  const detail = getWorkflow(id);
  if (!detail) return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, WORKFLOW_NOT_FOUND_MESSAGE, 404);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      try {
        const result = await executeWorkflow({
          graph: detail.graph,
          inputs,
          signal: req.signal,
          onNodeStart: (nodeId) => send('node-start', { nodeId }),
          onNodeEnd: (nodeId, outputs) => send('node-end', { nodeId, outputs }),
          runLlm: (args) =>
            runWorkflowLlm({
              ...args,
              providerConfigs: configs.providerConfigs,
              userLocation,
              signal: req.signal,
              onDelta: (delta) => send('text-delta', { nodeId: args.nodeId, delta }),
            }),
        });
        send('done', { outputs: result.outputs });
      } catch (err) {
        if (req.signal.aborted || err instanceof WorkflowAbortedError) return;
        const message =
          err instanceof WorkflowExecutionError ? err.message : SERVICE_UNAVAILABLE_MESSAGE;
        if (!(err instanceof WorkflowExecutionError)) console.error('[workflow] run failed', err);
        send('error', { message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}

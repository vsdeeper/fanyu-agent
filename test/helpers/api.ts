import { expect, vi } from 'vitest';

export type ApiEnvelope<T> = {
  code: number;
  message: string;
  data: T | null;
};

/**
 * 解析统一 JSON 信封，并带上 HTTP status。
 */
export async function readEnvelope<T>(res: Response): Promise<ApiEnvelope<T> & { status: number }> {
  const body = (await res.json()) as ApiEnvelope<T>;
  return { ...body, status: res.status };
}

/** 断言成功信封（code 0）并返回 data。 */
export async function expectOk<T>(res: Response): Promise<T> {
  const body = await readEnvelope<T>(res);
  expect(body.status).toBe(200);
  expect(body.code).toBe(0);
  expect(body.message).toBe('ok');
  return body.data as T;
}

/** 断言失败信封：业务码、HTTP 状态、data 为 null。 */
export async function expectFail(res: Response, code: number, status: number): Promise<string> {
  const body = await readEnvelope<null>(res);
  expect(body.status).toBe(status);
  expect(body.code).toBe(code);
  expect(body.data).toBeNull();
  return body.message;
}

/** 替换全局 fetch。调用方在用例结束时 vi.unstubAllGlobals()。 */
export function stubFetch(impl: typeof fetch): void {
  vi.stubGlobal('fetch', impl);
}

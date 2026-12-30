import type {
  IDataObject,
  IExecuteFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

export interface RestRequestOptions {
  method: IHttpRequestMethods;
  path: string;
  itemIndex: number;
  body?: IDataObject;
  qs?: IDataObject;
  idempotencyKey?: string;
  expectText?: boolean;
  timeoutMs?: number;
}

export function normalizeBaseUrl(rawUrl: unknown): string {
  const cleaned = String(rawUrl || 'https://aisflows.com/api/decadre')
    .trim()
    .replace(/\/+$/, '');
  if (!cleaned.startsWith('https://')) {
    throw new Error('DeCadre API Base URL must start with https://');
  }
  return cleaned;
}

export function normalizeRestPayload(raw: unknown, expectText = false): IDataObject {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as IDataObject;
  }
  if (Array.isArray(raw)) {
    return { items: raw as IDataObject[] };
  }
  const text = String(raw ?? '');
  if (!expectText && text.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as IDataObject;
      }
    } catch {
      // Return as text fallback below
    }
  }
  return { content: text };
}

export async function deCadreApiRequest(
  ctx: IExecuteFunctions,
  opts: RestRequestOptions,
): Promise<IDataObject> {
  const credentials = await ctx.getCredentials('deCadreApi', opts.itemIndex);
  let baseUrl: string;
  try {
    baseUrl = normalizeBaseUrl(credentials.baseUrl);
  } catch (error) {
    throw new NodeOperationError(
      ctx.getNode(),
      error instanceof Error ? error.message : String(error),
      { itemIndex: opts.itemIndex },
    );
  }

  const headers: IDataObject = {
    Accept: opts.expectText ? 'text/plain, text/markdown, application/json, */*' : 'application/json',
  };
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (opts.idempotencyKey && opts.idempotencyKey.trim()) {
    headers['Idempotency-Key'] = opts.idempotencyKey.trim();
  }

  const cleanPath = opts.path.startsWith('/') ? opts.path : `/${opts.path}`;
  const reqOptions: IHttpRequestOptions = {
    method: opts.method,
    url: `${baseUrl}${cleanPath}`,
    headers,
    qs: opts.qs,
    body: opts.body,
    json: !opts.expectText,
    timeout: opts.timeoutMs ?? 30000,
  };

  try {
    const raw = await ctx.helpers.httpRequestWithAuthentication.call(
      ctx,
      'deCadreApi',
      reqOptions,
    );
    return normalizeRestPayload(raw, Boolean(opts.expectText));
  } catch (error) {
    throw new NodeApiError(ctx.getNode(), error as JsonObject, { itemIndex: opts.itemIndex });
  }
}

export async function sleepMs(ms: number): Promise<void> {
  const bounded = Math.max(0, Math.min(30000, Math.floor(ms)));
  await sleep(bounded);
}

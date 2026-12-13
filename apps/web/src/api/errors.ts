import type { components } from './generated/openapi';

export type ErrorCode = components['schemas']['ErrorCode'];
export type ErrorDetail = components['schemas']['ErrorDetail'];

/**
 * A failed API call. `response`: the API answered (with the error envelope when `code` is set); `network`: no
 * answer; `timeout`: no answer in time. `requestId` is shown on error panels for support.
 */
export class ApiError extends Error {
  constructor(
    readonly kind: 'response' | 'network' | 'timeout',
    readonly status: number,
    readonly code?: ErrorCode,
    message: string = code ?? kind,
    readonly requestId?: string,
    readonly details: readonly ErrorDetail[] = [],
    /** 429 and 503: seconds to wait before trying again. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Envelope = { code: ErrorCode; message: string; request_id: string; details: ErrorDetail[] };

function envelope(body: unknown): Envelope | undefined {
  if (typeof body !== 'object' || body === null || !('error' in body)) return undefined;
  const error = (body as { error: unknown }).error;
  if (typeof error !== 'object' || error === null) return undefined;
  const { code, message, request_id, details } = error as Record<string, unknown>;
  if (typeof code !== 'string' || typeof message !== 'string' || typeof request_id !== 'string' || !Array.isArray(details)) {
    return undefined;
  }
  return error as Envelope;
}

/** Retry-After in seconds (a number or an HTTP date); undefined when absent or not valid. */
export function retryAfterSeconds(headers: Headers, now = Date.now()): number | undefined {
  const value = headers.get('Retry-After')?.trim();
  if (!value) return undefined;
  if (/^\d+$/.test(value)) return Number(value);
  if (!/[a-z]/i.test(value)) return undefined;
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.round((date - now) / 1000));
}

/** The typed error of a response that is not 2xx, from its parsed body. */
export function apiErrorFrom(status: number, headers: Headers, body: unknown): ApiError {
  const error = envelope(body);
  return new ApiError(
    'response',
    status,
    error?.code,
    error?.message,
    error?.request_id,
    error?.details ?? [],
    retryAfterSeconds(headers),
  );
}

/** The error code of a response body, or undefined. */
export function errorCode(body: unknown): ErrorCode | undefined {
  return envelope(body)?.code;
}

import { setTimeout as sleep } from 'node:timers/promises';

/**
 * A dependency-free GitHub REST client for workflow scripts, and the rule
 * that decides whether a failed request is worth repeating.
 */

const NETWORK_CODES =
  /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EPIPE|UND_ERR_\w+)$/;

export class HttpError extends Error {
  constructor(
    status,
    statusText,
    { method, path, requestId, body, retryAfter } = {}
  ) {
    super(`HTTP ${status} ${statusText || ''}`.trim());
    this.name = 'HttpError';
    Object.assign(this, { status, method, path, requestId, body, retryAfter });
  }

  static download(response, path) {
    return new HttpError(response.status, `retrieving ${path}`, {
      retryAfter: response.headers?.get('retry-after'),
    });
  }
}

/**
 * Whether a later attempt can succeed: HTTP 429 and 5xx, request timeouts and
 * network failures. Every other HTTP status is a refusal.
 * @param {unknown} error
 */
export function isTransient(error) {
  if (error instanceof HttpError) {
    return error.status === 429 || error.status >= 500;
  }
  const chain = [];
  for (let item = error; item && !chain.includes(item); item = item.cause) {
    chain.push(item);
  }
  return chain.some(
    (item) =>
      item.name === 'TimeoutError' ||
      NETWORK_CODES.test(String(item.code ?? '')) ||
      (item.name === 'TypeError' && /fetch failed/i.test(item.message))
  );
}

// Truncated CLI replies may hide an HTTP error. Only read paths use this rule.
function isTransientReadReply(message) {
  return /(?:\bHTTP[ /]+|\bstatus(?: code)?[ :]+)(?:429|5\d\d)\b|unexpected end of JSON input|connection (?:reset|refused)|\b(?:ECONNRESET|ETIMEDOUT)\b|timed? out|TLS handshake timeout|unexpected EOF/i.test(
    message
  );
}

function retryDelay(error, attempt, delayMs) {
  const backoff = 2 ** (attempt - 1);
  const minimum = delayMs * backoff;
  if (!(error instanceof HttpError)) {
    return minimum;
  }
  const value = error.retryAfter?.trim();
  const requested = /^\d+$/.test(value)
    ? Number(value) * 1000
    : Date.parse(value) - Date.now();
  if (requested >= 0) {
    // Respect the server delay within the read budget.
    if (requested > 60_000) {
      throw error;
    }
    return Math.max(minimum, requested);
  }
  return error.status === 429 ? Math.max(minimum, 10_000 * backoff) : minimum;
}

export async function retryRead(
  operation,
  { attempts = 3, delayMs = 500, sleepFn = sleep, trace } = {}
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (
        attempt >= attempts ||
        !(
          isTransient(error) ||
          (!(error instanceof HttpError) &&
            isTransientReadReply(error?.message ?? ''))
        )
      ) {
        throw error;
      }
      const wait = retryDelay(error, attempt, delayMs);
      trace?.(`${error.message}, retrying in ${wait} ms`);
      await sleepFn(wait);
    }
  }
}

/** One line naming the request, the status and the GitHub request ID. */
export function describe(error) {
  if (!(error instanceof HttpError)) {
    return error?.message || String(error);
  }
  const detail = [`${error.method} ${error.path}: ${error.message}`];
  if (error.requestId) {
    detail.push(`request ID ${error.requestId}`);
  }
  if (error.body) {
    detail.push(String(error.body).slice(0, 300));
  }
  return detail.join('; ');
}

export function githubApi({
  token,
  apiUrl = 'https://api.github.com',
  fetchImpl = fetch,
  timeoutMs = 30000,
  retryOptions,
}) {
  const request = async (method, path, body) => {
    const response = await fetchImpl(`${apiUrl}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'user-agent': 'universal-translator-ci',
        'x-github-api-version': '2022-11-28',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new HttpError(response.status, response.statusText, {
        method,
        path,
        requestId: response.headers.get('x-github-request-id'),
        retryAfter: response.headers.get('retry-after'),
        body: text,
      });
    }
    if (method === 'GET' && response.status !== 204 && !text.trim()) {
      throw new SyntaxError('Unexpected end of JSON input');
    }
    return text ? JSON.parse(text) : {};
  };
  return (method, path, body) =>
    method === 'GET'
      ? retryRead(() => request(method, path, body), retryOptions)
      : request(method, path, body);
}

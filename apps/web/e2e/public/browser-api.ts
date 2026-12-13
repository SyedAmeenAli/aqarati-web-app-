import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page, Request } from '@playwright/test';

// Answers the browser's public API calls inside the browser, with the API's CORS answer, for the search and Loan
// Calculator pages. Any https API origin: the local servers' (API_PUBLIC_ORIGIN of playwright.config.ts) or a deployed
// environment's (E2E_BASE_URL), as e2e/session/fake-backend.ts does. Synthetic data only.

export interface Answer {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

function cors(request: Request) {
  return {
    'access-control-allow-origin': request.headers()['origin'] ?? '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE',
    'access-control-expose-headers': 'X-Request-ID, Retry-After',
    'content-type': 'application/json',
  };
}

/** Answers GET https://<any host>/api/v1<path> (that path only) with `answer(request)`; returns the requests sent. */
export async function answerApi(context: BrowserContext, path: string, answer: (request: Request) => Answer | 'abort') {
  const requests: Request[] = [];
  const pattern = new RegExp(`^https://[^/]+/api/v1${path.replace(/[/]/g, '\\/')}(\\?.*)?$`);
  await context.route(pattern, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(request) });
    requests.push(request);
    const reply = answer(request);
    if (reply === 'abort') return route.abort('connectionrefused');
    return route.fulfill({
      status: reply.status,
      headers: { ...cors(request), ...reply.headers },
      body: reply.body === undefined ? '' : JSON.stringify(reply.body),
    });
  });
  return requests;
}

export const apiError = (status: number, code: string, details: { field: string; code: string }[] = []) => ({
  error: { code, message: code, request_id: `req-${code.toLowerCase()}`, details },
});

export async function noticeSeen(context: BrowserContext) {
  await context.addInitScript(() => {
    try {
      localStorage.setItem('aqarati.storageNoticeSeen', '1');
    } catch {
      // Storage off: the notice shows.
    }
  });
}

export async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

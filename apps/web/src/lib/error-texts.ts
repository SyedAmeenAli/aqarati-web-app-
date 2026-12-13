import type { Locale } from './locale';
import type { Messages } from './messages';

/**
 * The error page's texts, for app/global-error.tsx: a client component, which must not import the message files
 * (every route would carry them). test/lib/error-texts.test.ts keeps this copy equal to messages/*.json.
 */
export const ERROR_TEXTS: Record<Locale, Messages['errorPage']> = {
  en: {
    title: 'Something went wrong',
    body: 'We could not load this page. Try again in a moment.',
    requestId: 'Request ID',
    retry: 'Try again',
    home: 'Go to the home page',
  },
  ar: {
    title: 'حدث خطأ ما',
    body: 'تعذّر تحميل هذه الصفحة. حاول مرة أخرى بعد قليل.',
    requestId: 'رقم الطلب',
    retry: 'حاول مرة أخرى',
    home: 'الذهاب إلى الصفحة الرئيسية',
  },
};

const RENDERER_DIGEST = /^renderer:([A-Za-z0-9._:-]{1,128})$/;

/** The request id of a failed renderer call (RendererError's digest), or null for any other error. */
export function requestIdOf(digest: string | undefined): string | null {
  return RENDERER_DIGEST.exec(digest ?? '')?.[1] ?? null;
}

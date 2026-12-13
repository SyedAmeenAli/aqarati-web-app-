import { validateSignUp, type FieldErrors, type Purpose, type SignUpValues } from './rules';

/** Google and Apple sign up end users only (T342): any business purpose is refused by the API. */
export const SOCIAL_PURPOSE: Purpose = 'user_to_shop';

/** The Google and Apple buttons show on the sign-in page and the end-user sign-up path, never on a business path. */
export const socialButtonsShown = (page: 'signIn' | Purpose): boolean => page === 'signIn' || page === SOCIAL_PURPOSE;

/** The short sign-up after Google or Apple: the end-user fields without the email and the password Firebase has. */
export function validateSocialSignUp(values: SignUpValues): FieldErrors {
  const errors = validateSignUp(SOCIAL_PURPOSE, values, () => false);
  for (const key of ['email', 'password', 'retype']) delete errors[key];
  return errors;
}

/**
 * Removes the half-made Google or Apple user on the next task, unless cancel() comes first. React's development
 * StrictMode cleans an effect up and runs it again at once: the remount cancels, so only a real leave removes it.
 */
export function deferAbandon(abandon: () => void): { cancel(): void } {
  const timer = setTimeout(abandon, 0);
  return { cancel: () => clearTimeout(timer) };
}

/** The short sign-up's cleanup: an open, unregistered sign-up is abandoned (deferred); otherwise nothing. */
export function leaveShortSignUp({ open, registered, abandon }: { open: boolean; registered: boolean; abandon: () => void }): { cancel(): void } | null {
  return open && !registered ? deferAbandon(abandon) : null;
}

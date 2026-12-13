import { newIdempotencyKey } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { AuthFailure, type AccountPort } from '../../platform/auth';
import { apiFailure, authProblem, type Failure } from './errors';

type OtpChannel = components['schemas']['OtpChannel'];
export type RegistrationAuth = Pick<AccountPort, 'createAccount' | 'sendEmailVerification' | 'deleteCurrentUser'>;
export type RegistrationResult = { ok: true; channel: OtpChannel } | ({ ok: false } & Failure);

interface Attempt<Body> {
  body: Body;
  key: string;
}

/**
 * The two steps of sign-up (architecture 125.1), as on mobile: the Firebase user first, then the API with the new
 * ID token. One Idempotency-Key per intent: a failure the server may not have finished keeps the attempt, and
 * retry() sends only the API call again with the same key and body (never a second Firebase user). A final refusal
 * deletes the new Firebase user, so the email can be used again.
 */
export class Registration<Body> {
  private attempt: Attempt<Body> | undefined;

  constructor(
    private readonly deps: {
      auth: RegistrationAuth;
      send: (body: Body, idempotencyKey: string) => Promise<{ otp_channel: OtpChannel }>;
      newKey?: () => string;
      invitation?: boolean;
      /** The page's language, for the verification email. */
      languageCode?: string;
    },
  ) {}

  /** A Firebase user exists and its API call may be sent again. */
  get canRetry(): boolean {
    return this.attempt !== undefined;
  }

  async submit(email: string, password: string, body: Body): Promise<RegistrationResult> {
    if (this.attempt) return this.retry();
    try {
      await this.deps.auth.createAccount(email, password);
    } catch (error) {
      return { ok: false, problem: error instanceof AuthFailure ? authProblem(error.reason) : 'generic', retryable: false, fieldErrors: {} };
    }
    this.attempt = { body, key: (this.deps.newKey ?? newIdempotencyKey)() };
    // Best effort, as on mobile: the user can ask for another one later.
    await this.deps.auth.sendEmailVerification(this.deps.languageCode ?? 'en').catch(() => {});
    return this.register();
  }

  /** After Google or Apple: the Firebase user is already signed in, so only the API is called (no email to verify). */
  submitSignedIn(body: Body): Promise<RegistrationResult> {
    if (this.attempt) return this.retry();
    this.attempt = { body, key: (this.deps.newKey ?? newIdempotencyKey)() };
    return this.register();
  }

  /** The API call only, with the same key. */
  retry(): Promise<RegistrationResult> {
    if (!this.attempt) return Promise.reject(new Error('Nothing to retry: submit first'));
    return this.register();
  }

  private async register(): Promise<RegistrationResult> {
    const { body, key } = this.attempt!;
    try {
      const { otp_channel } = await this.deps.send(body, key);
      this.attempt = undefined;
      return { ok: true, channel: otp_channel };
    } catch (error) {
      const result = apiFailure(error, { invitation: this.deps.invitation });
      if (!result.retryable) {
        this.attempt = undefined;
        await this.deps.auth.deleteCurrentUser().catch(() => {});
      }
      return { ok: false, ...result };
    }
  }
}

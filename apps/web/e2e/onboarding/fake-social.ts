import type { BrowserContext, Request } from '@playwright/test';
import { USER } from '../session/fake-backend';
import { OnboardingBackend } from './fake-onboarding';

// Firebase's answer to a Google or Apple sign-in (accounts:signInWithIdp), on top of the sign-up stand-ins. On the
// local end-to-end server (APP_ENV=development) the page sends a fixed test credential instead of opening the
// provider (public-config providerStub); everything after that is the real code. Synthetic data only.

export const SOCIAL_USER = { uid: 'uid-social-1', email: 'sample.social@example.test', firstName: 'Sara', lastName: 'Al Balushi' };

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

function idToken(uid: string, email: string, provider: string, tenant: string) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://securetoken.google.com/aqarati-e2e',
    aud: 'aqarati-e2e',
    auth_time: now,
    user_id: uid,
    sub: uid,
    iat: now,
    exp: now + 3600,
    email,
    email_verified: true,
    firebase: { identities: { [provider]: ['e2e'], email: [email] }, sign_in_provider: provider, tenant },
  };
  return `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url(claims)}.e2e`;
}

export class SocialBackend extends OnboardingBackend {
  /** 'new': the provider's user signs in; 'exists': its email already has a password account. */
  mode: 'new' | 'exists' = 'new';
  /** Apple on, so these runs cover the Apple flow (T365); staging keeps it off until Apple is ready. */
  override flags: Record<string, unknown> = { apple_sign_in: true };
  /** Firebase sign-in and link requests (provider, link or not), never the credential. */
  readonly idpRequests: { provider: string; link: boolean }[] = [];
  /** The tenant the page signed in to (Firebase checks the user's tenant against it). */
  private socialTenant: string | undefined;

  override async install(context: BrowserContext) {
    await super.install(context);
    await context.route('https://identitytoolkit.googleapis.com/**', async (route) => {
      const request: Request = route.request();
      const url = request.url();
      if (request.method() === 'OPTIONS') return route.fallback();
      const body = (request.postDataJSON() ?? {}) as { postBody?: string; idToken?: string; tenantId?: string };
      const provider = new URLSearchParams(body.postBody ?? '').get('providerId') ?? '';
      const headers = { 'access-control-allow-origin': request.headers()['origin'] ?? '*', 'content-type': 'application/json' };
      if (url.includes('accounts:signInWithIdp')) {
        const link = Boolean(body.idToken);
        this.idpRequests.push({ provider, link });
        this.socialTenant = body.tenantId;
        if (this.mode === 'exists' && !link) {
          // Firebase: this email has an account with another sign-in method (needConfirmation).
          return route.fulfill({ status: 200, headers, body: JSON.stringify({ kind: 'identitytoolkit#VerifyAssertionResponse', needConfirmation: true, email: USER.email, providerId: provider, oauthIdToken: 'e2e-google-id-token' }) });
        }
        const uid = link ? USER.uid : SOCIAL_USER.uid;
        const email = link ? USER.email : SOCIAL_USER.email;
        return route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify({
            kind: 'identitytoolkit#VerifyAssertionResponse',
            providerId: provider,
            localId: uid,
            email,
            emailVerified: true,
            displayName: `${SOCIAL_USER.firstName} ${SOCIAL_USER.lastName}`,
            rawUserInfo: JSON.stringify({ given_name: SOCIAL_USER.firstName, family_name: SOCIAL_USER.lastName }),
            federatedId: `${provider}/e2e`,
            idToken: idToken(uid, email, provider, body.tenantId ?? ''),
            refreshToken: 'refresh-social',
            expiresIn: '3600',
            isNewUser: !link,
            tenantId: body.tenantId,
          }),
        });
      }
      if (url.includes('accounts:lookup') && this.mode === 'new' && this.signIns().length > 0) {
        return route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify({
            kind: 'identitytoolkit#GetAccountInfoResponse',
            users: [{ localId: SOCIAL_USER.uid, email: SOCIAL_USER.email, emailVerified: true, providerUserInfo: [{ providerId: 'google.com', email: SOCIAL_USER.email, federatedId: 'e2e', rawId: 'e2e' }], lastLoginAt: String(Date.now()), createdAt: String(Date.now()), tenantId: this.socialTenant }],
          }),
        });
      }
      return route.fallback();
    });
  }

  /** The Google or Apple sign-ins (not links) the page made. */
  signIns() {
    return this.idpRequests.filter((request) => !request.link);
  }
}

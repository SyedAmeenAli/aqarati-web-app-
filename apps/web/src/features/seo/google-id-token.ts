import 'server-only';
import { OAuth2Client } from 'google-auth-library';
import type { IdTokenVerifier } from './revalidate';

// Google ID tokens checked with google-auth-library: signature against Google's public keys (fetched and cached by
// the library), expiry, issuer (accounts.google.com) and audience. No key, no secret.
let client: OAuth2Client | undefined;

export const googleIdTokenVerifier: IdTokenVerifier = {
  async verify(token, audience) {
    client ??= new OAuth2Client();
    const ticket = await client.verifyIdToken({ idToken: token, audience });
    return ticket.getPayload() as Record<string, unknown> | undefined;
  },
};

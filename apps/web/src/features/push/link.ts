// The page a web push opens (toasts here, notification clicks in public/firebase-messaging-sw.js, which carries the
// same rule): only this site's own origin, never a user name or password in the URL. Anything else opens the
// notifications page, which the proxy sends to the visitor's language.

export function safePushLink(link: unknown, origin: string): string {
  const inbox = `${origin}/notifications`;
  if (typeof link !== 'string' || link === '') return inbox;
  let url: URL;
  try {
    url = new URL(link, origin);
  } catch {
    return inbox;
  }
  if (url.origin !== origin || url.username !== '' || url.password !== '') return inbox;
  return url.href;
}

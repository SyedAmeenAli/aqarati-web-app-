# AQARATI web app (restyled demo)

The AQARATI web app (Next.js, `apps/web`) restyled to match the AQARATI mobile app, running as a **demo with synthetic data**.
Nothing here talks to a real AQARATI API or a real Firebase project.

## Demo accounts

All three use the password `Demo-Aqarati-2026`:

| Account | Email | What it shows |
| --- | --- | --- |
| Customer | `demo.customer@example.test` | home, activity, notifications, account settings, bookings, viewings, reviews |
| Broker | `demo.broker@example.test` | listings workspace and the new-listing wizard |
| Developer | `demo.developer@example.test` | company profile, projects, engagements |
| Maintenance provider | `demo.provider@example.test` | company profile and bookings |

Any other email can go through **Create account**; the phone code in the demo is `246810`.
Public pages (home, properties, brokers, professionals, development, maintenance, loan calculator) need no login.

## How the demo works

When `DEMO_BACKEND=1`, the app answers its own API (`/api/v1/*`), the Firebase Authentication calls
(`/identitytoolkit.googleapis.com/*`, `/securetoken.googleapis.com/*`) and the public renderer data itself, using the
stand-ins of the end-to-end tests in `apps/web/e2e`. See `apps/web/src/demo`, `apps/web/instrumentation.ts` and the
three route folders under `apps/web/app`. Without the flag those routes answer 404 and nothing of this runs.

Environment variables of the demo deployment (all public, synthetic values):

```
APP_ENV=development
DEMO_BACKEND=1
API_PUBLIC_ORIGIN=https://<this site's own host>
API_INTERNAL_URL=http://127.0.0.1:3199
MEDIA_PUBLIC_ORIGIN=https://media.example.test
FIREBASE_API_KEY=AIza + 35 characters (made up)
FIREBASE_AUTH_DOMAIN=aqarati-e2e.firebaseapp.com
FIREBASE_PROJECT_ID=aqarati-e2e
FIREBASE_CUSTOMER_TENANT_ID=customer-e2e
```

Set the Vercel project's root directory to `apps/web`.

Not in the demo: a real Google Maps key (the map views show their "could not be loaded" notice), real sign-up, real data.

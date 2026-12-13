<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Web end-to-end tests

`apps/web/e2e/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123%2C%20%C2%A7133-674830?style=flat-square)

[Aqarati](../../../README.md) › [apps](../../README.md) › [web](../README.md) › **e2e**

</div>

> [!NOTE]
> **Playwright in English and Arabic against staging.**

| | |
|:--|:--|
| **Part of** | [`apps/web`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §123, §133 · [Web application](../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Supporting folder of the web app.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `support/` | `test.ts`: the `test` every spec imports. Its automatic fixture answers `/_telemetry` in the browser and fetches build files, fonts, the brand mark, the Trusted Types policy and listing photos once per worker, so a run against staging stays under the edge limit per address (300 requests a minute). Pages, client-router data and API calls always go to the server. |
| `public/` | Pages, SEO tags, 404/410, no contact data in HTML. `professionals.spec.ts` covers the Development & Building directory, firm profile and project pages; its map view runs on a fifth web server with a made-up Maps key. `about.spec.ts` covers every About page in EN + AR: the old site's headings, SEO tags, the day-long cache (static group), no tracking script, no form, the links to the `/legal` pages, axe and screenshots. |
| `session/` | Sign-in, sign-out, the API wrapper, the guards and the reload banner, EN + AR, with Firebase and the API answered in the browser (`fake-backend.ts`, synthetic data). |
| `account/` | Home per role, activity tabs, notifications and preferences, profile, language, phone change, log out of all devices (a second browser signed out), deletion with re-authentication, idle sign-out, EN + AR, axe and screenshots (`fake-account.ts`, synthetic data). |
| `verification/` | Documents and verification: drag-and-drop and picker uploads, progress, a too-big file, retry of one file, submit, resubmission of rejected documents only, EN + AR, axe and screenshots (`fake-documents.ts`, synthetic files). |
| `live/` | Sign-in against a deployed environment's Firebase and API, never production: `E2E_LIVE_AUTH=1` with a disposable user per run (see the spec). |
| `auth/` | Signup and OTP (W4). |
| `workspace/` | My listings (W6), EN + AR: table with caption and headers, state chips as `?state=`, load more, cards at 375 px without horizontal scroll, the owner page and each action (one call, one Idempotency-Key; `VERSION_MISMATCH` and `ILLEGAL_TRANSITION` read the listing again), viewing times in Muscat time (add, remove, the host's requests), `ROLE_NOT_APPROVED` to verification; the listing form (`listing-form.spec.ts`, `fake-listing-form.ts`): the steps, the attribute matrix, one key per intent, the draft without the deed number, refusals on their fields, a live listing's change set; axe and screenshots (`fake-workspace.ts`, synthetic data). |
| `bookings/` | Book a provider, the booking page (timeline, Cancel, a system cancellation, the provider side), Request an engagement and its page, write and edit a review (stars, `REVIEW_NOT_ELIGIBLE`), My reviews in Activity, and Report once with a reason, EN + AR, axe and screenshots (`fake-bookings.ts`, synthetic data). |
| `viewings/` | Contact actions on the listing, firm, provider and broker pages (signed out: sign-in links, no lead; signed in: the lead first with one key, then the number; a failed lead shows nothing), Book a viewing (week grid in Muscat time, `SLOT_TAKEN`, another time zone) and the viewing page's actions per side, EN + AR, axe and screenshots (`fake-viewings.ts`, synthetic data). |
| `a11y/` | axe-core: zero serious violations. |
| `headers/` | CSP, no Set-Cookie on cacheable pages, CSP reports zero. |

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web`](../README.md) · [🏠 Repository](../../../README.md) · [📐 Architecture](../../../docs/architecture/README.md) · [🤝 Contributing](../../../CONTRIBUTING.md) · [🔐 Security](../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

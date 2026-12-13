<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Aqarati web application (Next.js)

`apps/web/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20Part%20XVII%20%28%C2%A7120%E2%80%93135%29-674830?style=flat-square)

[Aqarati](../../README.md) › [apps](../README.md) › **web**

</div>

> [!NOTE]
> **Browser client for customers and business users at `www.<client-domain>` — new in v2.6.**

| | |
|:--|:--|
| **Part of** | [`apps`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 Part XVII (§120–135) · [Web application](../../docs/architecture/13-web-application.md) |
| **Status** | 🏗️ Foundation — locales, tokens, security headers, health and telemetry routes, PR and deploy pipeline; feature screens follow |

## 🎯 Purpose

Reach without install, desktop workspaces for business users, and indexable, shareable public listing pages. It is a **third client of the same API** (ADR-034): no web-only business logic, endpoint family or data store. Public pages are server-rendered from the API's **public scope** only (P12); authenticated screens render in the browser with the user's Firebase ID token, exactly like mobile. The admin console is **not** here. Framework: **Next.js (App Router), React, TypeScript strict** — RECOMMENDED, ADR-035, decision #47 PENDING client confirmation before screen development.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 🗺️ At a glance

```mermaid
flowchart LR
  B["Browser"] -->|"public page"| CDN["Cloud CDN"] --> WEB["aqarati-web<br/>renderer"] -->|"OIDC · public GET only"| API["aqarati-api"]
  B -->|"account / workspace<br/>Bearer ID token"| API
  JOBS["aqarati-jobs"] -->|"revalidate"| WEB
```

## 🗂️ Subfolders

| Folder | What it is |
|:--|:--|
| [`app/`](app/README.md) | Route tree of the web app, grouped by rendering and access rules. |
| [`e2e/`](e2e/README.md) | Playwright in English and Arabic against staging. |
| [`messages/`](messages/README.md) | English and Arabic message files. |
| [`openapi/`](openapi/README.md) | Copy used for type generation. |
| [`public/`](public/README.md) | Files served as-is. |
| [`src/`](src/README.md) | Non-route source of the web app, layered like the mobile app. |
| [`test/`](test/README.md) | Vitest + Testing Library. |
| [`tokens/`](tokens/README.md) | CSS variables generated from packages/design-tokens. |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `Dockerfile` | Next.js standalone output on Node.js 24 LTS → Cloud Run `aqarati-web`. Build context: the repository root (`Dockerfile.dockerignore`); runs as `node`, without npm. |
| `next.config.ts / package.json / tsconfig.json` | Framework config; strict TS; baseline security headers. |
| `proxy.ts` | `/` and paths without a locale → `/en` or `/ar` (saved choice, then Accept-Language); CSP with a new nonce per page; `noindex` outside production. Never sets a cookie. |
| `eslint.config.mjs` | Next.js rules plus CSS logical properties only, no `dangerouslySetInnerHTML`, no inline `style`, no `localStorage`. |
| `scripts/bundle-budget.mjs` | Fails `npm run build` when the gzipped first-load JavaScript of any route is over `bundleBudget.jsGzipKb` in `package.json`, naming the route. |
| `scripts/password-blocklist.mjs` | Copies the common-password list into `public/` (content-hashed name) for the sign-up form, which fetches it only on the password step. |
| `scripts/legal-texts.mjs` | Checks the app's Terms and Privacy texts and copies them into `legal/` for the legal pages; a text with raw HTML stops the build. |
| `example.env` | Public config names only: environment, build ID, API and media origins for the CSP, Firebase sign-in, App Check. |

## 🔌 Interfaces

| | |
|:--|:--|
| ↔ | apps/api (browser via `api.` with CORS; renderer via internal endpoint) |
| ↔ | Firebase JS SDK (Auth, App Check reCAPTCHA Enterprise, FCM web) |
| ↔ | Google Maps JavaScript API |
| ↔ | packages/design-tokens, packages/password-blocklist |
| ↔ | infra: Cloud Run, LB host rule `www.`, Cloud CDN, Cloud Armor web policy, assets bucket |

## 📏 Rules

- Server components call **public GET routes only**, as the renderer principal (OIDC `web-sa`); they never read or forward a user token.
- Authenticated data is never cached by the CDN; public HTML sets no cookies.
- Contact details never appear in server HTML, structured data or link previews.
- CSS logical properties only (lint rule) — RTL from day one.
- No secrets in the web app; only referrer-restricted public keys.
- No third-party analytics, chat or ad scripts.
- Cache-Control comes from `proxy.ts` per page group (`src/lib/cache.ts`): public pages `public, s-maxage=<HTML_TTL_SECONDS>, stale-while-revalidate=<HTML_TTL_SECONDS>`, Loan Calculator and legal `public, s-maxage=86400`, everything else `private, no-store`. A page that fails to render is answered with 500 and `no-store`. The group follows the first path segment, so a signed-in page never goes under a public section (`properties`, `maintenance`, ...): it gets its own private section.
- A cached public page repeats its CSP nonce until its TTL ends: every visitor of that copy gets the same nonce. User text is always rendered as text, never as HTML, so an attacker cannot place a script that carries the nonce; this residual risk is accepted.
- The renderer client (`src/api/server.ts`) is used through feature modules, never by pages directly.
- The landing keeps its newest listings in memory for at most 60 seconds; on-demand revalidation (`POST /api/revalidate`) must call `forgetLatestListings()` before the page renders again.

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

## 🛠️ Local development

| Step | Action |
|---|---|
| Node | Node.js 24 LTS (`.nvmrc`) |
| Config | `cp example.env .env.local` — public config names only |
| Install | `npm ci` |
| Run | `npm run dev` (copies the design tokens, fonts and brand mark from `packages/design-tokens` first) |
| Codegen | `npm run gen:api` (or `tools/codegen/generate-ts.sh`) after contract changes; never edit `src/api/generated/` |
| Check | `npm run typecheck && npm run lint && npm test && npm run build` |
| End to end | `npm run e2e` (starts the build on port 3100), or `E2E_BASE_URL=<url> npm run e2e` against a running server |
| Image | `docker build -f apps/web/Dockerfile .` from the repository root |

Guide: [local development](../../docs/engineering/local-development.md).

---

<div align="center">

[⬆ `apps`](../README.md) · [🏠 Repository](../../README.md) · [📐 Architecture](../../docs/architecture/README.md) · [🤝 Contributing](../../CONTRIBUTING.md) · [🔐 Security](../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

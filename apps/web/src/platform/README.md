<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Browser platform services

`apps/web/src/platform/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123%2C%20%C2%A7125%2C%20%C2%A7128-674830?style=flat-square)

[Aqarati](../../../../README.md) › [apps](../../../README.md) › [web](../../README.md) › [src](../README.md) › **platform**

</div>

> [!NOTE]
> **Wrappers for browser-side SDKs.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §123, §125, §128 · [Web application](../../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Part of the web layering (Ch. 123).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `auth.ts` | The ports the session uses (sign-in, account, security), Firebase error mapping. |
| `firebase.ts` | Customer tenant only — admin accounts cannot sign in here. Re-authentication with the password, and whether the user is kept with "keep me signed in" (fails closed: unknown counts as this tab only). |
| `app-check.ts` | reCAPTCHA Enterprise provider. |
| `fcm.ts` | Web push; permission asked only after the user clicks 'Notify me'; `POST /me/devices platform=web`. |
| `maps.ts` | Maps JavaScript API with Map ID and clustering; referrer-restricted key. |
| `drafts.ts` | IndexedDB draft store (`aqarati-drafts`): `<uid>:<form id>` keys, field values only (a deny list refuses passwords, ID, passport, resident card, deed and registration numbers, files), 7 days, purged on open, deleted on sign-out. |
| `telemetry.ts` | Error + Web Vitals beacon to `/_telemetry`. |

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web/src`](../README.md) · [🏠 Repository](../../../../README.md) · [📐 Architecture](../../../../docs/architecture/README.md) · [🤝 Contributing](../../../../CONTRIBUTING.md) · [🔐 Security](../../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

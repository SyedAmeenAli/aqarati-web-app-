<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Web state

`apps/web/src/state/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123%2C%20%C2%A7125%2C%20%C2%A7128-674830?style=flat-square)

[Aqarati](../../../../README.md) › [apps](../../../README.md) › [web](../../README.md) › [src](../README.md) › **state**

</div>

> [!NOTE]
> **Session, server cache, URL and form state.**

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
| `session-store.ts`, `session.tsx` | The session (Firebase SDK + `GET /me`), its provider with the query cache and idle sign-out. |
| `guards.ts` | Navigation guards, sign-out reasons, notices, the workspace role. |
| `session-cleanup.ts` | What goes with every sign-out: drafts and the registered caches. |
| `query.ts` | The TanStack Query cache: keyed by module + filters, 60 s fresh, no retries of its own (the API wrapper retries), in memory only, cancelled and emptied on every sign-out and when the user changes. Workspace keys: `properties/mine/<chip>`, `properties/own/<id>`, `properties/availability/<id>/<week>`. |
| `idle.ts` | Idle sign-out: the timer (input while visible; a hidden tab counts as no input), the 60 s warning and the shorten-only test hook. |
| `use-draft.ts` | Form drafts hook. |
| `url/` | Filters and pagination in the query string. |
| `forms/` | React Hook Form + Zod; drafts in IndexedDB (field values only, 7 days, cleared on sign-out). |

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

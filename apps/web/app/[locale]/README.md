<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Locale segment

`apps/web/app/[locale]/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7124.2-674830?style=flat-square)

[Aqarati](../../../../README.md) › [apps](../../../README.md) › [web](../../README.md) › [app](../README.md) › **[locale]**

</div>

> [!NOTE]
> **Every page lives under `/en` or `/ar`.**

| | |
|:--|:--|
| **Part of** | [`apps/web/app`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §124.2 · [Web application](../../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Locale in the URL makes pages indexable per language and shareable; `/` redirects by saved choice then Accept-Language (Ch. 124.2).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 🗂️ Subfolders

| Folder | What it is |
|:--|:--|
| [`(account)/`]((account)/README.md) | Session-guarded customer screens. |
| [`(auth)/`]((auth)/README.md) | Login, signup (six purposes), phone OTP, document upload, forgot password, email action handler. |
| [`(public)/`]((public)/README.md) | Server-rendered from the API public scope; CDN-cached; indexable. |
| [`(workspace)/`]((workspace)/README.md) | Approved business roles manage their items on desktop. |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `layout.tsx` | Root layout: lang/dir, fonts, session provider, query client. |

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web/app`](../README.md) · [🏠 Repository](../../../../README.md) · [📐 Architecture](../../../../docs/architecture/README.md) · [🤝 Contributing](../../../../CONTRIBUTING.md) · [🔐 Security](../../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

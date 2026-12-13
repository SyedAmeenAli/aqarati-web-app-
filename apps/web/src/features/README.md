<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Web feature modules

`apps/web/src/features/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123%2C%20%C2%A7125%2C%20%C2%A7128-674830?style=flat-square)

[Aqarati](../../../../README.md) › [apps](../../../README.md) › [web](../../README.md) › [src](../README.md) › **features**

</div>

> [!NOTE]
> **One folder per module, mirroring `apps/mobile/lib/screens`.**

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

## 🗂️ Subfolders

| Folder | What it is |
|:--|:--|
| [`about/`](about/README.md) | The About pages under `/<locale>/about-us`, moved from the old About site, and its redirect table (T331). |
| [`account/`](account/README.md) | Sign-in, the account page (profile, language, phone, log out everywhere) and account deletion. |
| [`activity/`](activity/README.md) | Activity: the caller's viewings, bookings, engagements and reviews. |
| [`contact/`](contact/README.md) | Call and WhatsApp on the public pages: lead first, then the number, kept in memory only. |
| [`aqarati_broker/`](aqarati_broker/README.md) | Web implementation of aqarati broker. |
| [`development/`](development/README.md) | Web implementation of development & building. |
| [`documents/`](documents/README.md) | Document uploads (drag-and-drop, progress, retry), shared by verification, listings and the organisation logo. |
| [`home/`](home/README.md) | The signed-in, role-aware home. |
| [`legal/`](legal/README.md) | Terms and Privacy pages, built from the app's own texts. |
| [`loan/`](loan/README.md) | Web implementation of loan calculator. |
| [`maintenance/`](maintenance/README.md) | Web implementation of maintenance. |
| [`notifications/`](notifications/README.md) | Inbox, notification preferences, the unread bell and notification links. |
| [`push/`](push/README.md) | Web push opt-in ("Notify me"), the service worker's link rule and foreground toasts (T329). |
| [`onboarding/`](onboarding/README.md) | Web implementation of onboarding & sign-in. |
| [`properties/`](properties/README.md) | Web implementation of properties & e-broker. |
| [`professionals/`](professionals/README.md) | Web directory, firm profiles and project pages for Development & Building. |
| [`reviews/`](reviews/README.md) | Web implementation of reviews. |
| [`search/`](search/README.md) | Global search page and the `/` shortcut. |
| [`seo/`](seo/README.md) | Sitemaps, robots rules, app-link files and the revalidation endpoint's logic. |
| [`verification/`](verification/README.md) | Web implementation of verification status & resubmission. |
| [`viewings/`](viewings/README.md) | Book a viewing on a listing and the viewing page with each side's actions. |
| [`workspace/`](workspace/README.md) | Web implementation of business workspace. |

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

<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Business workspace

`apps/web/app/[locale]/(workspace)/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7124-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [app](../../README.md) › [[locale]](../README.md) › **(workspace)**

</div>

> [!NOTE]
> **Approved business roles manage their items on desktop.**

| | |
|:--|:--|
| **Part of** | [`apps/web/app/[locale]`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §124 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | 🏗️ W6 — frame, listings, listing form, owner page, viewing times, company profile, projects, engagements, provider bookings |

## 🎯 Purpose

Route group of the web app (Diagram 74).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `layout.tsx` | Session shell with the workspace guards, then the workspace frame (navigation from `src/features/workspace/nav.ts`). |
| `workspace/` | Opens the account's first destination. |
| `workspace/listings/` | My listings table with states, change sets under review; `?state=` chips. |
| `workspace/listings/[id]/` | Owner page: reasons, Mark as, Renew, Resubmit. |
| `workspace/listings/[id]/availability/` | Viewing times in Muscat time and the viewing requests. |
| `workspace/listings/new/` | The listing form step by step: type, details, place and pin, deed, documents, review. |
| `workspace/listings/[id]/edit/` | The same form on an existing listing: a change set while it is live. |
| `workspace/profile/` | Company profile: live fields, change sets, logo, office pin; a provider's categories and service area. |
| `workspace/projects/` | A development company's projects with state chips; `new/` and `[id]/` the project form. |
| `workspace/engagements/` | The company's engagements (as professional) with state chips; `[id]/` one of them with confirm and decline. |
| `workspace/bookings/` | Provider bookings with state chips; `[id]/` one of them with confirm, decline, complete (optional amount paid) and cancel. |
| `workspace/ads/` | Ad banner requests — only if web placements are approved (#49). |

## 📏 Rules

- Business guard reads approved grants from `GET /me`; API re-checks.
- Still one API call per item — no bulk endpoint.

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web/app/[locale]`](../README.md) · [🏠 Repository](../../../../../README.md) · [📐 Architecture](../../../../../docs/architecture/README.md) · [🤝 Contributing](../../../../../CONTRIBUTING.md) · [🔐 Security](../../../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

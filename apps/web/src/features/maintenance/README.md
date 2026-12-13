<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Maintenance (web)

`apps/web/src/features/maintenance/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **maintenance**

</div>

> [!NOTE]
> **Web implementation of maintenance.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | In progress: categories, providers of a category and the provider profile (public pages) |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** Four categories (Plumber, Pool, AC, Kitchen) → providers list / map → provider profile → booking.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `categories.ts`, `CategoryIcon.tsx` | Shown categories (active, in sort order), names by locale and the category icon (brand icons, CSS mask). |
| `providers.ts` | Wilayat filter, page URLs, the API query and the provider card. |
| Book (T324) | The provider page's Book opens `../bookings/BookProvider.tsx` for a signed-in visitor; the booking page is `../bookings/BookingView.tsx`. |
| `read.ts` | Server reads from the renderer: categories, a page of providers, a provider and their reviews. |
| `json-ld.ts` | `LocalBusiness` structured data: name, logo, address to the wilayat, `areaServed`, rating. No contact. |

The pages are `/<locale>/maintenance`, `/<locale>/maintenance/<key>` (only a key of the public category list; any other is 404) and `/<locale>/maintenance/providers/<id>/<slug>`. The list and map views, paging and the detail URL gate are shared with [`professionals/`](../professionals/README.md). Tests: `test/maintenance/`, `e2e/public/maintenance-brokers.spec.ts`.

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /maintenance/categories`, `GET /maintenance/providers`, `GET /maintenance/providers/:id`, `GET /maintenance/providers/:id/reviews`; booking (`POST /maintenance/bookings`) goes through sign-in |

## 📏 Rules

- Service area plus booking — not the property shape. Only approved providers are shown.
- Parity: update `docs/product/parity-matrix.md` if web behaviour differs from mobile.

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web/src/features`](../README.md) · [🏠 Repository](../../../../../README.md) · [📐 Architecture](../../../../../docs/architecture/README.md) · [🤝 Contributing](../../../../../CONTRIBUTING.md) · [🔐 Security](../../../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

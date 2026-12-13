<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Aqarati Broker (web)

`apps/web/src/features/aqarati_broker/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **aqarati_broker**

</div>

> [!NOTE]
> **Web implementation of aqarati broker.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | In progress: broker directory and broker profile (public pages) |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** Broker badge on listings and profiles, broker profile with their listings, call / WhatsApp contact.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `brokers.ts` | Profile URL, the card (with the Aqarati Broker badge) and `RealEstateAgent` structured data. No contact. |
| `read.ts` | Server reads from the renderer: a page of brokers, a broker and the first page of their listings. |
| `SellerReviews.tsx` | The broker's seller reviews, read in the browser, with "load more". |

The pages are `/<locale>/brokers` and `/<locale>/brokers/<id>/<slug>`. The list view, paging and the detail URL gate are shared with [`professionals/`](../professionals/README.md). Tests: `test/maintenance/`, `e2e/public/maintenance-brokers.spec.ts`.

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /aqarati-brokers`, `GET /aqarati-brokers/:id`, `GET /properties?broker_id=`, `GET /sellers/:id/reviews`; calling goes through sign-in |

## 📏 Rules

- Brokers show the property and negotiate for the owner; flat 2% commission at sale (invoiced offline, not in the app).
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

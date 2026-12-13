<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Development & Building (web)

`apps/web/src/features/development/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **development**

</div>

> [!NOTE]
> **Web implementation of development & building.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** Directory grid (developers, contractors, architects, interior & exterior firms) → Governorate / Wilayat / Area → list / map → company profile → projects; reviews on profile.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `components/` | Feature-specific React components. |
| `hooks/` | Queries and mutations for this feature. |
| `*.test.tsx` | Unit tests. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /professionals`, `GET /professionals/:id/projects`, `GET /professionals/:id/reviews` |

## 📏 Rules

- Own card (company with logo, rating) and own filters — not a copy of property screens (Ch. 11.2 'reuse has limits').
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

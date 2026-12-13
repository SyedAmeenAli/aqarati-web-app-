<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Role-aware home (web)

`apps/web/src/features/home/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **home**

</div>

> [!NOTE]
> **The signed-in home: the same zones as the app, per role.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6, chapter 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Home (W5) |

## 🎯 Purpose

Mirrors the app's home (Chapter 18, mobile `HomeView`): greeting and search, verification banners for business grants that are not approved (the most important first, as the app's verification zone), the services (Properties, Development & Building, Maintenance, Loan Calculator; none until the module flags of `GET /app/config` arrive), the business zone for approved business roles (with Open your workspace when the account has one), and the new listings beside the services on desktops. No sponsored zone (P5-D11).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `HomeView.tsx` | `/<l>/home`: the zones, rendered in the browser from the session and the query cache. |
| `model.ts` | `homeView(me, modules)`: banners, shortcuts and the business zone. Holds the first name only (no email, phone or last name). |
| `../../../test/home/` | Unit tests; `../../../e2e/account/` Playwright EN + AR (buyer and agent). |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /me` (session), `GET /app/config?platform=web`, `GET /properties?sort=newest&limit=8` |

## 📏 Rules

- Zones and their order follow Chapter 18; a zone with nothing to show is left out. Only approved grants appear as approved, so nothing unverified looks verified.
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

<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Activity — viewings & bookings (web)

`apps/web/src/features/viewings/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **viewings**

</div>

> [!NOTE]
> **Web implementation of activity — viewings & bookings.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Book a viewing and the viewing page (T323) |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** My viewings and my bookings with status; confirm / reschedule / cancel (host side for agents and providers).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `booking.ts` | The week range of the availability call (Muscat weeks, up to the week of today + 60 days) and what a refused request says. |
| `BookViewing.tsx` | Book a viewing on the listing page (signed in): the free times as a week (`WeekCalendar`, 7 columns from 600 px, a day list below) in Muscat time with the zone shown, one Idempotency-Key per intent; `SLOT_TAKEN` reads the week again. Opened from `../contact/SignedInActions.tsx`. |
| `model.ts` | What each side is offered now (the API's table, as the app's `viewing_controller.dart`) and what a refused change says. |
| `ViewingView.tsx` | `/<l>/viewings/[id]`: the viewing, the other party (phone only when the API sends it), confirm / decline / reschedule / cancel / complete with the version; `ILLEGAL_TRANSITION`, `VERSION_MISMATCH`, `SLOT_TAKEN` and 403 read it again. |
| Tests | `../../../test/viewings/`, `../../../test/calendar/`, `../../../e2e/viewings/viewings.spec.ts`. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /properties/:id/availability`, `POST /properties/:id/viewings`, `GET /viewings/:id`, `PATCH /viewings/:id` |

## 📏 Rules

- Times in Asia/Muscat. Completion unlocks review eligibility.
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

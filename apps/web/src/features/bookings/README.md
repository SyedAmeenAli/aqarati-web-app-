<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Bookings (web)

`apps/web/src/features/bookings/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **bookings**

</div>

> [!NOTE]
> **Book a maintenance provider; the booking page.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Live (T324) |

## 🎯 Purpose

Mirrors the app's provider booking (T292): Book on a provider's page and the `/<l>/bookings/[id]` page with the status timeline and Cancel.

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `model.ts` | Pure: the day range (from tomorrow in Muscat, 90 days), the request body, the timeline, the outcome, what a refusal means. |
| `BookProvider.tsx` | The form opened by Book: service, day, preferred time, notes (500 code points), one Idempotency-Key per intent. |
| `BookingView.tsx` | The booking page, found through `GET /me/bookings` (requester side, then provider side); Cancel while it can be cancelled; Write a review once completed. The provider side is read-only and shows the requester's notes, as the app. A refused cancel: `ILLEGAL_TRANSITION` reads the booking again; 403 says the account may not cancel now. |
| `ConfirmDialog.tsx` | "Cancel this …?" asked first. |
| Tests | `../../../test/bookings/`, `../../../e2e/bookings/bookings.spec.ts`. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `POST /maintenance/bookings`, `GET /me/bookings`, `PATCH /maintenance/bookings/:id`, `GET /maintenance/categories` |

## 📏 Rules

- No address fields: the contract has none; the provider confirms the time by call (as the app).
- A cancel that meets a changed booking reads it again and shows how it stands.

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

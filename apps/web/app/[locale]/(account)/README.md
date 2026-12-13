<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Account area

`apps/web/app/[locale]/(account)/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20124-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [app](../../README.md) › [[locale]](../README.md) › **(account)**

</div>

> [!NOTE]
> **Session-guarded customer screens.**

| | |
|:--|:--|
| **Part of** | [`apps/web/app/[locale]`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6, chapter 124 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Home, verification, activity, notifications, account (W4–W5) |

## 🎯 Purpose

Route group of the web app (Diagram 74).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `home/` | Role-aware home (Ch. 18 zones). |
| `verification/` | Status and resubmission. |
| `activity/` | Viewings, bookings, engagements, reviews (`?tab=`). |
| `notifications/` | Inbox and preferences; web push opt-in with T329. |
| `account/` | Profile, language, log out everywhere; `phone/` change phone; `delete/` delete account (re-auth). |
| `viewings/[id]/` | One viewing and its actions per side (T323); the target of Activity rows and viewing notifications. A malformed id shows the not-found content of `not-found.tsx` (HTTP 200 inside the session gate, private and no-store) without an API call. |
| `engagements/[id]/` | One engagement the caller requested (T324): found among `GET /me/engagements?as=client` (no single GET); cancel and review. The company's side is `/workspace/engagements/<id>`. |
| `bookings/[id]/` | One maintenance booking of the caller (T324): found among `GET /me/bookings`; cancel and review. A provider sees it without actions and a link to `/workspace/bookings/<id>`. |

## 📏 Rules

- Static app shell; all data fetched by the browser with the Bearer ID token.
- Never cached at the edge (`private, no-store`).
- The frame (`SessionShell`) adds the notifications bell, the phone navigation and idle sign-out.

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

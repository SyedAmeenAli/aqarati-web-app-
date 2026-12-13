<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Notifications (web)

`apps/web/src/features/notifications/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **notifications**

</div>

> [!NOTE]
> **Web implementation of notifications.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6, chapter 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Inbox, preferences, unread bell (W5); web push in [`push/`](../push/README.md) (T329) |

## 🎯 Purpose

Mirrors the app: the inbox (newest first, unread marked, load more), opening an item marks it read (`Idempotency-Key`) and opens its web route, the notification preferences (updates and promotions by push, email and SMS; mandatory notices are not listed) and the header bell's unread count, asked for every 60 s while the tab is visible and paused while it is hidden.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `NotificationsView.tsx` | `/<l>/notifications`: inbox and preferences. A modifier or middle click opens a new tab as usual and only marks the item read. |
| `deep-links.ts` | The seven `aqarati://` shapes of the API (as mobile T359) and the web route of each; the reader's frame as mobile `workspaceRoleOf`. Anything else opens `/<l>/notifications`: a link never leaves the site. |
| `unread.ts` | The unread-count query of the bell (`src/components/session/HeaderBell.tsx`). |
| `../../../test/notifications/` | Unit tests (all seven shapes, polling paused while hidden); `../../../e2e/account/` Playwright EN + AR. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /notifications`, `POST /notifications/{notification_id}/read`, `GET/PATCH /me/notification-preferences`; web push (`POST /me/devices`) comes with T329 |

## 📏 Rules

- Web push (T329) refreshes the count by invalidating the unread query. The viewing route (`/<l>/viewings/<id>`) is live with T323; bookings, engagements and reviews are live with T324; workspace routes with W6.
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

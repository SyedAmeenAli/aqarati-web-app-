<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Activity (web)

`apps/web/src/features/activity/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **activity**

</div>

> [!NOTE]
> **The caller's own viewings, bookings, engagements and reviews.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6, chapter 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Lists (W5); the viewing page with T323; the booking, engagement and review pages and the review rows' "Visible after review" and Edit with T324 |

## 🎯 Purpose

Four tabs, as lists of the caller's own side: viewings (`role=requester`), maintenance bookings (`as=requester`), engagements (`as=client`) and reviews. The open tab is in the URL (`?tab=`), rows open their detail route, 25 per page with Load more, a state chip per row, arrow keys move between the tabs.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `ActivityView.tsx` | `/<l>/activity`: the tabs and their lists from the query cache (keyed by tab). |
| `model.ts` | The tabs, the tab from the URL (fixed list only), detail routes (UUID ids only) and the chip tone of each state. |
| `../../../test/activity/` | Unit tests; `../../../e2e/account/` Playwright EN + AR. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /me/viewings`, `GET /me/bookings`, `GET /me/engagements`, `GET /me/reviews` |

## 📏 Rules

- Names only on rows (never a phone number). Times in Muscat time.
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

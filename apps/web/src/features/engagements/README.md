<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Engagements (web)

`apps/web/src/features/engagements/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **engagements**

</div>

> [!NOTE]
> **Request an engagement with a firm; the engagement page.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Live (T324) |

## 🎯 Purpose

Mirrors the app's engagement request (T291): Request an engagement on a firm's page and the `/<l>/engagements/[id]` page.

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `model.ts` | Pure: the request body (note up to 300 code points), the state shown (expired after 14 days), when Cancel and Write a review apply, what a refusal means. |
| `RequestEngagement.tsx` | The form opened by Request engagement, one Idempotency-Key per intent. |
| `EngagementView.tsx` | The engagement page, found through `GET /me/engagements`; Cancel while requested; Write a review while confirmed and inside its review window. |
| Tests | `../../../test/engagements/`, `../../../e2e/bookings/engagements.spec.ts`. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `POST /professionals/:id/engagements`, `GET /me/engagements`, `PATCH /engagements/:id` |

## 📏 Rules

- The client may only cancel a request still waiting; the firm's answers live in its workspace.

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

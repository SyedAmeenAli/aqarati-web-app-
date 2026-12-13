<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Verification status & resubmission (web)

`apps/web/src/features/verification/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **verification**

</div>

> [!NOTE]
> **Web implementation of verification status & resubmission.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Status page, submit and resubmission (W4) |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** What was submitted, current state per role grant / item, reviewer's reason-code message, next step, resubmission of rejected documents only (fields kept).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `VerificationView.tsx` | `/<l>/verification`: each business grant, its documents (state, reason, expiry), uploads for the open ones, and the next step (submit, resubmit, wait, reapply date, support). |
| `model.ts` | Which documents are open per `next_step` (resubmission: only rejected or expired ones) and when submit / resubmit is allowed. |
| `../../../test/verification/` | Unit tests; `../../../e2e/verification/` Playwright EN + AR. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /me/verification`, `GET /me/documents`, `POST /documents`, `POST /me/verification/submit`, `POST /me/verification/resubmit` |

## 📏 Rules

- API errors `VERIFICATION_REQUIRED` / `ROLE_NOT_APPROVED` route here (`src/api/client.ts` hook, `VerificationRedirect`). Submit and resubmit send one `Idempotency-Key` per intent, reused on retry. States: pending, resubmission required, rejected (re-apply after 30 days), suspended.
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

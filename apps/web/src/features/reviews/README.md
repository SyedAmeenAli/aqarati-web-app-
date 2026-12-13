<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Reviews (web)

`apps/web/src/features/reviews/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **reviews**

</div>

> [!NOTE]
> **Write, edit and report reviews; the review page.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Live (T324) |

## 🎯 Purpose

Mirrors the app's reviews (T294) so rules and copy stay the same: write a review after a completed booking or a confirmed engagement (inside its review window), edit it (back to moderation), see it on `/<l>/reviews/[id]`, and report a public review once.

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `model.ts` | Pure: stars, comment bounds (10–500 code points), report reasons, request bodies, what a refusal means. |
| `my-reviews.ts` | The caller's reviews from `GET /me/reviews` (bounded pages): own-review lookups and the review page. |
| `StarsInput.tsx` | The stars as a radio group (one label per star, read in the page's language). |
| `ReviewForm.tsx` | Write and edit, one Idempotency-Key per intent on create; an edit sends the version read. |
| `WriteReview.tsx` | "Write a review" on a booking or engagement page; a target already reviewed links to the review. |
| `ReviewView.tsx` | The `/<l>/reviews/[id]` page: state, "Visible after review", why it was removed, Edit (`?edit=1` opens it). |
| `ReviewReporting.tsx`, `ReportSession.tsx`, `ReportLink.tsx`, `report-context.ts` | Report on the public review lists: a sign-in link in the server HTML; signed in, a button that opens the reason dialog, "Your review" on the visitor's own, "Reported" after a report. |
| Tests | `../../../test/reviews/`, `../../../e2e/bookings/reviews.spec.ts`. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `POST /reviews`, `PATCH /reviews/:id`, `GET /me/reviews`, `POST /reviews/:id/reports` |

## 📏 Rules

- Every review is pre-moderated: after sending or editing, the user sees "Visible after review".
- A report is sent once per user (409 says "already reported"); the visitor's own review has no Report.
- The public page HTML is the same for every visitor: the signed-in part loads in the browser when idle.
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

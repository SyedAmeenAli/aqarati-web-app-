<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Business workspace (web)

`apps/web/src/features/workspace/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **workspace**

</div>

> [!NOTE]
> **Web implementation of business workspace.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | 🏗️ W6 — workspace frame, My listings, the listing form, owner page and actions, viewing times; company profile, projects, engagements, provider bookings |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** My listings, listing form, change sets, projects, provider bookings, ad requests.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `nav.ts` | The workspace destinations, data-driven: id, path, `ready` (its page is built) and the roles that see it (approved grants from `GET /me`, as the app's workspace tabs). Only `ready` items are shown. |
| `WorkspaceFrame.tsx` | Side navigation from 1024 px, tabs above the page below it; wraps every workspace page (`app/[locale]/(workspace)/layout.tsx`). |
| `WorkspaceHome.tsx` | `/workspace`: opens the account's first destination, else says the pages come later. |
| `intent.ts` | One Idempotency-Key per user intent, kept only while the outcome is unknown. |
| `listings/model.ts` | Owner states (as the app's `listing_stage.dart`), the filter chips and their API filters, actions per state, Mark-as targets, the agreed price, error answers. |
| `listings/availability.ts` | Add times rules (as the app's `availability_rules.dart`) and the add / remove error answers. |
| `listings/ListingsView.tsx` | `/workspace/listings`: `GET /me/properties` as a table (cards below 600 px), chips in `?state=`, load more. |
| `listings/ListingManageView.tsx` | `/workspace/listings/[id]`: the owner view, reasons with the reason-code labels, Mark as, Renew, Resubmit. |
| `listings/form.ts`, `listings/ListingForm.tsx`, `listings/ListingFormParts.tsx` | `/workspace/listings/new` and `[id]/edit`: the steps, attribute matrix, rules and answers of the app's listing form. New: `POST /documents/listing` then `POST /properties` with one Idempotency-Key per intent, a draft kept in this browser (never the deed number or a document). Edit: `PATCH /properties/{id}` with the changed fields and the version; on a live listing only price and description apply at once, the rest is a change set (202) and the live values stay on the page. |
| `listings/AvailabilityView.tsx` | `/workspace/listings/[id]/availability`: the week in Muscat time (`src/components/calendar/WeekCalendar.tsx`), add and remove times, the host's viewing requests. |
| `business.ts` | The company of the account (the approved professional grant's, else the provider grant's) and the provider grant's company (its categories and service area), the Aqarati Broker grant (the frame shows its badge and public page), one item among the caller's pages (the contract has no single GET of an engagement, a booking or one's own project), the answers of an engagement or booking action. |
| `parts.tsx`, `FormParts.tsx`, `use-item-action.ts` | Query keys, state and filter chips, the paged table (cards below 600 px), places and service categories (public reference data); place selects and the pin (degrees, and a map to click with a Maps key); one PATCH action at a time, ILLEGAL_TRANSITION reads the item again. |
| `profile/` | `/workspace/profile`: `GET`/`PATCH /organizations/{id}` in sections. Bio, about us and contact hours go live at once (200); details (name, CR, licence, address), the office pin, the logo (`POST …/logo`, preview first) and a provider's categories and service area (always on the provider grant's company) open a change set (202): "Changes go live after review", the live values stay and the fields under review are named. Only the owner edits. Any other refusal is shown in the API's words. |
| `projects/` | `/workspace/projects` (development companies only, as the app): `GET /me/projects` with state chips filtered in the browser; `new` and `[id]`: the form by property type (attribute matrix), `POST`/`PATCH /me/projects`, a draft kept in this browser (`src/state/use-draft.ts`), "Visible after review". ROLE_NOT_APPROVED opens the verification status. |
| `engagements/` | `/workspace/engagements`: `GET /me/engagements?as=professional` with `?state=` chips. `EngagementView` is the company's detail `/workspace/engagements/<id>` (found as professional): confirm, decline. The client's view is `/engagements/<id>` (`src/features/engagements`, T324). |
| `bookings/` | `/workspace/bookings`: `GET /me/bookings?as=provider` with `?state=` chips. `BookingView` is the provider's detail `/workspace/bookings/<id>` (found as provider): confirm, decline, complete (optional amount paid) or cancel a confirmed booking. The requester's view is `/bookings/<id>` (`src/features/bookings`, T324). A maintenance provider alone has the workspace too (bookings and profile), as the app's T293. |

### Adding a workspace page (projects, bookings, engagements, profile)

1. Add the page under `app/[locale]/(workspace)/workspace/<path>/page.tsx`; the layout already gives it the guards and the frame.
2. In `nav.ts`, set `ready: true` on its item (the id, path and role rule are already there; change the rule only if the ticket says so) and add the label under `workspace.nav` in both message files if it is a new id.
3. Nothing else changes: the menu, the selected item (its path and every page below it) and `/workspace` (first destination) follow the list. `test/workspace/nav.test.ts` checks the rules.

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /me/properties`, `GET /properties/{id}` (owner scope), `POST /documents/listing`, `POST /properties`, `PATCH /properties/{id}`, `POST /properties/{id}/status`, `/renew`, `/resubmit`, `GET`/`POST /properties/{id}/availability`, `DELETE /properties/{id}/availability/{slot_id}`, `GET /me/viewings` (host); `GET`/`PATCH /organizations/{id}`, `POST /organizations/{id}/logo`, `GET`/`POST /me/projects`, `PATCH /me/projects/{id}`, `GET /me/engagements`, `PATCH /engagements/{id}`, `GET /me/bookings`, `PATCH /maintenance/bookings/{id}`; public `GET /reference/locations`, `GET /maintenance/categories` |

## 📏 Rules

- Desktop tables with state filters; same API rules as mobile.
- One API call per listing and action: no bulk actions.
- Account data stays in the memory query cache (emptied on sign-out); the pages are `private, no-store`.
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

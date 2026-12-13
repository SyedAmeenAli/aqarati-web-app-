<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Contact actions (web)

`apps/web/src/features/contact/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **contact**

</div>

> [!NOTE]
> **Call and WhatsApp on the listing, firm, provider and Aqarati Broker pages.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126.1 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Live (T323, T324) |

## 🎯 Purpose

A signed-in visitor's tap records a lead (`POST /leads`, one Idempotency-Key per intent; the API sets the web channel from `X-Client`) **before** anything is shown; only then is the item read again with the user's token for its contact. Call shows the number with Copy (and a `tel:` link on a touch screen); WhatsApp opens `https://wa.me/<digits>` in a new tab. A signed-out visitor gets sign-in links back to the page and nothing is recorded.

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `contact.ts` | Pure: the lead of each target (a broker has none in the contract: as the app, no lead), lead-then-read, `tel:` / `wa.me` links (E.164 only), what a refused tap says with its request id. |
| `ContactActions.tsx` | The island on the server-rendered pages: the sign-in links (the same HTML for every visitor), then the signed-in part, loaded when the browser is idle. |
| `SignedInActions.tsx` | The signed-in actions from the page's session store; Schedule a viewing on a listing opens `../viewings/BookViewing.tsx` in the page's `#listing-booking` slot. |
| `booking-slot.ts` | The id of that slot. |
| `primary.ts` | The page's own first action for a signed-in visitor (T324): Book on a provider's page (`../bookings/BookProvider.tsx`), Request engagement on a firm's page (`../engagements/RequestEngagement.tsx`), opened under the actions. |
| Tests | `../../../test/contact/`, `../../../e2e/viewings/contact.spec.ts`. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `POST /leads`; `GET /properties/:id`, `/professionals/:id`, `/maintenance/providers/:id`, `/aqarati-brokers/:id` (with the user's token, for `contact`) |

## 📏 Rules

- The number lives only in the component's memory: never stored, never in the page URL or the query cache, never logged; a sign-out or another user drops it.
- A failed lead shows no number and reads nothing; the error panel shows the request id.
- The server HTML never carries a contact: the renderer gets none.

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

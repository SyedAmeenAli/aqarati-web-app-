<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Properties & e-Broker (web)

`apps/web/src/features/properties/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **properties**

</div>

> [!NOTE]
> **Web implementation of properties & e-broker.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | 🟡 In progress — latest listings (landing), results (list / map) and the listing detail page |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** Properties category grid → Residential / Commercial / Agriculture / Industrial → Buy / Rent / Invest → results (list / map) → detail → schedule viewing; Sell via Aqary e-Broker (fee disclosure 'up to 2%'); my listings; listing form with media and deed.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `latest.ts` | Newest listings for the landing page (renderer, short in-process copy). |
| `listing.ts` | Detail URL rules: UUID id, canonical slug (301), expired → gone (410), gallery srcset. Pure, shared by the proxy and the page. |
| `gate.ts` | The proxy's check of a detail URL (one renderer call): 301, 410 or on to the page. |
| `detail.ts` | The listing for the detail page (server only, read once per request). |
| `json-ld.ts` | RealEstateListing structured data from public fields only, escaped for a script element. |
| Contact and booking | Call, WhatsApp and Schedule a viewing come from [`../contact/`](../contact/README.md) and [`../viewings/`](../viewings/README.md); the page keeps an empty `#listing-booking` slot for the calendar. |
| `ListingGallery.tsx`, `ShareButton.tsx`, `ListingMap.tsx` | Client pieces of the detail page: photos (keyboard, swipe), share, the map (only with `GOOGLE_MAPS_BROWSER_KEY`, loaded when in view). |
| `search.ts` | Results URL ↔ filter state: the query of `GET /properties` plus `view`, parameter cleaning (both digit sets), Apply / Reset URLs, the indexing rule. Pure. A URL with a parameter the page does not accept is sent private, no-store by `proxy.ts` (`hasUnknownParameter`): the CDN leaves that parameter out of its key, so a kept redirect would loop on the clean URL. |
| `results-metadata.ts` | Results page metadata: self canonical when indexable, otherwise noindex, follow with the category page as canonical. |
| `results.ts` | The first results page (server only, renderer, 25 per page; a map box reads its pins at once). |
| `PropertyResults.tsx`, `FilterPanel.tsx`, `ResultsMap.tsx`, `map-clusters.ts`, `use-property-api.ts` | Client pieces of the results page: load more (anonymous call with App Check), the filter panel / drawer / sheet, the map (box in the URL, clustered pins), the browser API client. |
| Tests | `apps/web/test/properties/`, `apps/web/e2e/public/detail.spec.ts`, `apps/web/e2e/public/results.spec.ts`. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /properties`, `GET /properties/:id`, `POST /properties`, PATCH / status / renew, `POST /leads`, `GET /properties/:id/availability` |

## 📏 Rules

- Shared ResultsShell (filter bar, list/map toggle, cursor pagination 25). Attribute filters per sub-type (beds, baths, land m², build m² — Ch. 16.2). Verified / Pending badge on the image. Contact actions need login.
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

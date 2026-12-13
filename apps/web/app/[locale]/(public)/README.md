<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Public pages

`apps/web/app/[locale]/(public)/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7124-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [app](../../README.md) › [[locale]](../README.md) › **(public)**

</div>

> [!NOTE]
> **Server-rendered from the API public scope; CDN-cached; indexable.**

| | |
|:--|:--|
| **Part of** | [`apps/web/app/[locale]`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §124 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | 🟡 In progress — landing and listing detail |

## 🎯 Purpose

Route group of the web app (Diagram 74).

## ✅ What this achieves in Aqarati

- Indexable, shareable pages that show exactly the public scope — and nothing a crawler should not see (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `not-found.tsx` | 404 of a public page that calls notFound(), inside the public shell. |
| `page.tsx` | Landing: search, modules, sponsored banner, featured listings. |
| `properties/` | Grid → market → Buy/Rent/Invest → results (first page SSR, then client); filters in the URL. |
| `properties/[id]/[[...slug]]/` | Listing detail, rendered per request and kept by the CDN for one HTML TTL. proxy.ts answers 301 for a wrong or missing slug and 410 for an expired listing (a page cannot); 404 if not public or the id is not a UUID. JSON-LD and link previews without contact details; contact and viewing go through sign-in. |
| `professionals/` | Development & Building directory: type tabs (a tab page is indexable, any other filter combination is `noindex, follow`), place and service filters, first page SSR then load more, grid / list / map views. |
| `professionals/[id]/[[...slug]]/` | Firm profile: projects, reviews, JSON-LD Organization without phone or email. proxy.ts answers 301 for a wrong slug; 404 if not public. Engagement, call and WhatsApp go through sign-in. |
| `projects/[id]/[[...slug]]/` | Project page: JSON-LD Place with the developer as Organization; 301 and 404 as above. |
| `maintenance/` | Provider directory and profiles; booking needs login. |
| `brokers/` | Aqarati Broker profiles. |
| `loan-calculator/` | Static page; client-side maths. |
| `legal/` | Terms and Privacy (EN/AR, approved versions). |
| `about-us/`, `about-us/[page]/` | The About pages moved from the old About site (`src/features/about/`): no API call, rendered per request (the locale layout's CSP nonce) and kept by the CDN for a day like the legal pages, indexable in production; any other page is a 404. |

## 📏 Rules

- No user token on the server; renderer principal only.
- Expired → 410; hidden/pending/rejected → 404.
- Deep filter combinations are `noindex`.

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

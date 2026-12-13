<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Design-system components

`apps/web/src/components/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123%2C%20%C2%A7125%2C%20%C2%A7128-674830?style=flat-square)

[Aqarati](../../../../README.md) › [apps](../../../README.md) › [web](../../README.md) › [src](../README.md) › **components**

</div>

> [!NOTE]
> **Web equivalents of the Flutter shared widgets (same names).**

| | |
|:--|:--|
| **Part of** | [`apps/web/src`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §123, §125, §128 · [Web application](../../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Part of the web layering (Ch. 123).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `CategoryGrid, ResultsShell` | Grid 2–6 columns; filters side panel on desktop, sheet on phones; list + map side by side ≥1024 px. |
| `PropertyCard, ProfessionalCard, ProviderCard` | Badge on image; real anchors. |
| `LocationFilter` | Keyboard comboboxes, bilingual. |
| `StatusBadge, StatusBanner` | Same states and reason-code messages. |
| `DocumentUpload` | Drag-and-drop, per-file progress, retry alone. |
| `ContactActions` | tel: / wa.me after login, lead event `channel=web`. |
| `AdBannerSlot` | Impression at ≥50% visible for 1 s. |
| `RoleSwitcher, ModuleTile, StarRating` | Keyboard operable, accessible names. |
| `primitives/` | Radix UI based dialog, menu, tabs, combobox. |
| `calendar/` | `WeekCalendar.tsx`: a week in Muscat time (Sunday to Saturday), previous/next week, each day with its entries or "No times". The page renders each entry and reads the data. Shared by the viewing times of a listing (W6) and the viewings (W7). |
| `public/directory/` | `directory-source.ts`: one list for three APIs (firms, maintenance providers, Aqarati Brokers): a page of cards and each card as an OrgCard with its map pins. Used by the professionals, maintenance and brokers directories. |
| `session/` | The frame of the session pages: guard, version banner, verification redirect, the notifications bell (`HeaderBell.tsx`) and the idle warning (`IdleSignOut.tsx`). |

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web/src`](../README.md) · [🏠 Repository](../../../../README.md) · [📐 Architecture](../../../../docs/architecture/README.md) · [🤝 Contributing](../../../../CONTRIBUTING.md) · [🔐 Security](../../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

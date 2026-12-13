<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Revalidation endpoint

`apps/web/app/api/revalidate/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20129%2C%20132.2-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [app](../../README.md) › [api](../README.md) › **revalidate**

</div>

> [!NOTE]
> **Refresh public pages after approvals, edits, hides, suspensions or expiry.**

| | |
|:--|:--|
| **Part of** | [`apps/web/app/api`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §129, §132.2 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Active (T320) |

## 🎯 Purpose

Infrastructure route of the rendering tier — not a business API (P1 preserved).

## ✅ What this achieves in Aqarati

- A listing appears on the web exactly when — and only while — a reviewer has approved it.

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `route.ts` | `POST { paths }` (1–100 page, sitemap or index paths) with a Google OIDC token of `jobs-sa` for `WEB_SELF_URL`; else 401 or 400 with no body. Revalidates each path and drops the in-memory copies (newest listings, sitemap feed); answers 204. The jobs service then invalidates the paths on the CDN. Logic: `src/features/seo/revalidate.ts`. |

## 📏 Rules

- Unreachable from the internet except `_telemetry` and `healthz` (Cloud Armor); the token check is the second wall.
- Logs the path count only, never the paths or the token.

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web/app/api`](../README.md) · [🏠 Repository](../../../../../README.md) · [📐 Architecture](../../../../../docs/architecture/README.md) · [🤝 Contributing](../../../../../CONTRIBUTING.md) · [🔐 Security](../../../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

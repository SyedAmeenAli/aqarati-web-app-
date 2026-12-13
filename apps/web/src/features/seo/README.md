<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Search engines, app links and revalidation (web)

`apps/web/src/features/seo/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20124%2C%20129-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **seo**

</div>

> [!NOTE]
> **Sitemaps, robots rules, app-link files and the logic of `POST /api/revalidate`.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 124.3, 124.4, 129.3 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Active (T320) |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `sitemap.ts` | File names, the 50,000 split, urlset and index XML with hreflang alternates, and the renderer's sitemap feed (kept at most 60 s, a failure 30 s, a crawl at most 60 s and 600 pages, so at most 60,000 entries per type until the API offers a cheaper feed). Server only. |
| `sitemap-routes.ts` | The answers of `/sitemap.xml` and `/sitemaps/<file>`: XML cached like public pages, 404 without `WEB_PUBLIC_ORIGIN` or the renderer, 503 when the API fails. |
| `server.ts` | This server's sitemap feed and settings. |
| `app-links.ts` | `apple-app-site-association` and `assetlinks.json` from `IOS_APP_ID`, `ANDROID_APP_PACKAGE`, `ANDROID_CERT_SHA256`; 404 while missing. |
| `robots.ts` | Robots rules per environment. |
| `revalidate.ts` | Path rules, the caller check (Google ID token of `JOBS_SA_EMAIL` for `WEB_SELF_URL`), the handler and what a revalidation clears. |
| `google-id-token.ts` | The token check with `google-auth-library`. Server only. |

## 📏 Rules

- Sitemaps list only what the renderer's `GET /public/sitemap` returns; absolute URLs only from `WEB_PUBLIC_ORIGIN`, never from the Host header.
- Revalidation answers carry no detail and the log has the path count only.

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

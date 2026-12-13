<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Next.js App Router

`apps/web/app/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123.1%2C%20%C2%A7124-674830?style=flat-square)

[Aqarati](../../../README.md) › [apps](../../README.md) › [web](../README.md) › **app**

</div>

> [!NOTE]
> **Route tree of the web app, grouped by rendering and access rules.**

| | |
|:--|:--|
| **Part of** | [`apps/web`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §123.1, §124 · [Web application](../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Route groups make the rendering matrix (Ch. 124.1) visible in the folder structure: public = server-rendered + cacheable; the rest = client-rendered + noindex.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 🗂️ Subfolders

| Folder | What it is |
|:--|:--|
| [`[locale]/`]([locale]/README.md) | Every page lives under `/en` or `/ar`. |
| [`%5Ftelemetry/`](%255Ftelemetry/README.md) | Receive client errors and Web Vitals from browsers at `/_telemetry` (Next.js treats folders starting with `_` as private, so the folder name encodes the underscore). |
| [`api/`](api/README.md) | Route handlers of the rendering tier that are not pages. |
| [`healthz/`](healthz/README.md) | Uptime checks. |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `api/revalidate/` | Internal endpoint for page refresh after state changes (OIDC jobs-sa only). |
| `sitemap.xml/` | Sitemap index of the files below (`src/features/seo/`). |
| `sitemaps/[file]/` | `<type>-<locale>.xml` (split `-2`, `-3` above 50,000 URLs) from `GET /public/sitemap` (public items only), and `static-<locale>.xml`. |
| `.well-known/` | `apple-app-site-association` and `assetlinks.json` for app links; 404 while their settings are missing. |
| `robots.ts` | Robots rules (`src/features/seo/robots.ts`): private paths disallowed in production, `Disallow: /` elsewhere. |

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web`](../README.md) · [🏠 Repository](../../../README.md) · [📐 Architecture](../../../docs/architecture/README.md) · [🤝 Contributing](../../../CONTRIBUTING.md) · [🔐 Security](../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

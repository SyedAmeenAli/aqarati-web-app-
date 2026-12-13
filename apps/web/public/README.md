<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Static public files

`apps/web/public/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123%2C%20%C2%A7133-674830?style=flat-square)

[Aqarati](../../../README.md) › [apps](../../README.md) › [web](../README.md) › **public**

</div>

> [!NOTE]
> **Files served as-is.**

| | |
|:--|:--|
| **Part of** | [`apps/web`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §123, §133 · [Web application](../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Supporting folder of the web app.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `.well-known/apple-app-site-association` | Universal Links → opens the iOS app for shared URLs. |
| `.well-known/assetlinks.json` | App Links → Android. |
| `firebase-messaging-sw.js` | FCM web service worker (only service worker; no offline mode). |
| `icons/` | Favicon, app icons, manifest images. |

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

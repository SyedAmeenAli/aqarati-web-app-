<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Web source

`apps/web/src/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123-674830?style=flat-square)

[Aqarati](../../../README.md) › [apps](../../README.md) › [web](../README.md) › **src**

</div>

> [!NOTE]
> **Non-route source of the web app, layered like the mobile app.**

| | |
|:--|:--|
| **Part of** | [`apps/web`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §123 · [Web application](../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Same one-way layering as Flutter (Diagram 73): pages → features → state → data/API → platform.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 🗂️ Subfolders

| Folder | What it is |
|:--|:--|
| [`api/`](api/README.md) | Typed access to `/api/v1`. |
| [`components/`](components/README.md) | Web equivalents of the Flutter shared widgets (same names). |
| [`features/`](features/README.md) | One folder per module, mirroring `apps/mobile/lib/screens`. |
| [`lib/`](lib/README.md) | Pure helpers. |
| [`platform/`](platform/README.md) | Wrappers for browser-side SDKs. |
| [`state/`](state/README.md) | Session, server cache, URL and form state. |

## 📏 Rules

- A page never imports the fetch wrapper directly.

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

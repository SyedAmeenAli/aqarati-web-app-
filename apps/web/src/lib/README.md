<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Helpers

`apps/web/src/lib/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7123%2C%20%C2%A7125%2C%20%C2%A7128-674830?style=flat-square)

[Aqarati](../../../../README.md) › [apps](../../../README.md) › [web](../../README.md) › [src](../README.md) › **lib**

</div>

> [!NOTE]
> **Pure helpers.**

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
| `format.ts` | Intl en-OM / ar-OM, OMR 3 decimals, Asia/Muscat days and times, Arabic-Indic digits. |
| `muscat-time.ts` | Muscat calendar days (YYYY-MM-DD, UTC+4 all year): day of an instant, instant of a day and time, week start (Sunday), day, time and weekday labels. Used by the calendars (W6, W7). |
| `idle-config.ts` | `IDLE_SIGN_OUT_MINUTES` (1 to 1440, default 30) and whether the idle test hook is allowed (development, dev, staging). |
| `phone.ts` | E.164 normalisation, both digit sets. |
| `redirect.ts` | Same-origin return-URL check. |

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

<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Authentication pages

`apps/web/app/[locale]/(auth)/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7124-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [app](../../README.md) › [[locale]](../README.md) › **(auth)**

</div>

> [!NOTE]
> **Login, signup (six purposes), phone OTP, document upload, forgot password, email action handler.**

| | |
|:--|:--|
| **Part of** | [`apps/web/app/[locale]`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §124 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Route group of the web app (Diagram 74).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `login/` | Firebase email + password, reCAPTCHA Enterprise, 'keep me signed in' (IndexedDB vs session persistence). |
| `signup/` | Purpose selection (six equal options). |
| `signup/[purpose]/` | Role-specific form + documents. |
| `verify-phone/` | OTP via API (Tamimah / WhatsApp). |
| `forgot/` | Firebase password-reset email. |
| `auth/action/` | Optional custom handler for Firebase email actions. |

## 📏 Rules

- Client-rendered; noindex.
- Post-login return URL accepted only as a same-origin relative path.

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

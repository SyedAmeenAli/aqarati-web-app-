<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Telemetry beacon

`apps/web/app/%5Ftelemetry/` → `POST /_telemetry`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A7129%2C%20%C2%A7132.2-674830?style=flat-square)

[Aqarati](../../../../README.md) › [apps](../../../README.md) › [web](../../README.md) › [app](../README.md) › **_telemetry**

</div>

> [!NOTE]
> **Receive client errors and Web Vitals from browsers.**

| | |
|:--|:--|
| **Part of** | [`apps/web/app`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 §129, §132.2 · [Web application](../../../../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

Infrastructure route of the rendering tier — not a business API (P1 preserved).

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `route.ts` | Writes structured logs (no personal data, URLs without query values) → Error Reporting and log-based metrics. Web Vitals and error types only (errors as Error Reporting entries, no message or stack from the browser); 204, or 400 / 413 for an invalid or oversized beacon (reading stops at 2 KB). Rules in `src/lib/telemetry.ts`. |

## 🚫 What must not go here

> [!WARNING]
> - Business endpoints or business logic — the API is the only door.
> - User tokens on the server, or user data in cacheable responses.
> - Contact details in server HTML, structured data or link previews.
> - Third-party analytics, chat or ad scripts; secrets; admin code.

---

<div align="center">

[⬆ `apps/web/app`](../README.md) · [🏠 Repository](../../../../README.md) · [📐 Architecture](../../../../docs/architecture/README.md) · [🤝 Contributing](../../../../CONTRIBUTING.md) · [🔐 Security](../../../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

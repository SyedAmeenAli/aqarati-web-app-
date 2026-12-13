<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Loan Calculator (web)

`apps/web/src/features/loan/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20section%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **loan**

</div>

> [!NOTE]
> **Web implementation of loan calculator.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 section 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Loan Calculator page (W3) |

## 🎯 Purpose

Mirrors the mobile feature so rules and copy stay identical (R-W4). **Screens:** Client-side loan estimate.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `calculator.ts` | The mobile "Loan payment" maths and rules: built-in terms (20 % / 5.5 % / 20 years), `loan_defaults`, `?price=` prefill, both digit sets, OMR with three decimals. Tests: `test/loan/`. |
| `LoanCalculator.tsx` | The form and result. Config defaults replace only the fields the visitor has not changed; a failed config call keeps the built-in terms. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /app/config?platform=web` (`loan_defaults`), from the browser; nothing is sent or stored |

## 📏 Rules

- Pure functions; not a bank application. Loan application with banks is FUTURE.
- Parity: update `docs/product/parity-matrix.md` if web behaviour differs from mobile.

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

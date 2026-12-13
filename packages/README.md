<div align="center">

<sub>AQARATI · عقاراتي — Shared packages</sub>

# Shared packages

`packages/`

![status](https://img.shields.io/badge/status-skeleton-956620?style=flat-square) ![owner](https://img.shields.io/badge/owner-Design%20%2B%20frontend%20leads-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A716%2C%20%C2%A7127.1%2C%20ADR--039-674830?style=flat-square)

[Aqarati](../README.md) › **packages**

</div>

> [!NOTE]
> **Assets and data shared by more than one app, generated once and consumed by mobile, web and admin.**

| | |
|:--|:--|
| **Part of** | [Aqarati repository](../README.md) |
| **Owner** | Mobile (`@Aqarati1/mobile`) |
| **Governed by** | Architecture v2.6 §16, §127.1, ADR-039 · [Frontend architecture](../docs/architecture/02-frontend.md) · [Web application](../docs/architecture/13-web-application.md) |
| **Status** | 🚧 Skeleton — no application code yet |

## 🎯 Purpose

The monorepo lets the three clients share brand tokens and the password blocklist instead of copying them. Application logic is **not** shared here — business rules live only in the API.

## ✅ What this achieves in Aqarati

- Mobile, web and admin look and behave as one brand from one set of tokens (ADR-039).
- Identical client-side rules (password blocklist) on every client.
- No business logic is shared here — that lives only in the API (P11).

## 🗂️ Subfolders

| Folder | What it is |
|:--|:--|
| [`design-tokens/`](design-tokens/README.md) | Single source for colours, typography, spacing, radii and elevation across all clients. |
| [`password-blocklist/`](password-blocklist/README.md) | The 10,000-entry common-password list used at signup on mobile and web. |

## 📏 Rules

- No business rules or API calls in shared packages.
- Generated outputs are reproducible from the source file by a script.

## 🚫 What must not go here

> [!WARNING]
> - Business rules, API calls or anything that decides access — that belongs in `apps/api`.

---

<div align="center">

[🏠 Repository](../README.md) · [📐 Architecture](../docs/architecture/README.md) · [🤝 Contributing](../CONTRIBUTING.md) · [🔐 Security](../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

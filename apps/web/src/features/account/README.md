<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Account (web)

`apps/web/src/features/account/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **account**

</div>

> [!NOTE]
> **Web implementation of account.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6, chapter 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Sign-in (W2), account (W5) |

## 🎯 Purpose

Mirrors the app's account screens: profile (name edit, email, phone), language (the URL locale and the profile's language together), change phone (the sign-up OTP form in change mode), sign out, log out of all devices (`POST /auth/log-out-all`, then this tab too), and account deletion as the app: what happens, the password (Firebase re-authentication), the typed word, `DELETE /me`; on 403 `RECENT_SIGN_IN_REQUIRED` the password is asked once more. The session ends at once when the deletion is scheduled; the sign-in page shows the 30-day grace notice with the date.

## ✅ What this achieves in Aqarati

- Browser access without install, desktop workspaces for business users, and indexable, shareable listing pages (new in v2.6).
- A third client of the same `/api/v1` — no web-only logic or data store (P11).
- Public pages server-rendered from the API's public scope only; authenticated screens render in the browser with the Firebase ID token (P12).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `SignInForm.tsx` | `/<l>/sign-in` (W2), with the reason of the last sign-out. |
| `SocialButtons.tsx` | "Continue with Google" and "Continue with Apple" on the sign-in page and the end-user sign-up path (T365): popup on desktop, redirect on phones, then home, the phone code, the short sign-up or the password link. |
| `AccountView.tsx` | `/<l>/account`: profile, language, roles, sign-out, log out of all devices. |
| `PhoneChangeView.tsx` | `/<l>/account/phone`: the new number, then the code. |
| `DeleteAccountView.tsx` | `/<l>/account/delete`: the deletion steps. The password stays in the field only until Firebase answers. |
| `actions.ts` | The account calls and their error mapping (as mobile `AccountController`). |
| `SuspendedView.tsx` | The suspension page. |
| `../../../test/account/` | Unit tests; `../../../e2e/account/` Playwright EN + AR. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET/PATCH /me`, `DELETE /me`, `POST /auth/log-out-all`, `POST /auth/verify-phone/start`, `POST /auth/verify-phone`; Firebase `reauthenticateWithCredential`. `POST /auth/step-up` is the admin console's and is not called. |

## 📏 Rules

- Account deletion is a store requirement and is live at launch.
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

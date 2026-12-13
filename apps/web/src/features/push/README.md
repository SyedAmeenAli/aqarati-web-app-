<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Web push

`apps/web/src/features/push/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20126.1-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **push**

</div>

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6, 126.1 (web push opt-in, decision #50) · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Opt-in, registration, refresh, sign-out, foreground toasts (T329) |

## 🎯 Purpose

Browser notifications only for users who ask: "Notify me" on the notifications and account pages. The browser prompt opens only from that click; a blocked site gets an explanation and is never asked again.

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `state.ts` | The control's states and transitions (pure). |
| `controller.ts` | The flow: prompt on click, `getToken`, `POST /me/devices { fcm_token, platform: "web" }`, refresh when the token changes, `deleteToken` on sign-out (3 s cap). |
| `page.ts` | The page's controller: the IndexedDB marker (`aqarati-push`: Firebase UID and a SHA-256 of the token, never the token) and the sign-out clean-up. |
| `link.ts` | Same-origin rule for the page a push opens; `public/firebase-messaging-sw.js` carries the same rule (one test table checks both). |
| `PushControl.tsx`, `PushMessages.tsx` | The "Notify me" control and the toast of a push that arrives while a tab is visible (the unread count is asked again). |

The worker (`public/firebase-messaging-sw.js`, scope `/`) reads FCM's payload itself, so it loads no script and needs no settings; it has no fetch handler and stores nothing. Browser side of Firebase Messaging: `src/platform/push.ts`. Settings: `FCM_VAPID_PUBLIC_KEY`, `FIREBASE_APP_ID`, `FIREBASE_MESSAGING_SENDER_ID` (`example.env`).

<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Document uploads (web)

`apps/web/src/features/documents/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **documents**

</div>

> [!NOTE]
> **One document upload per slot, reused by verification, listings (T327) and the organisation logo (T328).**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6, chapter 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Uploads (W4) |

## 🎯 Purpose

Drag-and-drop or picker, checked in the browser (PDF, JPEG, PNG by their first bytes; 10 MB) before anything is sent, one `POST /documents` per file with its progress, a 5-minute timeout and its own Retry. Messages as mobile (`FILE_INFECTED`, `UNSUPPORTED_MEDIA_TYPE`, `PAYLOAD_TOO_LARGE`, `DOCUMENT_STORAGE_UNAVAILABLE`).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `Uploader.tsx` | The slot: drop zone, file picker, expiry date (expiry-tracked types), progress, message, Retry. |
| `upload-queue.ts` | Per-slot state machine; one `Idempotency-Key` per file intent, reused on Retry; the file is held in memory only. |
| `upload-transport.ts` | `POST /documents` (a grant's documents) and `POST /documents/listing` (a listing's) as multipart through the session's API wrapper, over XMLHttpRequest for upload progress. The file name is never sent. |
| `labels.ts` | Document types, the 13 reason codes and the documents each role needs (as the API and mobile). |

## 📏 Rules

- Files are never written to browser storage (IndexedDB, localStorage, cache), logs or telemetry.
- The browser check is for usability only: the API reads the type from the content and scans every file.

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

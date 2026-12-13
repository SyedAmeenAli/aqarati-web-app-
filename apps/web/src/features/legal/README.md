<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Terms and Privacy (web)

`apps/web/src/features/legal/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20section%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **legal**

</div>

> [!NOTE]
> **The legal pages, built from the same texts as the app.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 section 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Terms and Privacy pages (W3) |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `source.ts` | The two kinds (`terms`, `privacy`) and where their texts live: `apps/mobile/assets/legal/<kind>_<language>.md`, never edited here. |
| `markdown.ts` | Headings 1 to 3, paragraphs and `- ` lists as blocks; raw HTML or any other Markdown throws. Tests: `test/legal/`. |
| `texts.ts` | The copies made by `scripts/legal-texts.mjs` before dev and build, imported as text: they are part of the server bundle, and the mobile folder never enters the image. |

## 📏 Rules

- A text with raw HTML, unsupported Markdown or no title stops `npm run build` (`scripts/legal-texts.mjs`).
- Rendered as React text, never as HTML; any kind other than terms and privacy is a 404.
- A change to the app's texts shows in the next web build.

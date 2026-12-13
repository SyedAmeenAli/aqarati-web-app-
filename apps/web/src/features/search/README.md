<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Global search (web)

`apps/web/src/features/search/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20section%20126-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **search**

</div>

> [!NOTE]
> **One search box across listings, companies and maintenance providers.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 section 126 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Search page and the `/` shortcut (W3) |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `search.ts` | The query rules (2 to 100 characters, the contract's limits; spaces collapsed), `types=`, what a failed search shows (too short, rate limited with `Retry-After`, error with its request ID) and the `/` shortcut rule. Tests: `test/search/`. |
| `links.ts` | Every web path of a result and of See all, in one place. |
| `SearchView.tsx` | `/<locale>/search`: the words come from the URL, so the page HTML is the same for every search; one section per group with every item the API sent. |

## 🔌 Interfaces

| | |
|:--|:--|
| **API** | `GET /search`, from the browser: the signed-in user's token, or the public client (App Check) when signed out; never through the renderer |

## 📏 Rules

- Search pages are `noindex`; the words never appear in the server HTML.
- No saved searches or search history (not in the MVP).

<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# About pages (web)

`apps/web/src/features/about/`

![status](https://img.shields.io/badge/status-active-2E7D32?style=flat-square) ![owner](https://img.shields.io/badge/owner-Web%20team-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20section%20124-674830?style=flat-square)

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **about**

</div>

> [!NOTE]
> **The old About site's pages under `/<locale>/about-us`, with the same words in English and Arabic.**

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Governed by** | Architecture v2.6 section 124 · [Web application](../../../../../docs/architecture/13-web-application.md) |
| **Status** | ✅ 15 pages, EN + AR (T331) |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `about-redirects.ts` | The 15 pages, their new paths and the redirect table: each old English path (`/faq`) and Arabic path (`/ar/faq`), with or without one trailing slash, to `/en/about-us/faq` or `/ar/about-us/faq`; the old Privacy and Cookies pages to `/<locale>/legal/privacy` and Terms to `/<locale>/legal/terms`; any other path under `/ar/` to `/ar/about-us`, anything else to `/en/about-us`. `ABOUT_LB_RULES` is the load balancer's copy, written to `infra/terraform/modules/load-balancer/about-redirects.json` by `scripts/about-redirects-json.mjs`; `test/about/redirects.test.ts` fails when they differ or when a page of the old site's sitemap is missing. |
| `pages.ts` | The message group of each page, and the old site's numbers: fee rate and example transaction. |
| `contact.ts`, `DirectContact.tsx` | The Contact page's phone and email, written only in `contact.ts` (the page and the e2e test read them from there), and their links. An empty value hides its line; both empty hide the block. |
| `metadata.ts` | Title, description, canonical, hreflang and Open Graph through `src/lib/seo.ts`; indexable only in production. |
| `sections.tsx`, `views.tsx` | Server components: the shared sections and one view per page. No client code. |
| `AboutPageBody.tsx` | The page body and the About links (Explore, Company, Legal; Legal opens the `/legal` pages). |
| `about.css` | Styles, every class starting with `.about`; logical properties only. |
| `illustrations/` | The seven illustrations cleared in the old site's image audit, imported so they are served from `/_next/static/media`. |

The words live in `messages/en.json` and `messages/ar.json` under `aboutUs`, copied from the old site's content files.

The pages call no API. They still render per request, because the `[locale]` layout sets a CSP nonce per request, and the CDN keeps them for a day (`src/lib/cache.ts`, `static` group), like the Loan Calculator and the legal pages.

## 📏 Rules

- No legal text here: [`/legal`](../legal/README.md) is the one source of Privacy and Terms.
- Words are the old site's, unchanged; a change there is a change here, in both languages.
- Only images cleared in the old site's image audit; no photos, app screens or portraits until they are cleared.
- No form, no tracking script, no external font or request: the pages are plain server HTML with the app's own scripts.
- A new page goes in `ABOUT_PAGES`, `PAGE_KEYS`, both message files and the JSON copy; the tests list the rest.

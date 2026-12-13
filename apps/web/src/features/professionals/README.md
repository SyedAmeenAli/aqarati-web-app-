<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Development & Building (web)

`apps/web/src/features/professionals/`

[Aqarati](../../../../../README.md) › [apps](../../../../README.md) › [web](../../../README.md) › [src](../../README.md) › [features](../README.md) › **professionals**

</div>

| | |
|:--|:--|
| **Part of** | [`apps/web/src/features`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |
| **Status** | In progress: directory, firm profile and project page |

## Purpose

Public pages for construction companies, developers, architects and designers. Server first page from the renderer, then "load more" from the public API in the browser. No contact data in HTML, structured data or previews.

## What goes here

| Path | Contents |
|:--|:--|
| `routes.ts`, `gate.ts` | Detail URL rules (UUID id, canonical slug) and the proxy gate that answers 301 or 404, also for Aqarati Brokers and maintenance providers. |
| `directory.ts`, `directory-metadata.ts` | Query parsing, place tree, `bbox`, canonical URL and the indexing rule. |
| `read.ts` | Server reads from the renderer. |
| `pager.ts`, `use-pager.ts`, `LoadMoreControl.tsx`, `MoreLists.tsx` | Cursor paging in the browser. |
| `DirectoryResults.tsx`, `DirectoryMap.tsx` | Grid / list / map views over `components/public/directory/directory-source.ts`; the map needs the public Maps key, the list always works. The server passes built cards, never raw API cards. |
| `ReviewList.tsx`, `ProjectList.tsx`, `cards.ts` | Shared review list (Report per row through `../reviews/ReportLink.tsx`, T324), project cards, OrgCard data. The firm page's Request engagement opens `../engagements/RequestEngagement.tsx`. |
| `json-ld.ts`, `JsonLdScript.tsx` | Organization and Place structured data. |
| `text.ts` | Hides contact details in free text; digits and dates by locale. |
| `PortfolioSection.tsx` | A company's approved portfolio on its profile (T365); hidden when it has none. |
| `PortfolioGallery.tsx` | The portfolio grid with lazy images and the modal photo dialog (focus kept inside, Esc closes, focus returns). |
| `gallery.ts` | Arrow, Home and End keys of the photo dialog, in reading direction. |
| `ServicesChips.tsx` | The services a company offers, as chips in the page language; hidden when it has none. |
| `UnitsTable.tsx` | A developer project's units with type and status filters on the page; hidden when there are none. |
| `units.ts` | Unit filters and the "Built by" / "Developed by" label, shared by the project page and the table. |

## Contract gaps

The pages show what the generated contract carries and add no fields of their own.

| Missing in the contract | What the page shows instead |
|:--|:--|
| Project gallery, status and description (`ProjectDetail`) | Name, kind of property, size facts, place and the developer. |
| Service area of a firm (`ProfessionalProfile`) | The address and the head-office pin. |
| Slug of the developer on `CompanyRef` | A link by id only; the proxy answers 301 to the canonical URL. |

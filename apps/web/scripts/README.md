<div align="center">

<sub>AQARATI · عقاراتي — Aqarati web app</sub>

# Build scripts

`apps/web/scripts/`

[Aqarati](../../../README.md) › [apps](../../README.md) › [web](../README.md) › **scripts**

</div>

> [!NOTE]
> **Checks that run as part of the web build.**

| | |
|:--|:--|
| **Part of** | [`apps/web`](../README.md) |
| **Owner** | DevOps & Web (`@Aqarati1/devops-web`) |

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `bundle-budget.mjs` | After `next build`: for each route (`/en` and `/ar` count once), the gzipped first-load JavaScript (shared runtime plus the route's layout and page chunks, each file once, read from the `.next` build manifests) against `bundleBudget.jsGzipKb` in `package.json`. A route over the budget fails the build and is named with its size; no routes or no JavaScript also fails. Prints every route and the largest. Tested in `test/bundle-budget.test.ts`. |
| `about-redirects-json.mjs` | By hand, after changing the About redirect table: writes its load balancer rules to `infra/terraform/modules/load-balancer/about-redirects.json` (Node 24 strips the TypeScript types). `test/about/redirects.test.ts` fails while they differ. |
| `password-blocklist.mjs` | Before dev and build: copies the common-password list of `packages/password-blocklist` to `public/password-blocklist/` under a content-hashed name; `next.config.ts` gives the browser its path. Tested in `test/onboarding/blocklist.test.ts`. |
| `legal-texts.mjs` | Before dev and build: checks the app's Terms and Privacy texts (`apps/mobile/assets/legal`; raw HTML, unsupported Markdown or no title stops the build) and copies them to `legal/` (git-ignored), which the legal pages import as text. Tested in `test/legal/markdown.test.ts`. |

## 📏 Rules

- Raise the budget only in a reviewed pull request that says why the route grew.

---

<div align="center">

[⬆ `apps/web`](../README.md) · [🏠 Repository](../../../README.md)

</div>

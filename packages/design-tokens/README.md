<div align="center">

<sub>AQARATI · عقاراتي — Shared packages</sub>

# Design tokens

`packages/design-tokens/`

![status](https://img.shields.io/badge/status-active-825C3F?style=flat-square) ![owner](https://img.shields.io/badge/owner-Design%20%2B%20frontend%20leads-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A716%2C%20%C2%A7127.1-674830?style=flat-square)

[Aqarati](../../README.md) › [packages](../README.md) › **design-tokens**

</div>

> [!NOTE]
> **Single source for colours, typography, spacing, radii and elevation across all clients.**

| | |
|:--|:--|
| **Part of** | [`packages`](../README.md) |
| **Owner** | Mobile (`@Aqarati1/mobile`) |
| **Governed by** | [Brand: colour and typography](../../docs/design/brand.md) · Architecture v2.6 §127.1 · [Frontend architecture](../../docs/architecture/02-frontend.md) · [Web application](../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Active — tokens, generated Dart and CSS outputs, bundled fonts |

## 🎯 Purpose

Brand consistency across Flutter and React fails if each team types hex codes by hand. Tokens are defined once and generated with Style Dictionary (ADR-039, RECOMMENDED).

## ✅ What this achieves in Aqarati

- One brand across Flutter and React from one source file.

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `tokens.json` | **The only source** of brand values: `color`, `font`, `type`, `type-app`, `space`, `layout`, `radius`, `elevation`, `control`, `icon`, `motion`, `press`, `glass` (Style Dictionary v5 / DTCG format, `$value` + `$type`). |
| `style-dictionary.config.mjs` | Build configuration: `flutter` and `css` platforms. The `css` platform lists its transforms without v5's `time/seconds`, so the durations stay in milliseconds. |
| `lib/tokens.g.dart` | Generated, committed. `AqaratiTokens` class consumed by `apps/mobile` and `apps/admin-web`. |
| `lib/glass_spec.dart`, `lib/glass_surface.dart`, `lib/motion.dart`, `lib/aq_icons.dart` | Shared primitives: `GlassSpec`, `AqGlassSurface` (navigation only; solid in high contrast or reduced transparency), `AqMotion.duration` (zero when animations are disabled), `AqIcons` / `AqIcon` (the brand SVG set at the icon sizes 18, 22, 26, 28; tinted text/primary by default; `directional` icons mirror in RTL; hidden from screen readers). |
| `assets/brand/` | Master logo, mark and symbol SVGs; `intro/` (brand intro film and its stills) and `entry/` (entry photographs). Copied unchanged; provenance and sizes in [`SOURCE.md`](SOURCE.md). |
| `assets/icons/aq/` | The 45 brand icons (SVG), one per `AqIcons` name. |
| `css/tokens.css` | Generated, committed. `:root` CSS variables (`--color-brand-primary`, `--color-light-text-primary`, `--font-heading`, `--type-h1-size`, `--space-1`, `--radius-md`, `--type-app-body-medium-size`, `--control-button`, `--elev-1`, `--motion-reveal`, `--ease-standard`, `--press-button`, `--glass-tint`, …) consumed by `apps/web`. Dark elevation and glass override the same names under `:root[data-theme='dark']`. |
| `scripts/contrast-check.mjs` | WCAG 2.x contrast check for every text / background pair. |
| `fonts/` | Fraunces, Plus Jakarta Sans, IBM Plex Sans Arabic (Regular, Medium, SemiBold, Bold) with each family's `*-OFL.txt` licence (SIL Open Font License 1.1). Bundled — no runtime font CDN (decision #45). |
| `pubspec.yaml` | Dart package `aqarati_design_tokens`; declares the three font families and the brand assets. |
| `SOURCE.md` | Design-repository commit the values and assets were copied from, with each asset's path and size. |

Generated files live in `lib/` and `css/` because `build/` and `dist/` are gitignored at the repository root.

## 🛠️ Commands

Run in `packages/design-tokens` (Node.js 24):

```bash
npm ci              # install the pinned Style Dictionary
npm run build       # regenerate lib/tokens.g.dart and css/tokens.css
npm run contrast    # fail if a text / background pair is below its WCAG class
```

The build is deterministic: running it on an unchanged `tokens.json` produces byte-identical files, so `npm run build && git diff --exit-code` must stay clean.

## 🔌 How apps depend on it

**Flutter** (`apps/mobile`, `apps/admin-web`), as a path dependency:

```yaml
dependencies:
  aqarati_design_tokens:
    path: ../../packages/design-tokens
```

```dart
import 'package:aqarati_design_tokens/tokens.g.dart';

const h1 = TextStyle(
  fontFamily: AqaratiTokens.typeH1Family,
  package: 'aqarati_design_tokens', // fonts are bundled in this package
  fontSize: AqaratiTokens.typeH1Size,
  height: AqaratiTokens.typeH1LineHeight / AqaratiTokens.typeH1Size, // TextStyle.height is a multiplier
  fontWeight: FontWeight.w600, // AqaratiTokens.typeH1Weight
  color: AqaratiTokens.colorLightTextPrimary,
);
```

Dimensions (spacing, layout, radius, control and icon sizes) are logical pixels (`double`); `press*` and `typeApp*Height` are plain numbers (a scale and a multiplier). Elevation tokens are `List<BoxShadow>` per theme (`elevationLight1`, `elevationDark1`, …; `elevation0` is none), motion tokens are `Duration` and `Cubic`, glass tokens are `GlassSpec`.

**Web** (`apps/web`): import `css/tokens.css` and use the variables, e.g. `color: var(--color-light-text-primary)`.

## 📏 Rules

- Change tokens in `tokens.json` only, then run `npm run build` and commit the generated files; never edit generated files.
- Every colour pair used for text must pass `npm run contrast`.
- Colours come in a `light` and a `dark` set with the same names (`color.light.text.primary`, `color.dark.text.primary`, …); `color.brand.*` is shared by both themes. Dark is designed, not inverted.
- Light `text.tertiary` passes only for large text (≥ 18.66 px bold or ≥ 24 px). `disabled` is for inactive controls only (exempt from contrast). `surface.tonal` is translucent and is measured over `background.primary`.
- Labels on a `brand.primary` fill use the theme's `on-brand` (or light `background.secondary`). Never `text.primary` on Mocha, and never light text on the dark Mocha `#B98A64`.
- Mobile text styles come from the 15 `type-app` roles (`display-large` … `label-small`, one per Flutter `TextTheme` slot), each with `family`, `size` (px), `height` (a multiple of the size), `weight` and `tracking` (px). The web and admin console use the 12 `type` roles (`display-large` … `caption`) with `line-height` in px. Never type a font size in an app.
- Spacing uses `space.1` … `space.11` (4 – 80 px). **Deprecated:** `space.xs`, `sm`, `md`, `lg`, `xl`, `2xl`, `3xl` are aliases of `space.1`, `2`, `3`, `4`, `6`, `7`, `9` until P2 removes them; do not use them in new code.
- Radius: `none`, `sm` (10), `md` (18), `lg` (28); `pill` (999) for status chips only. **Deprecated:** `radius.xl` (= `md`), `xxl` and `hero` (= `lg`) are aliases until the admin console moves (T88); do not use them in new code.
- Motion: `motion.duration.micro` … `hero` and `motion.easing.standard`, `emphasized`, `spring`, `enter`, `exit`. **Deprecated:** `motion.duration.emphasis` (= `slow`) and `motion.easing.emphasis` (= `emphasized`).
- Layout: content at most `layout.max-content` (520) wide with a `layout.gutter` (24) margin; controls use `control.*` heights and a 48 px tap target.
- Glass is for navigation surfaces only.
- Token changes affect mobile, admin console and web: announce them to the other client owners.

## 🚫 What must not go here

> [!WARNING]
> - Business rules, API calls or anything that decides access — that belongs in `apps/api`.

---

<div align="center">

[⬆ `packages`](../README.md) · [🏠 Repository](../../README.md) · [📐 Architecture](../../docs/architecture/README.md) · [🤝 Contributing](../../CONTRIBUTING.md) · [🔐 Security](../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

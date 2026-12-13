# Source of the brand values and assets

| | |
|:--|:--|
| **Repository** | `SyedAmeenAli/Aqarati-Final-UI-UX` (the final UI design) |
| **Commit** | `5a27396684e7585a0cbfb69059bae697b6d45fac` (17 Oct 2026) |
| **Values copied** | Through [`docs/design/brand.md`](../../docs/design/brand.md) v3, which copies `lib/core/aq/aq_tokens.dart` and `aq_typography.dart`: colours, mobile type scale, layout, radius, elevation, controls, icon sizes, motion, press and glass in `tokens.json`. Where brand.md and the design repository differ, brand.md wins. |
| **Ownership** | The logo artwork belongs to the client. It is bundled for the Aqarati apps only. |

## Assets copied unchanged

| From the design repository | To this package | Size |
|:--|:--|:--|
| `assets/logo/aqarati_master.svg` | `assets/brand/aqarati-master.svg` | 27,250 B (26.6 KB) |
| `assets/logo/aqarati_logo_mark.svg` | `assets/brand/aqarati-mark.svg` | 6,818 B (6.7 KB) |
| `assets/branding/aqarati_intro.mp4` | `assets/brand/intro/aqarati_intro.mp4` | 1,046,689 B (1022.2 KB) |
| `assets/branding/aqarati_intro_poster.jpg` | `assets/brand/intro/aqarati_intro_poster.jpg` | 14,529 B (14.2 KB) |
| `assets/branding/aqarati_intro_last.jpg` | `assets/brand/intro/aqarati_intro_last.jpg` | 47,415 B (46.3 KB) |
| `assets/entry/entry_bg_01.jpg` | `assets/brand/entry/entry_bg_01.jpg` | 342,510 B (334.5 KB) |
| `assets/entry/oman_terrace_2k.jpg` | `assets/brand/entry/oman_terrace_2k.jpg` | 695,088 B (678.8 KB) |
| `assets/icons/aq/*.svg` (42 icons) | `assets/icons/aq/` | 10,336 B in total (10.1 KB) |

Icons: `account`, `activity`, `agent`, `alert`, `architecture`, `area`, `bed`, `calendar-check`, `calendar-x`, `calendar`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `clock`, `close`, `construction`, `development`, `edit`, `explore`, `eye-off`, `eye`, `globe`, `home`, `info`, `interior`, `lock`, `moon`, `more`, `phone`, `pin`, `plus`, `refresh`, `search`, `send`, `shield`, `star-fill`, `star`, `sun`, `sunrise`, `user`, `verified`.

Drawn for T98 in the same style (24 grid, 1.6 stroke, round caps), because the design draws these with Material icons: `bell`, `calculator`, `wrench`. Pending design review.

Not copied: `assets/properties/`, `assets/raw_media/`, `assets/businesses/`, `assets/ads/`, demo data, `google_g.svg`, `apple_logo.svg`, and the variable font files in `assets/fonts/` (the static fonts in `fonts/` are used).

`assets/brand/aqarati-symbol.svg` and `aqarati-master-transparent.svg` are kept unchanged from the brand site (`SyedAmeenAli/Brand-Visualization`, commit `d758d48dac0b41c43e762c7ad00815d7a4c0fdde`).

To update: change [`docs/design/brand.md`](../../docs/design/brand.md) first, copy the values and assets from a newer commit of the design repository, record that commit here, then run `npm run build`.

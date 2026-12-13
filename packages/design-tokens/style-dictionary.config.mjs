// Style Dictionary v5 build: tokens.json -> lib/tokens.g.dart (Flutter) and css/tokens.css (web).
// Outputs live in lib/ and css/ because build/ and dist/ are gitignored at the repo root.
import StyleDictionary from 'style-dictionary';

const valueOf = (token, options) => (options.usesDtcg ? token.$value : token.value);
const typeOf = (token, options) => (options.usesDtcg ? token.$type : token.type);
const isType = (type) => (token, options) => typeOf(token, options) === type;

const rgbo = (channels, alpha) => `Color.fromRGBO(${channels.split(' ').join(', ')}, ${Number(alpha)})`;

// "0 2px 8px 0 rgb(45 40 35 / 0.06)" -> BoxShadow list; "none" -> empty list.
function shadowToDart(value) {
  if (value === 'none') return '<BoxShadow>[]';
  const match = value.match(/^(-?[\d.]+)(?:px)? (-?[\d.]+)(?:px)? ([\d.]+)(?:px)? (-?[\d.]+)(?:px)? rgb\((\d+ \d+ \d+) \/ ([\d.]+)\)$/);
  if (!match) throw new Error(`Unsupported shadow value: ${value}`);
  const [, x, y, blur, spread, channels, alpha] = match;
  const spreadArg = Number(spread) === 0 ? '' : `, spreadRadius: ${spread}`;
  return `<BoxShadow>[BoxShadow(color: ${rgbo(channels, alpha)}, offset: Offset(${x}, ${y}), blurRadius: ${blur}${spreadArg})]`;
}

function glassToDart({ tint, alpha, border, edge, blur, saturation }) {
  return `GlassSpec(tint: ${rgbo(tint, 1)}, tintAlpha: ${alpha}, edge: ${rgbo(border, 1)}, edgeAlpha: ${edge}, blur: ${parseFloat(blur)}, saturation: ${saturation})`;
}

// Brand-site CSS names (--elev-1, --motion-fast, --ease-standard, --glass-tint); theme-specific
// elevation and glass go under the dark selector with the same names.
const DARK_SELECTOR = ":root[data-theme='dark']";

function cssEntries(token) {
  const [group, a, b] = token.path;
  const value = token.$value ?? token.value;
  const themed = (group === 'elevation' || group === 'glass') && (a === 'light' || a === 'dark');
  const theme = themed ? a : 'root';
  if (group === 'glass') {
    return [
      ['glass-tint', value.tint],
      ['glass-alpha', value.alpha],
      ['glass-border', value.border],
      ['glass-edge', value.edge],
      ['glass-blur', value.blur],
      ['glass-saturation', value.saturation],
    ].map(([name, v]) => ({ theme: a, name, value: v }));
  }
  if (group === 'elevation') return [{ theme, name: `elev-${theme === 'root' ? a : b}`, value }];
  if (group === 'motion') return [{ theme, name: a === 'easing' ? `ease-${b}` : `motion-${b}`, value }];
  return [{ theme, name: token.name, value }];
}

export default {
  source: ['tokens.json'],
  hooks: {
    formats: {
      // flutter/class.dart imports only dart:ui and omits the final newline; the end-of-file-fixer
      // hook would add one and break the drift check.
      'flutter/class.dart/aqarati': async (args) => {
        const output = await StyleDictionary.hooks.formats['flutter/class.dart'](args);
        const imports = ["import 'package:flutter/animation.dart';", "import 'package:flutter/painting.dart';", '', "import 'glass_spec.dart';"];
        const withImports = output.replace("import 'dart:ui';", imports.join('\n'));
        return withImports.endsWith('\n') ? withImports : `${withImports}\n`;
      },
      'css/variables/aqarati': ({ dictionary }) => {
        const blocks = { root: [], dark: [] };
        for (const token of dictionary.allTokens) {
          for (const entry of cssEntries(token)) {
            const comment = token.$description ? ` /** ${token.$description} */` : '';
            blocks[entry.theme === 'dark' ? 'dark' : 'root'].push(`  --${entry.name}: ${entry.value};${comment}`);
          }
        }
        const block = (selector, lines) => `${selector} {\n${lines.join('\n')}\n}\n`;
        return [
          '/**\n * Do not edit directly, this file was auto-generated.\n */\n',
          block(':root', blocks.root),
          block(DARK_SELECTOR, blocks.dark),
        ].join('\n');
      },
    },
    transforms: {
      'fontFamily/flutter/literal': {
        type: 'value',
        filter: isType('fontFamily'),
        transform: (token, _, options) => `'${valueOf(token, options)}'`,
      },
      'shadow/flutter/boxShadow': {
        type: 'value',
        filter: isType('shadow'),
        transform: (token, _, options) => shadowToDart(valueOf(token, options)),
      },
      'duration/flutter/literal': {
        type: 'value',
        filter: isType('duration'),
        transform: (token, _, options) => `Duration(milliseconds: ${parseFloat(valueOf(token, options))})`,
      },
      'cubicBezier/flutter/literal': {
        type: 'value',
        filter: isType('cubicBezier'),
        transform: (token, _, options) => `Cubic(${valueOf(token, options).join(', ')})`,
      },
      'glass/flutter/literal': {
        type: 'value',
        filter: isType('glass'),
        transform: (token, _, options) => glassToDart(valueOf(token, options)),
      },
    },
  },
  platforms: {
    flutter: {
      transformGroup: 'flutter',
      transforms: [
        'fontFamily/flutter/literal',
        'shadow/flutter/boxShadow',
        'duration/flutter/literal',
        'cubicBezier/flutter/literal',
        'glass/flutter/literal',
      ],
      // Dimensions are authored in px (logical pixels in Flutter); a base of 1 keeps
      // size/flutter/remToDouble from scaling them as rem.
      basePxFontSize: 1,
      buildPath: 'lib/',
      files: [
        {
          destination: 'tokens.g.dart',
          format: 'flutter/class.dart/aqarati',
          options: { className: 'AqaratiTokens' },
        },
      ],
    },
    css: {
      // The v5 `css` transform group, without `time/seconds`: v5 added it, and it would write the durations
      // in seconds (0.11s) where the tokens, the web CSS and the Dart output keep milliseconds (110ms).
      transforms: [
        'attribute/cti',
        'name/kebab',
        'html/icon',
        'size/rem',
        'color/css',
        'asset/url',
        'fontFamily/css',
        'cubicBezier/css',
        'strokeStyle/css/shorthand',
        'border/css/shorthand',
        'typography/css/shorthand',
        'transition/css/shorthand',
        'shadow/css/shorthand',
      ],
      buildPath: 'css/',
      files: [{ destination: 'tokens.css', format: 'css/variables/aqarati' }],
    },
  },
};

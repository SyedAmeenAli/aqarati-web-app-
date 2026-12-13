import 'dart:convert';
import 'dart:io';

import 'package:aqarati_design_tokens/glass_spec.dart';
import 'package:aqarati_design_tokens/tokens.g.dart';
import 'package:flutter/animation.dart';
import 'package:flutter/painting.dart';
import 'package:flutter_test/flutter_test.dart';

/// `tokens.json`, for checking the generated Dart against its source.
final Map<String, dynamic> _json = jsonDecode(File('tokens.json').readAsStringSync()) as Map<String, dynamic>;

/// The raw `$value` at [path] (dot-separated), following `{...}` references.
Object? _source(String path) {
  final node = path.split('.').fold<Object?>(_json, (node, key) => (node as Map<String, dynamic>)[key]);
  final value = (node as Map<String, dynamic>)[r'$value'];
  final ref = value is String ? RegExp(r'^\{(.+)\}$').firstMatch(value) : null;
  return ref == null ? value : _source(ref.group(1)!);
}

/// A `#RRGGBB` or `#RRGGBBAA` source colour as a Flutter [Color].
Color _hex(String hex) {
  final rgb = int.parse(hex.substring(1, 7), radix: 16);
  final alpha = hex.length == 9 ? int.parse(hex.substring(7), radix: 16) : 0xFF;
  return Color((alpha << 24) | rgb);
}

double _px(Object? value) => double.parse((value! as String).replaceAll('px', ''));

void main() {
  group('colours (brand.md v3)', () {
    test('light theme', () {
      expect(AqaratiTokens.colorLightBackgroundPrimary, const Color(0xFFEDE1D4));
      expect(AqaratiTokens.colorLightBackgroundSecondary, const Color(0xFFECE3D7));
      expect(AqaratiTokens.colorLightSurfacePrimary, const Color(0xFFFBF7F1));
      expect(AqaratiTokens.colorLightSurfaceElevated, const Color(0xFFFBF7F1));
      expect(AqaratiTokens.colorLightSurfaceTonal, const Color(0xB8FBF7F1));
      expect(AqaratiTokens.colorLightSurfaceSelected, const Color(0xFFF6EADB));
      expect(AqaratiTokens.colorLightTextPrimary, const Color(0xFF2D2823));
      expect(AqaratiTokens.colorLightTextSecondary, const Color(0xFF655C52));
      expect(AqaratiTokens.colorLightTextTertiary, const Color(0xFF6A5F54));
      expect(AqaratiTokens.colorLightBorderDefault, const Color(0xFFC9BFB2));
      expect(AqaratiTokens.colorLightBorderSubtle, const Color(0x33655C52));
      expect(AqaratiTokens.colorLightBrandPrimary, const Color(0xFF825C3F));
      expect(AqaratiTokens.colorLightBrandAccent, const Color(0xFF674830));
      expect(AqaratiTokens.colorLightOnBrand, const Color(0xFFFFFFFF));
      expect(AqaratiTokens.colorLightSuccess, const Color(0xFF4C6B38));
      expect(AqaratiTokens.colorLightWarning, const Color(0xFF8A5A1F));
      expect(AqaratiTokens.colorLightError, const Color(0xFFA2402E));
      expect(AqaratiTokens.colorLightInfo, const Color(0xFF4C6479));
      expect(AqaratiTokens.colorLightDisabled, const Color(0xFFB09A86));
    });

    test('dark theme', () {
      expect(AqaratiTokens.colorDarkBackgroundPrimary, const Color(0xFF1A1613));
      expect(AqaratiTokens.colorDarkBackgroundSecondary, const Color(0xFF2B2622));
      expect(AqaratiTokens.colorDarkSurfacePrimary, const Color(0xFF2A231D));
      expect(AqaratiTokens.colorDarkSurfaceElevated, const Color(0xFF2A231D));
      expect(AqaratiTokens.colorDarkSurfaceTonal, const Color(0xB8272019));
      expect(AqaratiTokens.colorDarkSurfaceSelected, const Color(0xFF3A2E24));
      expect(AqaratiTokens.colorDarkTextPrimary, const Color(0xFFF1E8DB));
      expect(AqaratiTokens.colorDarkTextSecondary, const Color(0xFFC3B6A5));
      expect(AqaratiTokens.colorDarkTextTertiary, const Color(0xFF9A8E82));
      expect(AqaratiTokens.colorDarkBorderDefault, const Color(0xFF615548));
      expect(AqaratiTokens.colorDarkBorderSubtle, const Color(0x33F1E8DB));
      expect(AqaratiTokens.colorDarkBrandPrimary, const Color(0xFFB98A64));
      expect(AqaratiTokens.colorDarkBrandAccent, const Color(0xFFD1A47F));
      expect(AqaratiTokens.colorDarkOnBrand, const Color(0xFF1A1613));
      expect(AqaratiTokens.colorDarkSuccess, const Color(0xFF9DB98A));
      expect(AqaratiTokens.colorDarkWarning, const Color(0xFFD9A86A));
      expect(AqaratiTokens.colorDarkError, const Color(0xFFE08A78));
      expect(AqaratiTokens.colorDarkInfo, const Color(0xFFA4BDD1));
      expect(AqaratiTokens.colorDarkDisabled, const Color(0xFF6B5545));
    });

    test('the master logo keeps Mocha; dark brand primary is no longer an alias of it', () {
      expect(AqaratiTokens.colorBrandPrimary, const Color(0xFF825C3F));
      expect(AqaratiTokens.colorBrandAccent, const Color(0xFF674830));
      expect(_source('color.dark.brand.primary'), '#B98A64');
    });
  });

  group('mobile type scale (type-app, 15 roles)', () {
    // Role: (generated family, size, height, weight, tracking; then brand.md §2 values).
    final scale = {
      'DisplayLarge': (AqaratiTokens.typeAppDisplayLargeFamily, AqaratiTokens.typeAppDisplayLargeSize, AqaratiTokens.typeAppDisplayLargeHeight, AqaratiTokens.typeAppDisplayLargeWeight, AqaratiTokens.typeAppDisplayLargeTracking, 'Fraunces', 46.0, 1.04, 400, -1.1),
      'DisplayMedium': (AqaratiTokens.typeAppDisplayMediumFamily, AqaratiTokens.typeAppDisplayMediumSize, AqaratiTokens.typeAppDisplayMediumHeight, AqaratiTokens.typeAppDisplayMediumWeight, AqaratiTokens.typeAppDisplayMediumTracking, 'Fraunces', 38.0, 1.08, 400, -0.9),
      'DisplaySmall': (AqaratiTokens.typeAppDisplaySmallFamily, AqaratiTokens.typeAppDisplaySmallSize, AqaratiTokens.typeAppDisplaySmallHeight, AqaratiTokens.typeAppDisplaySmallWeight, AqaratiTokens.typeAppDisplaySmallTracking, 'Fraunces', 32.0, 1.12, 400, -0.6),
      'HeadlineLarge': (AqaratiTokens.typeAppHeadlineLargeFamily, AqaratiTokens.typeAppHeadlineLargeSize, AqaratiTokens.typeAppHeadlineLargeHeight, AqaratiTokens.typeAppHeadlineLargeWeight, AqaratiTokens.typeAppHeadlineLargeTracking, 'Fraunces', 28.0, 1.18, 500, -0.4),
      'HeadlineMedium': (AqaratiTokens.typeAppHeadlineMediumFamily, AqaratiTokens.typeAppHeadlineMediumSize, AqaratiTokens.typeAppHeadlineMediumHeight, AqaratiTokens.typeAppHeadlineMediumWeight, AqaratiTokens.typeAppHeadlineMediumTracking, 'Fraunces', 24.0, 1.24, 500, -0.3),
      'HeadlineSmall': (AqaratiTokens.typeAppHeadlineSmallFamily, AqaratiTokens.typeAppHeadlineSmallSize, AqaratiTokens.typeAppHeadlineSmallHeight, AqaratiTokens.typeAppHeadlineSmallWeight, AqaratiTokens.typeAppHeadlineSmallTracking, 'Fraunces', 20.0, 1.30, 500, -0.2),
      'TitleLarge': (AqaratiTokens.typeAppTitleLargeFamily, AqaratiTokens.typeAppTitleLargeSize, AqaratiTokens.typeAppTitleLargeHeight, AqaratiTokens.typeAppTitleLargeWeight, AqaratiTokens.typeAppTitleLargeTracking, 'Plus Jakarta Sans', 18.0, 1.35, 600, -0.1),
      'TitleMedium': (AqaratiTokens.typeAppTitleMediumFamily, AqaratiTokens.typeAppTitleMediumSize, AqaratiTokens.typeAppTitleMediumHeight, AqaratiTokens.typeAppTitleMediumWeight, AqaratiTokens.typeAppTitleMediumTracking, 'Plus Jakarta Sans', 16.0, 1.40, 600, 0.0),
      'TitleSmall': (AqaratiTokens.typeAppTitleSmallFamily, AqaratiTokens.typeAppTitleSmallSize, AqaratiTokens.typeAppTitleSmallHeight, AqaratiTokens.typeAppTitleSmallWeight, AqaratiTokens.typeAppTitleSmallTracking, 'Plus Jakarta Sans', 14.0, 1.40, 600, 0.0),
      'BodyLarge': (AqaratiTokens.typeAppBodyLargeFamily, AqaratiTokens.typeAppBodyLargeSize, AqaratiTokens.typeAppBodyLargeHeight, AqaratiTokens.typeAppBodyLargeWeight, AqaratiTokens.typeAppBodyLargeTracking, 'Plus Jakarta Sans', 17.0, 1.50, 400, 0.0),
      'BodyMedium': (AqaratiTokens.typeAppBodyMediumFamily, AqaratiTokens.typeAppBodyMediumSize, AqaratiTokens.typeAppBodyMediumHeight, AqaratiTokens.typeAppBodyMediumWeight, AqaratiTokens.typeAppBodyMediumTracking, 'Plus Jakarta Sans', 15.0, 1.50, 400, 0.0),
      'BodySmall': (AqaratiTokens.typeAppBodySmallFamily, AqaratiTokens.typeAppBodySmallSize, AqaratiTokens.typeAppBodySmallHeight, AqaratiTokens.typeAppBodySmallWeight, AqaratiTokens.typeAppBodySmallTracking, 'Plus Jakarta Sans', 13.0, 1.45, 400, 0.05),
      'LabelLarge': (AqaratiTokens.typeAppLabelLargeFamily, AqaratiTokens.typeAppLabelLargeSize, AqaratiTokens.typeAppLabelLargeHeight, AqaratiTokens.typeAppLabelLargeWeight, AqaratiTokens.typeAppLabelLargeTracking, 'Plus Jakarta Sans', 16.0, 1.20, 600, 0.1),
      'LabelMedium': (AqaratiTokens.typeAppLabelMediumFamily, AqaratiTokens.typeAppLabelMediumSize, AqaratiTokens.typeAppLabelMediumHeight, AqaratiTokens.typeAppLabelMediumWeight, AqaratiTokens.typeAppLabelMediumTracking, 'Plus Jakarta Sans', 13.0, 1.20, 600, 0.2),
      'LabelSmall': (AqaratiTokens.typeAppLabelSmallFamily, AqaratiTokens.typeAppLabelSmallSize, AqaratiTokens.typeAppLabelSmallHeight, AqaratiTokens.typeAppLabelSmallWeight, AqaratiTokens.typeAppLabelSmallTracking, 'Plus Jakarta Sans', 11.0, 1.20, 600, 1.4),
    };
    for (final MapEntry(key: role, value: v) in scale.entries) {
      test(role, () {
        expect(v.$1, v.$6, reason: 'family');
        expect(v.$2, v.$7, reason: 'size');
        expect(v.$3, v.$8, reason: 'height (multiplier)');
        expect(v.$4, v.$9, reason: 'weight');
        expect(v.$5, closeTo(v.$10, 1e-9), reason: 'tracking');
      });
    }

    test('displaySmall is 32 / 1.12', () {
      expect(AqaratiTokens.typeAppDisplaySmallSize, 32);
      expect(AqaratiTokens.typeAppDisplaySmallHeight, 1.12);
    });

    test('the web type scale is unchanged: h1 is Fraunces 40/48 SemiBold', () {
      expect(AqaratiTokens.typeH1Family, 'Fraunces');
      expect(AqaratiTokens.typeH1Size, 40);
      expect(AqaratiTokens.typeH1LineHeight, 48);
      expect(AqaratiTokens.typeH1Weight, 600);
    });
  });

  test('spacing scale space1 to space11', () {
    expect(
      [
        AqaratiTokens.space1,
        AqaratiTokens.space2,
        AqaratiTokens.space3,
        AqaratiTokens.space4,
        AqaratiTokens.space5,
        AqaratiTokens.space6,
        AqaratiTokens.space7,
        AqaratiTokens.space8,
        AqaratiTokens.space9,
        AqaratiTokens.space10,
        AqaratiTokens.space11,
      ],
      [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80],
    );
  });

  test('deprecated spacing aliases keep their values', () {
    expect(AqaratiTokens.spaceXs, AqaratiTokens.space1);
    expect(AqaratiTokens.spaceSm, AqaratiTokens.space2);
    expect(AqaratiTokens.spaceMd, AqaratiTokens.space3);
    expect(AqaratiTokens.spaceLg, AqaratiTokens.space4);
    expect(AqaratiTokens.spaceXl, AqaratiTokens.space6);
    expect(AqaratiTokens.space2xl, AqaratiTokens.space7);
    expect(AqaratiTokens.space3xl, AqaratiTokens.space9);
  });

  test('layout: 24 px gutter, content at most 520 px', () {
    expect(AqaratiTokens.layoutGutter, 24);
    expect(AqaratiTokens.layoutMaxContent, 520);
  });

  test('radius scale, with xl, xxl and hero as deprecated aliases', () {
    expect(AqaratiTokens.radiusNone, 0);
    expect(AqaratiTokens.radiusSm, 10);
    expect(AqaratiTokens.radiusMd, 18);
    expect(AqaratiTokens.radiusLg, 28);
    expect(AqaratiTokens.radiusPill, 999);
    expect(AqaratiTokens.radiusXl, 18);
    expect(AqaratiTokens.radiusXl, AqaratiTokens.radiusMd);
    expect(AqaratiTokens.radiusXxl, AqaratiTokens.radiusLg);
    expect(AqaratiTokens.radiusHero, AqaratiTokens.radiusLg);
  });

  group('elevation', () {
    void expectShadow(List<BoxShadow> shadows, double y, double blur, Color color) {
      expect(shadows, hasLength(1));
      expect(shadows.single.offset, Offset(0, y));
      expect(shadows.single.blurRadius, blur);
      expect(shadows.single.spreadRadius, 0);
      expect(shadows.single.color, color);
    }

    test('none', () => expect(AqaratiTokens.elevation0, isEmpty));

    test('light', () {
      expectShadow(AqaratiTokens.elevationLight1, 1, 6, const Color.fromRGBO(45, 40, 35, 0.06));
      expectShadow(AqaratiTokens.elevationLight2, 6, 16, const Color.fromRGBO(45, 40, 35, 0.10));
      expectShadow(AqaratiTokens.elevationLight3, 10, 28, const Color.fromRGBO(45, 40, 35, 0.15));
    });

    test('dark (unchanged)', () {
      expectShadow(AqaratiTokens.elevationDark1, 2, 8, const Color.fromRGBO(0, 0, 0, 0.24));
      expectShadow(AqaratiTokens.elevationDark2, 6, 20, const Color.fromRGBO(0, 0, 0, 0.30));
      expectShadow(AqaratiTokens.elevationDark3, 12, 32, const Color.fromRGBO(0, 0, 0, 0.36));
    });
  });

  test('controls: 48 tap target, 56 button (50 compact), 56 field', () {
    expect(AqaratiTokens.controlTap, 48);
    expect(AqaratiTokens.controlButton, 56);
    expect(AqaratiTokens.controlButtonCompact, 50);
    expect(AqaratiTokens.controlField, 56);
  });

  test('icon sizes 18, 22, 26, 28', () {
    expect(
      [AqaratiTokens.iconSmall, AqaratiTokens.iconMedium, AqaratiTokens.iconLarge, AqaratiTokens.iconRole],
      [18, 22, 26, 28],
    );
  });

  test('motion durations, with emphasis as a deprecated alias of slow', () {
    expect(AqaratiTokens.motionDurationMicro, const Duration(milliseconds: 110));
    expect(AqaratiTokens.motionDurationFast, const Duration(milliseconds: 180));
    expect(AqaratiTokens.motionDurationStandard, const Duration(milliseconds: 260));
    expect(AqaratiTokens.motionDurationSlow, const Duration(milliseconds: 380));
    expect(AqaratiTokens.motionDurationPage, const Duration(milliseconds: 340));
    expect(AqaratiTokens.motionDurationReveal, const Duration(milliseconds: 640));
    expect(AqaratiTokens.motionDurationHero, const Duration(milliseconds: 700));
    expect(AqaratiTokens.motionDurationEmphasis, AqaratiTokens.motionDurationSlow);
  });

  test('motion easings, with emphasis as a deprecated alias of emphasized', () {
    expect(AqaratiTokens.motionEasingStandard, const Cubic(0.33, 1, 0.68, 1));
    expect(AqaratiTokens.motionEasingEmphasized, const Cubic(0.2, 0, 0, 1));
    expect(AqaratiTokens.motionEasingSpring, const Cubic(0.22, 1, 0.36, 1));
    expect(AqaratiTokens.motionEasingEnter, const Cubic(0, 0, 0.58, 1));
    expect(AqaratiTokens.motionEasingExit, const Cubic(0.42, 0, 1, 1));
    expect(AqaratiTokens.motionEasingEmphasis, AqaratiTokens.motionEasingEmphasized);
  });

  test('press scales', () {
    expect(AqaratiTokens.pressButton, 0.985);
    expect(AqaratiTokens.pressText, 0.97);
    expect(AqaratiTokens.pressIcon, 0.92);
  });

  test('glass specs; the edge is the theme border/subtle', () {
    expect(
      AqaratiTokens.glassLight,
      const GlassSpec(
        tint: Color.fromRGBO(247, 239, 228, 1),
        tintAlpha: 0.70,
        edge: Color.fromRGBO(101, 92, 82, 1),
        edgeAlpha: 0.20,
        blur: 18,
        saturation: 1.0,
      ),
    );
    expect(
      AqaratiTokens.glassDark,
      const GlassSpec(
        tint: Color.fromRGBO(42, 35, 29, 1),
        tintAlpha: 0.67,
        edge: Color.fromRGBO(241, 232, 219, 1),
        edgeAlpha: 0.20,
        blur: 18,
        saturation: 1.0,
      ),
    );
    for (final (spec, border) in [
      (AqaratiTokens.glassLight, AqaratiTokens.colorLightBorderSubtle),
      (AqaratiTokens.glassDark, AqaratiTokens.colorDarkBorderSubtle),
    ]) {
      expect(spec.edge.withValues(alpha: 1), border.withValues(alpha: 1));
      expect(spec.edgeAlpha, closeTo(border.a, 0.005));
    }
  });

  test('generated Dart matches tokens.json, one value per group', () {
    expect(AqaratiTokens.colorLightSurfaceTonal, _hex(_source('color.light.surface.tonal')! as String));
    expect(AqaratiTokens.colorDarkBrandPrimary, _hex(_source('color.dark.brand.primary')! as String));
    expect(AqaratiTokens.fontArabic, _source('font.arabic'));
    expect(AqaratiTokens.typeBodySize, _px(_source('type.body.size')));
    expect(AqaratiTokens.typeAppBodyMediumHeight, _source('type-app.body-medium.height'));
    expect(AqaratiTokens.space7, _px(_source('space.7')));
    expect(AqaratiTokens.layoutMaxContent, _px(_source('layout.max-content')));
    expect(AqaratiTokens.radiusLg, _px(_source('radius.lg')));
    expect(AqaratiTokens.controlButtonCompact, _px(_source('control.button-compact')));
    expect(AqaratiTokens.iconRole, _px(_source('icon.role')));
    expect(AqaratiTokens.elevationLight2.single.blurRadius, 16);
    expect(_source('elevation.light.2'), '0 6px 16px 0 rgb(45 40 35 / 0.10)');
    expect(
      AqaratiTokens.motionDurationReveal.inMilliseconds,
      int.parse((_source('motion.duration.reveal')! as String).replaceAll('ms', '')),
    );
    final spring = (_source('motion.easing.spring')! as List).cast<num>();
    final generated = AqaratiTokens.motionEasingSpring;
    expect([generated.a, generated.b, generated.c, generated.d], spring);
    expect(AqaratiTokens.pressIcon, _source('press.icon'));
    expect(AqaratiTokens.glassDark.tintAlpha, (_source('glass.dark')! as Map)['alpha']);
  });

  test('generated files end with a newline', () {
    for (final path in ['lib/tokens.g.dart', 'css/tokens.css']) {
      expect(File(path).readAsStringSync().endsWith('\n'), isTrue, reason: path);
    }
  });

  test('pubspec.yaml has no google_fonts', () {
    expect(File('pubspec.yaml').readAsStringSync(), isNot(contains('google_fonts')));
  });
}

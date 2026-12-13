import 'dart:io';

import 'package:aqarati_design_tokens/aq_icons.dart';
import 'package:aqarati_design_tokens/tokens.g.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _host(Widget child, {TextDirection direction = TextDirection.ltr, Brightness brightness = Brightness.light}) =>
    MaterialApp(
      theme: ThemeData(brightness: brightness),
      home: Directionality(textDirection: direction, child: Center(child: child)),
    );

/// Whether [icon] is drawn mirrored (a horizontal flip around its centre).
bool _flipped(WidgetTester tester) {
  final transforms = tester.widgetList<Transform>(
    find.descendant(of: find.byType(AqIcon), matching: find.byType(Transform)),
  );
  return transforms.any((t) => t.transform.storage[0] == -1);
}

void main() {
  group('AqIcons', () {
    test('every constant resolves to an asset file, and every file has a constant', () {
      final files = Directory('assets/icons/aq')
          .listSync()
          .whereType<File>()
          .map((f) => f.uri.pathSegments.last)
          .where((name) => name.endsWith('.svg'))
          .map((name) => name.substring(0, name.length - 4))
          .toSet();
      expect(files, isNotEmpty);
      for (final name in AqIcons.all) {
        expect(File('assets/icons/aq/$name.svg').existsSync(), isTrue, reason: name);
      }
      expect(AqIcons.all.toSet(), files);
      expect(AqIcons.all.toSet(), hasLength(AqIcons.all.length), reason: 'no duplicates');
    });

    test('Dart names are the camelCase file names', () {
      expect(AqIcons.chevronRight, 'chevron-right');
      expect(AqIcons.chevronLeft, 'chevron-left');
      expect(AqIcons.chevronDown, 'chevron-down');
      expect(AqIcons.eyeOff, 'eye-off');
      expect(AqIcons.starFill, 'star-fill');
      expect(AqIcons.calendarCheck, 'calendar-check');
      expect(AqIcons.calendarX, 'calendar-x');
      expect(AqIcons.home, 'home');
      // T98: the home header bell and the maintenance and loan-calculator module tiles.
      expect(AqIcons.bell, 'bell');
      expect(AqIcons.wrench, 'wrench');
      expect(AqIcons.calculator, 'calculator');
      for (final name in AqIcons.all) {
        expect(name, matches(RegExp(r'^[a-z]+(-[a-z]+)*$')), reason: name);
      }
    });
  });

  group('AqIcon', () {
    test('allows only the icon sizes 18, 22, 26 and 28', () {
      for (final size in [18.0, 22.0, 26.0, 28.0]) {
        expect(() => AqIcon(AqIcons.home, size: size), returnsNormally);
      }
      expect(() => AqIcon(AqIcons.home, size: 24), throwsAssertionError);
      expect(() => AqIcon(AqIcons.home, size: 32), throwsAssertionError);
    });

    testWidgets('draws the SVG from the package at the size, medium by default', (tester) async {
      await tester.pumpWidget(_host(const AqIcon(AqIcons.verified)));
      final svg = tester.widget<SvgPicture>(find.byType(SvgPicture));
      final loader = svg.bytesLoader as SvgAssetLoader;
      expect(loader.assetName, 'packages/aqarati_design_tokens/assets/icons/aq/verified.svg');
      expect(svg.width, AqaratiTokens.iconMedium);
      expect(svg.height, AqaratiTokens.iconMedium);

      await tester.pumpWidget(_host(const AqIcon(AqIcons.verified, size: AqaratiTokens.iconRole)));
      expect(tester.widget<SvgPicture>(find.byType(SvgPicture)).width, 28);
    });

    for (final (brightness, ink) in [
      (Brightness.light, AqaratiTokens.colorLightTextPrimary),
      (Brightness.dark, AqaratiTokens.colorDarkTextPrimary),
    ]) {
      testWidgets('is tinted with the ${brightness.name} text/primary unless a colour is given', (tester) async {
        await tester.pumpWidget(_host(const AqIcon(AqIcons.home), brightness: brightness));
        expect(
          tester.widget<SvgPicture>(find.byType(SvgPicture)).colorFilter,
          ColorFilter.mode(ink, BlendMode.srcIn),
        );

        await tester.pumpWidget(_host(const AqIcon(AqIcons.home, color: AqaratiTokens.colorLightError), brightness: brightness));
        expect(
          tester.widget<SvgPicture>(find.byType(SvgPicture)).colorFilter,
          const ColorFilter.mode(AqaratiTokens.colorLightError, BlendMode.srcIn),
        );
      });
    }

    testWidgets('a directional icon is flipped in right-to-left layouts only', (tester) async {
      await tester.pumpWidget(_host(
        const AqIcon(AqIcons.chevronRight, directional: true),
        direction: TextDirection.rtl,
      ));
      expect(_flipped(tester), isTrue);

      await tester.pumpWidget(_host(const AqIcon(AqIcons.chevronRight, directional: true)));
      expect(_flipped(tester), isFalse);

      await tester.pumpWidget(_host(const AqIcon(AqIcons.chevronRight), direction: TextDirection.rtl));
      expect(_flipped(tester), isFalse);
    });

    testWidgets('is hidden from screen readers', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(_host(const AqIcon(AqIcons.search)));
      expect(find.descendant(of: find.byType(AqIcon), matching: find.byType(ExcludeSemantics)), findsOneWidget);
      semantics.dispose();
    });
  });
}

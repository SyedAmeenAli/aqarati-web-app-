import 'package:aqarati_design_tokens/glass_surface.dart';
import 'package:aqarati_design_tokens/motion.dart';
import 'package:aqarati_design_tokens/tokens.g.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _host(Widget child, {MediaQueryData data = const MediaQueryData()}) => MediaQuery(
      data: data,
      child: Directionality(textDirection: TextDirection.ltr, child: child),
    );

void main() {
  group('AqGlassSurface', () {
    const child = SizedBox(width: 10, height: 10);

    Color tintOf(WidgetTester tester) {
      final box = tester.widget<DecoratedBox>(
        find.descendant(of: find.byType(AqGlassSurface), matching: find.byType(DecoratedBox)).last,
      );
      return (box.decoration as BoxDecoration).color!;
    }

    testWidgets('blurs behind a translucent tint', (tester) async {
      await tester.pumpWidget(_host(const AqGlassSurface(spec: AqaratiTokens.glassLight, child: child)));
      expect(find.byType(BackdropFilter), findsOneWidget);
      expect(tintOf(tester).a, closeTo(0.70, 0.001));
    });

    testWidgets('falls back to a solid tint in high contrast', (tester) async {
      await tester.pumpWidget(_host(
        const AqGlassSurface(spec: AqaratiTokens.glassLight, child: child),
        data: const MediaQueryData(highContrast: true),
      ));
      expect(find.byType(BackdropFilter), findsNothing);
      expect(tintOf(tester).a, 1);
    });

    testWidgets('falls back to a solid tint when transparency is reduced', (tester) async {
      await tester.pumpWidget(_host(
        const AqGlassSurface(spec: AqaratiTokens.glassDark, reduceTransparency: true, child: child),
      ));
      expect(find.byType(BackdropFilter), findsNothing);
      expect(tintOf(tester).a, 1);
    });
  });

  group('AqMotion', () {
    Future<Duration> resolve(WidgetTester tester, {required bool disableAnimations}) async {
      late Duration result;
      await tester.pumpWidget(_host(
        Builder(builder: (context) {
          result = AqMotion.duration(context, AqaratiTokens.motionDurationStandard);
          return const SizedBox();
        }),
        data: MediaQueryData(disableAnimations: disableAnimations),
      ));
      return result;
    }

    testWidgets('returns the token duration', (tester) async {
      expect(await resolve(tester, disableAnimations: false), const Duration(milliseconds: 260));
    });

    testWidgets('returns zero when animations are disabled', (tester) async {
      expect(await resolve(tester, disableAnimations: true), Duration.zero);
    });

    test('resolves without a BuildContext for theme builders', () {
      expect(AqMotion.resolve(AqaratiTokens.motionDurationFast, disableAnimations: false), AqaratiTokens.motionDurationFast);
      expect(AqMotion.resolve(AqaratiTokens.motionDurationFast, disableAnimations: true), Duration.zero);
    });
  });
}

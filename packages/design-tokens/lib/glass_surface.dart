import 'dart:ui';

import 'package:flutter/widgets.dart';

import 'glass_spec.dart';
import 'tokens.g.dart';

/// Glass material for navigation surfaces only: blurred, saturated backdrop under a translucent
/// tint with a 1 px edge and elevation 2. Falls back to a solid tint in high contrast or when
/// [reduceTransparency] is set.
class AqGlassSurface extends StatelessWidget {
  const AqGlassSurface({
    super.key,
    required this.spec,
    required this.child,
    this.borderRadius = BorderRadius.zero,
    this.reduceTransparency = false,
  });

  /// `AqaratiTokens.glassLight` or `AqaratiTokens.glassDark`.
  final GlassSpec spec;
  final Widget child;
  final BorderRadius borderRadius;
  final bool reduceTransparency;

  @override
  Widget build(BuildContext context) {
    final solid = reduceTransparency || MediaQuery.highContrastOf(context);
    final dark = spec == AqaratiTokens.glassDark;
    final surface = DecoratedBox(
      decoration: BoxDecoration(
        color: spec.tint.withValues(alpha: solid ? 1 : spec.tintAlpha),
        borderRadius: borderRadius,
        border: Border.all(color: spec.edge.withValues(alpha: spec.edgeAlpha)),
      ),
      child: child,
    );
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: borderRadius,
        boxShadow: dark ? AqaratiTokens.elevationDark2 : AqaratiTokens.elevationLight2,
      ),
      child: solid
          ? surface
          : ClipRRect(
              borderRadius: borderRadius,
              child: BackdropFilter(
                filter: ImageFilter.compose(
                  outer: ColorFilter.matrix(_saturate(spec.saturation)),
                  inner: ImageFilter.blur(sigmaX: spec.blur, sigmaY: spec.blur),
                ),
                child: surface,
              ),
            ),
    );
  }
}

/// CSS `saturate()` colour matrix (Filter Effects Level 1).
List<double> _saturate(double s) => [
      0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0, //
      0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0, //
      0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0, 0, //
      0, 0, 0, 1, 0,
    ];

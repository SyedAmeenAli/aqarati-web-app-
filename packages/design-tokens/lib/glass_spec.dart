import 'dart:ui';

/// Glass material (navigation only), generated per theme as `AqaratiTokens.glassLight` / `glassDark`.
class GlassSpec {
  const GlassSpec({
    required this.tint,
    required this.tintAlpha,
    required this.edge,
    required this.edgeAlpha,
    required this.blur,
    required this.saturation,
  });

  /// Surface tint, drawn at [tintAlpha].
  final Color tint;
  final double tintAlpha;

  /// 1 px edge colour, drawn at [edgeAlpha].
  final Color edge;
  final double edgeAlpha;

  /// Backdrop blur in logical pixels (CSS `blur()` radius, used as the Flutter sigma).
  final double blur;

  /// Backdrop saturation multiplier (1 = unchanged).
  final double saturation;

  @override
  bool operator ==(Object other) =>
      other is GlassSpec &&
      other.tint == tint &&
      other.tintAlpha == tintAlpha &&
      other.edge == edge &&
      other.edgeAlpha == edgeAlpha &&
      other.blur == blur &&
      other.saturation == saturation;

  @override
  int get hashCode => Object.hash(tint, tintAlpha, edge, edgeAlpha, blur, saturation);
}

import 'package:flutter/widgets.dart';

/// Motion tokens resolved against the platform's reduce-motion setting.
abstract final class AqMotion {
  /// [token] (an `AqaratiTokens.motionDuration*` value), or [Duration.zero] when the platform asks
  /// for animations to be disabled.
  static Duration duration(BuildContext context, Duration token) =>
      resolve(token, disableAnimations: MediaQuery.maybeDisableAnimationsOf(context) ?? false);

  /// The same rule without a [BuildContext], for theme builders.
  static Duration resolve(Duration token, {required bool disableAnimations}) =>
      disableAnimations ? Duration.zero : token;
}

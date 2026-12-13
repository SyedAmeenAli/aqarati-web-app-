import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'tokens.g.dart';

/// The brand icon set (`assets/icons/aq/`, one SVG family: 24 grid, 1.6 stroke, round caps). Each
/// name is the file name without `.svg`.
abstract final class AqIcons {
  static const account = 'account';
  static const activity = 'activity';
  static const agent = 'agent';
  static const alert = 'alert';
  static const architecture = 'architecture';
  static const area = 'area';
  static const bed = 'bed';
  static const bell = 'bell';
  static const bookmark = 'bookmark';
  static const calculator = 'calculator';
  static const calendar = 'calendar';
  static const calendarCheck = 'calendar-check';
  static const calendarX = 'calendar-x';
  static const chart = 'chart';
  static const chat = 'chat';
  static const check = 'check';
  static const chevronDown = 'chevron-down';
  static const chevronLeft = 'chevron-left';
  static const chevronRight = 'chevron-right';
  static const clock = 'clock';
  static const close = 'close';
  static const construction = 'construction';
  static const development = 'development';
  static const edit = 'edit';
  static const explore = 'explore';
  static const eye = 'eye';
  static const eyeOff = 'eye-off';
  static const flag = 'flag';
  static const globe = 'globe';
  static const grid = 'grid';
  static const home = 'home';
  static const info = 'info';
  static const interior = 'interior';
  static const key = 'key';
  static const listings = 'listings';
  static const lock = 'lock';
  static const megaphone = 'megaphone';
  static const menu = 'menu';
  static const moon = 'moon';
  static const more = 'more';
  static const phone = 'phone';
  static const pin = 'pin';
  static const plus = 'plus';
  static const refresh = 'refresh';
  static const search = 'search';
  static const send = 'send';
  static const shield = 'shield';
  static const sliders = 'sliders';
  static const star = 'star';
  static const starFill = 'star-fill';
  static const sun = 'sun';
  static const sunrise = 'sunrise';
  static const user = 'user';
  static const verified = 'verified';
  static const wrench = 'wrench';

  /// Every icon in the set.
  static const all = [
    account,
    activity,
    agent,
    alert,
    architecture,
    area,
    bed,
    bell,
    bookmark,
    calculator,
    calendar,
    calendarCheck,
    calendarX,
    chart,
    chat,
    check,
    chevronDown,
    chevronLeft,
    chevronRight,
    clock,
    close,
    construction,
    development,
    edit,
    explore,
    eye,
    eyeOff,
    flag,
    globe,
    grid,
    home,
    info,
    interior,
    key,
    listings,
    lock,
    megaphone,
    menu,
    moon,
    more,
    phone,
    pin,
    plus,
    refresh,
    search,
    send,
    shield,
    sliders,
    star,
    starFill,
    sun,
    sunrise,
    user,
    verified,
    wrench,
  ];
}

/// An [AqIcons] icon at one of the icon sizes (`AqaratiTokens.iconSmall`, `iconMedium`, `iconLarge`,
/// `iconRole`: 18, 22, 26, 28), tinted [color] or the theme's text/primary. A [directional] icon
/// (chevrons, arrows) is mirrored in right-to-left layouts. Decorative: hidden from screen readers,
/// so the control around it carries the label.
class AqIcon extends StatelessWidget {
  const AqIcon(this.name, {super.key, this.size = AqaratiTokens.iconMedium, this.color, this.directional = false})
      : assert(
          size == AqaratiTokens.iconSmall ||
              size == AqaratiTokens.iconMedium ||
              size == AqaratiTokens.iconLarge ||
              size == AqaratiTokens.iconRole,
          'AqIcon size must be 18, 22, 26 or 28',
        );

  /// An [AqIcons] name.
  final String name;
  final double size;
  final Color? color;
  final bool directional;

  @override
  Widget build(BuildContext context) {
    final ink = color ??
        (Theme.of(context).brightness == Brightness.dark
            ? AqaratiTokens.colorDarkTextPrimary
            : AqaratiTokens.colorLightTextPrimary);
    final icon = SvgPicture.asset(
      'packages/aqarati_design_tokens/assets/icons/aq/$name.svg',
      width: size,
      height: size,
      colorFilter: ColorFilter.mode(ink, BlendMode.srcIn),
      // A name without a matching asset (or one that fails to parse) shows a neutral ring, never a gap.
      errorBuilder: (context, error, stackTrace) =>
          Icon(Icons.circle_outlined, key: const ValueKey('aq-icon-fallback'), size: size, color: ink),
    );
    final rtl = Directionality.of(context) == TextDirection.rtl;
    return ExcludeSemantics(child: directional && rtl ? Transform.flip(flipX: true, child: icon) : icon);
  }
}

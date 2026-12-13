/// The 10,000 most common passwords, refused at signup on the device.
///
/// The password being checked is never logged or stored.
library;

import 'dart:convert';

import 'package:flutter/services.dart';

class PasswordBlocklist {
  PasswordBlocklist._(this._entries);

  /// Builds a list from raw lines: each is trimmed and lower-cased, and empty
  /// lines are skipped. For tests and non-Flutter callers.
  factory PasswordBlocklist.fromLines(Iterable<String> lines) => PasswordBlocklist._({
        for (final line in lines)
          if (line.trim().isNotEmpty) line.trim().toLowerCase(),
      });

  static const String _assetKey = 'packages/aqarati_password_blocklist/assets/common-passwords.txt';

  final Set<String> _entries;

  /// Reads the bundled list through [rootBundle]. Load once and keep the instance.
  static Future<PasswordBlocklist> load() async {
    final text = await rootBundle.loadString(_assetKey, cache: false);
    return PasswordBlocklist.fromLines(const LineSplitter().convert(text));
  }

  /// Whether [password], trimmed and lower-cased, is one of the common passwords.
  bool isBlocked(String password) => _entries.contains(password.trim().toLowerCase());
}

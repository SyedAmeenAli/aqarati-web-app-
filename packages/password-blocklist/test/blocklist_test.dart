import 'dart:convert';
import 'dart:io';

import 'package:aqarati_password_blocklist/aqarati_password_blocklist.dart';
import 'package:crypto/crypto.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import '../scripts/build_list.dart';

const _assetPath = 'assets/common-passwords.txt';
const _assetKey = 'packages/aqarati_password_blocklist/assets/common-passwords.txt';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final bytes = File(_assetPath).readAsBytesSync();
  final content = utf8.decode(bytes);
  final lines = content.isEmpty ? <String>[] : content.substring(0, content.length - 1).split('\n');

  group('common-passwords.txt', () {
    test('uses \\n line endings and ends with exactly one newline', () {
      expect(content.contains('\r'), isFalse);
      expect(content.endsWith('\n'), isTrue);
      expect(content.endsWith('\n\n'), isFalse);
    });

    test('has exactly 10,000 lines', () {
      expect(lines, hasLength(10000));
    });

    test('every entry is non-empty, trimmed and lower-case', () {
      final invalid = lines.where((line) => line.isEmpty || line != line.trim().toLowerCase());
      expect(invalid, isEmpty);
    });

    test('has no duplicates', () {
      expect(lines.toSet(), hasLength(lines.length));
    });
  });

  group('build rule', () {
    test('trims, skips empty lines and lower-cases', () {
      expect(buildEntries(['  Alpha ', '', '   ', 'BETA', '\tgamma\r'], limit: 3), ['alpha', 'beta', 'gamma']);
    });

    test('keeps the first occurrence in rank order across sources', () {
      const firstSource = ['delta', 'Alpha'];
      const secondSource = ['ALPHA', 'beta', 'delta', 'gamma'];
      expect(buildEntries([...firstSource, ...secondSource], limit: 4), ['delta', 'alpha', 'beta', 'gamma']);
    });

    test('stops at the limit', () {
      Iterable<String> ranked() sync* {
        yield 'a';
        yield 'b';
        throw StateError('read past the limit');
      }

      expect(buildEntries(ranked(), limit: 2), ['a', 'b']);
    });

    test('defaults to 10,000 entries', () {
      expect(buildEntries([for (var i = 0; i < 10001; i++) 'p$i']), hasLength(10000));
    });

    test('fails when the sources hold fewer unique entries than the limit', () {
      expect(() => buildEntries(['a', 'A', ' a '], limit: 2), throwsStateError);
    });

    test('writes one entry per line ending in a single newline', () {
      expect(toFileContent(['a', 'b']), 'a\nb\n');
    });

    test('the committed list is already in built form', () {
      expect(toFileContent(buildEntries(lines)), content);
    });
  });

  group('PasswordBlocklist', () {
    final blocklist = PasswordBlocklist.fromLines(lines);

    test('the list contains password1', () {
      expect(lines, contains('password1'));
    });

    test('Password1 is blocked (case-insensitive)', () {
      expect(blocklist.isBlocked('Password1'), isTrue);
    });

    test('surrounding spaces are trimmed', () {
      expect(blocklist.isBlocked('  password1  '), isTrue);
    });

    test('Xq7!rTz9 is not blocked', () {
      expect(blocklist.isBlocked('Xq7!rTz9'), isFalse);
    });

    test('the empty string is not blocked', () {
      expect(blocklist.isBlocked(''), isFalse);
    });

    test('blank source lines never block the empty string', () {
      expect(PasswordBlocklist.fromLines(['', '   ', 'abc']).isBlocked(''), isFalse);
      expect(PasswordBlocklist.fromLines(['', '   ', 'abc']).isBlocked('   '), isFalse);
    });

    test('fromLines trims and lower-cases its entries', () {
      expect(PasswordBlocklist.fromLines([' Secret1\r']).isBlocked('secret1'), isTrue);
    });

    test('load() reads the bundled asset through rootBundle by its package path', () async {
      final requestedKeys = <String>[];
      final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      messenger.setMockMessageHandler('flutter/assets', (message) async {
        final key = utf8.decode(message!.buffer.asUint8List(message.offsetInBytes, message.lengthInBytes));
        requestedKeys.add(key);
        return key == _assetKey ? ByteData.sublistView(bytes) : null;
      });
      addTearDown(() => messenger.setMockMessageHandler('flutter/assets', null));

      final loaded = await PasswordBlocklist.load();

      expect(requestedKeys, [_assetKey]);
      expect(loaded.isBlocked('Password1'), isTrue);
      expect(loaded.isBlocked('Xq7!rTz9'), isFalse);
      expect(loaded.isBlocked(''), isFalse);
    });
  });

  group('SOURCE.md', () {
    final source = File('SOURCE.md').readAsStringSync();

    test('records the SHA-256 of common-passwords.txt', () {
      final recorded = RegExp(r'SHA-256: `([0-9a-f]{64})`').firstMatch(source)?.group(1);
      expect(recorded, sha256.convert(bytes).toString());
    });

    test('names the MIT licence and both sources pinned to a commit', () {
      expect(source, contains('MIT'));
      expect(sourceUrls, hasLength(2));
      for (final url in sourceUrls) {
        expect(url, matches(RegExp(r'/SecLists/[0-9a-f]{40}/Passwords/Common-Credentials/')));
        expect(source, contains(url));
      }
    });
  });
}

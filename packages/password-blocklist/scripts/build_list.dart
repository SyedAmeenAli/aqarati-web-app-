// Rebuilds assets/common-passwords.txt from the pinned SecLists sources (MIT).
//
// Run in packages/password-blocklist: dart run scripts/build_list.dart
// Then update SOURCE.md with the printed SHA-256.
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';

/// SecLists commit the sources are read from. The 100k list was removed from
/// SecLists after this commit, so the URLs must stay pinned to it.
const String seclistsCommit = '2d5dc7504a40962c53f932a6d9d5ece4b213dfc6';

/// Sources, read in this order, each in rank order.
const List<String> sourceUrls = [
  'https://raw.githubusercontent.com/danielmiessler/SecLists/$seclistsCommit/Passwords/Common-Credentials/10k-most-common.txt',
  'https://raw.githubusercontent.com/danielmiessler/SecLists/$seclistsCommit/Passwords/Common-Credentials/10-million-password-list-top-100000.txt',
];

const int listSize = 10000;
const String outputPath = 'assets/common-passwords.txt';

/// Trims and lower-cases each line, skips empty lines and keeps the first
/// occurrence of each entry, stopping at [limit] unique entries.
///
/// Throws a [StateError] when [rankedLines] hold fewer than [limit] entries.
List<String> buildEntries(Iterable<String> rankedLines, {int limit = listSize}) {
  final seen = <String>{};
  final entries = <String>[];
  for (final line in rankedLines) {
    final entry = line.trim().toLowerCase();
    if (entry.isEmpty || !seen.add(entry)) continue;
    entries.add(entry);
    if (entries.length == limit) return entries;
  }
  throw StateError('Only ${entries.length} unique entries; $limit required.');
}

/// One entry per line, `\n` line endings, no trailing blank line.
String toFileContent(List<String> entries) => '${entries.join('\n')}\n';

Future<void> main() async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 30);
  try {
    final lines = <String>[];
    for (final url in sourceUrls) {
      lines.addAll(await _download(client, Uri.parse(url)));
    }
    final content = toFileContent(buildEntries(lines));
    File(outputPath).writeAsStringSync(content);
    stdout
      ..writeln('Wrote $listSize entries to $outputPath')
      ..writeln('SHA-256: ${sha256.convert(utf8.encode(content))}');
  } finally {
    client.close();
  }
}

Future<List<String>> _download(HttpClient client, Uri url) async {
  final response = await (await client.getUrl(url)).close();
  if (response.statusCode != HttpStatus.ok) {
    throw HttpException('HTTP ${response.statusCode}', uri: url);
  }
  return response.transform(utf8.decoder).transform(const LineSplitter()).toList();
}

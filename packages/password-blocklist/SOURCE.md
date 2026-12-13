# Source of `assets/common-passwords.txt`

## Sources

[SecLists](https://github.com/danielmiessler/SecLists), read in this order, each in rank order, pinned to commit `2d5dc7504a40962c53f932a6d9d5ece4b213dfc6`:

1. https://raw.githubusercontent.com/danielmiessler/SecLists/2d5dc7504a40962c53f932a6d9d5ece4b213dfc6/Passwords/Common-Credentials/10k-most-common.txt
2. https://raw.githubusercontent.com/danielmiessler/SecLists/2d5dc7504a40962c53f932a6d9d5ece4b213dfc6/Passwords/Common-Credentials/10-million-password-list-top-100000.txt

The second file was removed from SecLists after this commit (replaced by `xato-net-10-million-passwords-100000.txt`, which is not byte-identical), so the URLs stay pinned to it.

## Licence

MIT License, Copyright (c) 2018 Daniel Miessler (`LICENSE` in the SecLists repository at the commit above).

## Downloaded

10 October 2026

## Build rule

1. Read source 1, then source 2, line by line in rank order.
2. For each entry: trim; skip empty; lower-case.
3. Keep the first occurrence only; stop at 10,000 unique entries.
4. One entry per line, `\n` line endings, no trailing blank line.

Rebuild in `packages/password-blocklist`:

```bash
dart run scripts/build_list.dart
```

## Checksum

SHA-256: `4adb3f0afb4a10cf19ebe48d8c69a46f934bbc8d77c694c210564f9583e7f4ba`

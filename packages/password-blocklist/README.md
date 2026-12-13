<div align="center">

<sub>AQARATI · عقاراتي — Shared packages</sub>

# Common-password blocklist

`packages/password-blocklist/`

![status](https://img.shields.io/badge/status-active-825C3F?style=flat-square) ![owner](https://img.shields.io/badge/owner-Mobile-825C3F?style=flat-square) ![architecture](https://img.shields.io/badge/architecture-v2.6%20%C2%B7%20%C2%A711.3%2C%20%C2%A744.1%2C%20%C2%A7125.1-674830?style=flat-square)

[Aqarati](../../README.md) › [packages](../README.md) › **password-blocklist**

</div>

> [!NOTE]
> **The 10,000-entry common-password list used at signup on mobile and web.**

| | |
|:--|:--|
| **Part of** | [`packages`](../README.md) |
| **Owner** | Mobile (`@Aqarati1/mobile`) |
| **Governed by** | Architecture v2.6 §11.3, §44.1, §125.1 · [Frontend architecture](../../docs/architecture/02-frontend.md) · [Web application](../../docs/architecture/13-web-application.md) |
| **Status** | ✅ Active — 10,000-entry list, build script and Dart checker |

## 🎯 Purpose

Passwords never reach the Aqarati API (Firebase receives them), so the blocklist check runs in the clients (Ch. 11.3, 125.1). One list shared by both clients keeps the rule identical.

## ✅ What this achieves in Aqarati

- Common passwords are refused on the device, before they reach Firebase.
- Mobile and web refuse exactly the same 10,000 passwords, from one file.
- No business logic is shared here — that lives only in the API (P11).

## 📂 What goes here

| Path | Contents |
|:--|:--|
| `assets/common-passwords.txt` | 10,000 entries, one per line, trimmed and lower-case, built by the script. Never edited by hand. |
| `SOURCE.md` | Sources (SecLists, MIT) pinned to a commit, download date, build rule and SHA-256 of the list. |
| `scripts/build_list.dart` | Rebuilds the list from the pinned sources. |
| `lib/aqarati_password_blocklist.dart` | `PasswordBlocklist`: loader and checker for the Flutter apps. |
| `pubspec.yaml` | Dart package `aqarati_password_blocklist`; declares the asset. |

## 🛠️ Commands

Run in `packages/password-blocklist`:

```bash
flutter pub get
flutter test
dart run scripts/build_list.dart   # downloads the pinned sources and rewrites the list
```

The build is deterministic: rerunning the script on unchanged sources produces a byte-identical file, so `dart run scripts/build_list.dart && git diff --exit-code` must stay clean. If the sources change, update `SOURCE.md` (commit, date, SHA-256) in the same change; `flutter test` fails until the checksum matches.

## 🔌 How apps depend on it

**Flutter** (`apps/mobile`), as a path dependency:

```yaml
dependencies:
  aqarati_password_blocklist:
    path: ../../packages/password-blocklist
```

```dart
import 'package:aqarati_password_blocklist/aqarati_password_blocklist.dart';

final blocklist = await PasswordBlocklist.load(); // load once and keep the instance
blocklist.isBlocked('Password1'); // true: trimmed, case-insensitive exact match
```

`PasswordBlocklist.fromLines` builds a list from any lines, for tests and non-Flutter callers.

**Web** (`apps/web`): read `assets/common-passwords.txt` and apply the same rule: trim, lower-case, exact match.

## 📏 Rules

- Identity Platform password policy (min 8, 1 upper-case, 1 number) is the server-side rule; this list is extra.
- The check runs only on the device. The password being checked is never logged, stored or sent anywhere.
- An empty password is not blocked; length and character rules belong to the password policy validator.
- Change the list only through the script and its pinned sources, never by hand.

## 🚫 What must not go here

> [!WARNING]
> - Business rules, API calls or anything that decides access — that belongs in `apps/api`.

---

<div align="center">

[⬆ `packages`](../README.md) · [🏠 Repository](../../README.md) · [📐 Architecture](../../docs/architecture/README.md) · [🤝 Contributing](../../CONTRIBUTING.md) · [🔐 Security](../../SECURITY.md)

<sub>Aqarati — Oman's verified, trust-first real estate super app · Confidential</sub>

</div>

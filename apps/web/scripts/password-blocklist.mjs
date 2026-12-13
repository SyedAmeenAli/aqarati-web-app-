// Copies the shared common-password list (packages/password-blocklist, owned by Mobile) into public/ under a
// content-hashed name before dev and build (npm predev / prebuild). next.config.ts gives the browser its path
// (PASSWORD_BLOCKLIST_PATH); the sign-up form fetches it only on the password step. The copy is git-ignored.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BLOCKLIST_SOURCE = join(app, '..', '..', 'packages', 'password-blocklist', 'assets', 'common-passwords.txt');
const FOLDER = 'password-blocklist';

/** common-passwords.<first 16 hex digits of the SHA-256 of the file>.txt */
export function blocklistFileName(source = BLOCKLIST_SOURCE) {
  return `common-passwords.${createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 16)}.txt`;
}

/** The public path the browser fetches. */
export function blocklistPath(source = BLOCKLIST_SOURCE) {
  return `/${FOLDER}/${blocklistFileName(source)}`;
}

/** Copies the list into publicDir/password-blocklist/, removing older copies; returns its public path. */
export function publishBlocklist(source = BLOCKLIST_SOURCE, publicDir = join(app, 'public')) {
  const folder = join(publicDir, FOLDER);
  const name = blocklistFileName(source);
  mkdirSync(folder, { recursive: true });
  for (const file of readdirSync(folder)) if (file !== name) rmSync(join(folder, file));
  copyFileSync(source, join(folder, name));
  return `/${FOLDER}/${name}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`password list: copied to public${publishBlocklist()}`);
}

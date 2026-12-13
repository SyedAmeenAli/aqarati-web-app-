// The 10,000 most common passwords (packages/password-blocklist), copied to public/ at build time under a
// content-hashed name (scripts/password-blocklist.mjs). Fetched only when the password step needs it, never part
// of the JavaScript bundle.

/** Entries trimmed and lower-cased, as the mobile checker reads them. */
export function parseBlocklist(text: string): Set<string> {
  return new Set(
    text
      .split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isCommonPassword(list: Set<string>, password: string): boolean {
  return list.has(password.trim().toLowerCase());
}

const loads = new Map<string, Promise<Set<string>>>();

/** The list, fetched once per page; a failed fetch is tried again on the next call. */
export function loadBlocklist(
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  path: string = process.env.PASSWORD_BLOCKLIST_PATH ?? '',
): Promise<Set<string>> {
  if (!path) return Promise.reject(new Error('password list: no path configured'));
  let load = loads.get(path);
  if (!load) {
    load = fetcher(path).then(async (response) => {
      if (!response.ok) throw new Error(`password list: HTTP ${response.status}`);
      return parseBlocklist(await response.text());
    });
    load.catch(() => loads.delete(path));
    loads.set(path, load);
  }
  return load;
}

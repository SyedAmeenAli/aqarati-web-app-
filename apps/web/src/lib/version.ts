/**
 * The web build's version, year.month.DDHHmm of the build time in UTC (for example 2026.11.181530). The API's
 * min_web_build (MIN_WEB_BUILD) uses the same format; a build below it shows the reload banner.
 */
export function buildVersion(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}.${date.getUTCMonth() + 1}.${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}`;
}

const VERSION = /^\d+(\.\d+)*$/;

/** Whether current is below minimum, comparing dotted numbers part by part. No usable minimum: never older. */
export function isOlderBuild(current: string, minimum: string | null | undefined): boolean {
  if (!minimum || !VERSION.test(minimum) || !VERSION.test(current)) return false;
  const a = current.split('.').map(Number);
  const b = minimum.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}

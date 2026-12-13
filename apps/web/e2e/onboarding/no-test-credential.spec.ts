import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '../support/test';

// The development test credential of Google and Apple sign-in (src/lib/public-config.ts providerStub) is server
// config only: the browser files of the build never hold it, whatever APP_ENV the image runs with (T365). Reads the
// build output of this checkout, so it runs after `npm run build`, as in web-pr.
test.skip(!!process.env.E2E_BASE_URL, 'reads the local build output');

const CREDENTIALS = ['e2e-google-id-token', 'e2e-apple-id-token'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

test('the client bundle holds no Google or Apple test credential', () => {
  const browserFiles = files(join(process.cwd(), '.next', 'static')).filter((path) => /\.(js|css|json|html)$/.test(path));
  expect(browserFiles.length).toBeGreaterThan(0);
  const found = browserFiles.filter((path) => {
    const text = readFileSync(path, 'utf8');
    return CREDENTIALS.some((credential) => text.includes(credential));
  });
  expect(found).toEqual([]);
});

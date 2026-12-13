import { defineConfig, devices } from '@playwright/test';
import {
  API_DOWN_PORT,
  APP_LINKS,
  FAKE_RENDERER_PORT,
  FAKE_RENDERER_URL,
  MAPS_PORT,
  NO_RENDERER_PORT,
  PRODUCTION_PORT,
  RESULTS_MAPS_PORT,
  RESULTS_PORT,
  RESULTS_RENDERER_PORT,
  RESULTS_RENDERER_URL,
  REVALIDATE_SETTINGS,
  SITE_ORIGIN,
  SITE_PORT,
} from './e2e/public/servers';
import { PUSH_PORT, PUSH_SETTINGS } from './e2e/push/fake-push';
import { LOCAL_TENANT } from './e2e/session/fake-backend';

// E2E_BASE_URL points at a running server (the staging host after a deploy, or a local container).
// Without it, Playwright starts the production build on port 3100 (run npm run build first) with synthetic public
// settings: e2e/session/fake-backend.ts answers for Firebase and the API in the browser, and
// e2e/public/fake-renderer-api.mjs answers the server's renderer calls (APP_ENV=development: Bearer renderer-local).
// Three more web servers show the landing page with the API down and without the renderer setting, and the
// directory's map view with a browser Maps key; two serve the sitemaps and app-link files (one with every setting,
// one in production with the Android settings only), and one has the web push settings (e2e/push).
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3100';
const localSettings = {
  API_PUBLIC_ORIGIN: 'https://api.example.test',
  MEDIA_PUBLIC_ORIGIN: 'https://media.example.test',
  // A made-up key in the Firebase format, built here so no key-shaped text is in the repository.
  FIREBASE_API_KEY: `AIza${'E'.repeat(35)}`,
  FIREBASE_AUTH_DOMAIN: 'aqarati-e2e.firebaseapp.com',
  FIREBASE_PROJECT_ID: 'aqarati-e2e',
  FIREBASE_CUSTOMER_TENANT_ID: LOCAL_TENANT,
};

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'list' : 'html',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: 'node e2e/public/fake-renderer-api.mjs',
          url: `${FAKE_RENDERER_URL}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: { FAKE_RENDERER_PORT: String(FAKE_RENDERER_PORT) },
        },
        {
          command: 'npm run start -- -p 3100',
          url: `${baseURL}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: { ...localSettings, APP_ENV: 'development', API_INTERNAL_URL: FAKE_RENDERER_URL },
        },
        {
          command: `npm run start -- -p ${API_DOWN_PORT}`,
          url: `http://localhost:${API_DOWN_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          // Nothing listens on this port.
          env: { ...localSettings, APP_ENV: 'development', API_INTERNAL_URL: 'http://localhost:3198' },
        },
        {
          command: `npm run start -- -p ${MAPS_PORT}`,
          url: `http://localhost:${MAPS_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          // A made-up key in the Maps format, built here so no key-shaped text is in the repository.
          env: { ...localSettings, APP_ENV: 'development', API_INTERNAL_URL: FAKE_RENDERER_URL, GOOGLE_MAPS_BROWSER_KEY: `AIza${'M'.repeat(35)}` },
        },
        {
          command: `npm run start -- -p ${NO_RENDERER_PORT}`,
          url: `http://localhost:${NO_RENDERER_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: { ...localSettings, APP_ENV: 'development' },
        },
        {
          command: `npm run start -- -p ${SITE_PORT}`,
          url: `http://localhost:${SITE_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: {
            ...localSettings,
            ...APP_LINKS,
            ...REVALIDATE_SETTINGS,
            APP_ENV: 'development',
            API_INTERNAL_URL: FAKE_RENDERER_URL,
            WEB_PUBLIC_ORIGIN: SITE_ORIGIN,
          },
        },
        {
          // Web push (T329): the push settings on top of the local ones (e2e/push).
          command: `npm run start -- -p ${PUSH_PORT}`,
          url: `http://localhost:${PUSH_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: { ...localSettings, ...PUSH_SETTINGS, APP_ENV: 'development', API_INTERNAL_URL: FAKE_RENDERER_URL },
        },
        {
          // The property results tests: their own fake renderer API and web servers, without and with a Maps key.
          command: 'node e2e/public/fake-renderer-api.mjs',
          url: `${RESULTS_RENDERER_URL}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: { FAKE_RENDERER_PORT: String(RESULTS_RENDERER_PORT) },
        },
        {
          command: `npm run start -- -p ${RESULTS_PORT}`,
          url: `http://localhost:${RESULTS_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: { ...localSettings, APP_ENV: 'development', API_INTERNAL_URL: RESULTS_RENDERER_URL },
        },
        {
          command: `npm run start -- -p ${RESULTS_MAPS_PORT}`,
          url: `http://localhost:${RESULTS_MAPS_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: { ...localSettings, APP_ENV: 'development', API_INTERNAL_URL: RESULTS_RENDERER_URL, GOOGLE_MAPS_BROWSER_KEY: `AIza${'M'.repeat(35)}` },
        },
        {
          command: `npm run start -- -p ${PRODUCTION_PORT}`,
          url: `http://localhost:${PRODUCTION_PORT}/healthz`,
          reuseExistingServer: !process.env.CI,
          env: {
            ...localSettings,
            ANDROID_APP_PACKAGE: APP_LINKS.ANDROID_APP_PACKAGE,
            ANDROID_CERT_SHA256: APP_LINKS.ANDROID_CERT_SHA256,
            APP_ENV: 'production',
            WEB_PUBLIC_ORIGIN: SITE_ORIGIN,
          },
        },
      ],
});

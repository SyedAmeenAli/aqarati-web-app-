import { describe, expect, it } from 'vitest';
import { fakeClient, loadWorker, ORIGIN } from './worker-context';

// The service worker as shipped (public/firebase-messaging-sw.js), with FCM's web push payload from T311:
// notification { title, body }, data { reference }, fcmOptions.link (webpush.fcm_options.link).
const LINK = `${ORIGIN}/en/viewings/0192a1b2-c3d4-7e5f-8a6b-000000007100`;
const PAYLOAD = {
  notification: { title: 'Viewing confirmed', body: 'Your viewing is confirmed.' },
  data: { reference: '0192a1b2-c3d4-7e5f-8a6b-000000007501' },
  fcmOptions: { link: LINK },
  from: '123456789012',
  fcmMessageId: 'msg-1',
};

describe('service worker: push', () => {
  it('shows the title and body with the link when no tab of the site is visible', async () => {
    const worker = loadWorker([fakeClient(`${ORIGIN}/en`, 'hidden')]);
    await worker.push(PAYLOAD);
    expect(worker.shown).toEqual([
      { title: 'Viewing confirmed', options: { body: 'Your viewing is confirmed.', data: { link: LINK }, tag: PAYLOAD.data.reference } },
    ]);
  });

  it('hands the message to a visible tab instead (the page shows a toast)', async () => {
    const tab = fakeClient(`${ORIGIN}/en/home`, 'visible');
    const worker = loadWorker([tab]);
    await worker.push(PAYLOAD);
    expect(worker.shown).toEqual([]);
    expect(tab.messages).toEqual([{ type: 'aqarati:push', title: 'Viewing confirmed', body: 'Your viewing is confirmed.', link: LINK }]);
  });

  it('shows the notification when the visible tab never confirms (a public page without the toast)', async () => {
    const tab = fakeClient(`${ORIGIN}/en/properties`, 'visible', { answers: false });
    const worker = loadWorker([tab]);
    const started = Date.now();
    await worker.push(PAYLOAD);
    expect(tab.messages).toHaveLength(1);
    expect(worker.shown).toEqual([
      { title: 'Viewing confirmed', options: { body: 'Your viewing is confirmed.', data: { link: LINK }, tag: PAYLOAD.data.reference } },
    ]);
    expect(Date.now() - started).toBeLessThan(2500);
  });

  it('shows nothing when one of several visible tabs confirms', async () => {
    const publicTab = fakeClient(`${ORIGIN}/en`, 'visible', { answers: false });
    const sessionTab = fakeClient(`${ORIGIN}/en/home`, 'visible');
    const worker = loadWorker([publicTab, sessionTab]);
    await worker.push(PAYLOAD);
    expect(worker.shown).toEqual([]);
  });

  it('reads the legacy click_action link too', async () => {
    const worker = loadWorker();
    await worker.push({ notification: { title: 'T', body: 'B', click_action: LINK } });
    expect(worker.shown[0]?.options.data).toEqual({ link: LINK });
  });

  it('keeps an outside link out of the notification', async () => {
    const worker = loadWorker();
    await worker.push({ ...PAYLOAD, fcmOptions: { link: 'https://evil.example.test/en' } });
    expect(worker.shown[0]?.options.data).toEqual({ link: `${ORIGIN}/notifications` });
  });

  it('ignores an empty or unreadable push', async () => {
    const worker = loadWorker();
    await worker.push(undefined);
    await worker.push({ data: { reference: 'x' } });
    await worker.push({ notification: { title: '', body: '' } });
    expect(worker.shown).toEqual([]);
  });

  it('never stores a payload', async () => {
    const worker = loadWorker();
    await worker.push(PAYLOAD);
    expect(worker.stored).toEqual([]);
    expect(worker.handlers.has('fetch')).toBe(false);
  });
});

describe('service worker: notification click', () => {
  it('opens the linked page when the site is closed', async () => {
    const worker = loadWorker([]);
    const notification = await worker.click(LINK);
    expect(notification.closed).toBe(true);
    expect(worker.opened).toEqual([LINK]);
  });

  it('focuses a tab already on the linked page', async () => {
    const tab = fakeClient(LINK, 'hidden');
    const worker = loadWorker([fakeClient(`${ORIGIN}/en`), tab]);
    await worker.click(LINK);
    expect(tab.focused).toBe(true);
    expect(worker.opened).toEqual([]);
  });

  it('opens the notifications page for a link outside the site', async () => {
    const worker = loadWorker([]);
    await worker.click('https://evil.example.test/phish');
    expect(worker.opened).toEqual([`${ORIGIN}/notifications`]);
  });
});

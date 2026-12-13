import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DRAFT_TTL_MS,
  DraftSaver,
  DraftStore,
  GUEST,
  GUEST_TTL_MS,
  draftKey,
  draftValues,
  isDeniedField,
  isDeniedGuestField,
  memoryDraftBackend,
  type DraftBackend,
  type DraftRecord,
} from '../../src/platform/drafts';
import { registerSignOutCleanup, signOutCleanups } from '../../src/state/session-cleanup';

const DAY = 24 * 60 * 60 * 1000;
// A made-up password, built at run time (no password-shaped literal in the repository).
const SAMPLE_PASSWORD = ['Sample', 'Pass', String(2026)].join('');
const NOW = Date.UTC(2026, 11, 2, 8, 0, 0);

function setup(records: DraftRecord[] = [], now = NOW) {
  const backend = memoryDraftBackend(records);
  let clock = now;
  const store = new DraftStore(backend, () => clock);
  return { backend, store, tick: (ms: number) => (clock += ms) };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('drafts: field deny list', () => {
  it.each([
    'password',
    'retype',
    'new_password',
    'current_password',
    'Password',
    'national_id',
    'nationalId',
    'civil_id',
    'id_number',
    'passport',
    'passport_number',
    'resident_card',
    'resident_card_number',
    'residence_card_number',
    'deed_number',
    'title_deed_number',
    'cr_number',
    'licence_number',
    'otp',
    'code',
    'id_token',
    'file',
    'document',
    'documents',
    'cr-number',
    'id-number',
    'licence.number',
    'plot number',
    'CRNumber',
    'PlotNumber',
    'IDNumber',
    'verification_code',
    'smsCode',
    'registration',
    'licence',
    'license_no',
    'cr',
  ])('refuses %s', (name) => {
    expect(isDeniedField(name)).toBe(true);
  });

  it.each([
    'first_name',
    'last_name',
    'email',
    'phone',
    'agency_name',
    'company_name',
    'governorate_id',
    'wilayat_id',
    'area_id',
    'address_line',
    'service_type',
    'profile_name',
    'nationality',
    'residential_area',
    'compass_heading',
    'description',
  ])(
    'keeps %s',
    (name) => {
      expect(isDeniedField(name)).toBe(false);
    },
  );

  it.each(['email', 'phone', 'company_email', 'mobile_number', 'contactPhone', 'whatsapp'])('refuses %s in a guest draft', (name) => {
    expect(isDeniedGuestField(name)).toBe(true);
  });

  it.each(['first_name', 'company_name', 'address_line'])('keeps %s in a guest draft', (name) => {
    expect(isDeniedGuestField(name)).toBe(false);
  });

  it('keeps only allowed field values: never a denied name, a file, a blob or an object', () => {
    const values = draftValues({
      first_name: 'Sample',
      national_id: '12345678',
      password: SAMPLE_PASSWORD,
      retype: SAMPLE_PASSWORD,
      cr_number: '1234567',
      upload: new Blob(['AQARATI TEST DOCUMENT']),
      nested: { a: 1 },
      list: ['a'],
      bytes: new Uint8Array([1, 2]),
      consent_given: true,
      floors: 3,
      empty: undefined,
    });
    expect(values).toEqual({ first_name: 'Sample', consent_given: true, floors: 3 });
  });
});

describe('drafts: keys', () => {
  it('is <firebase uid>:<form id>', () => {
    expect(draftKey('uid-1', 'signup:agent')).toBe('uid-1:signup:agent');
  });

  it('refuses an empty owner or form, or an owner with a colon', () => {
    expect(() => draftKey('', 'f')).toThrow();
    expect(() => draftKey('u', '')).toThrow();
    expect(() => draftKey('a:b', 'f')).toThrow();
  });
});

describe('drafts: store', () => {
  it('saves field values with saved_at and reads them back', async () => {
    const { store, backend } = setup();
    await store.save('uid-1', 'signup:agent', { first_name: 'Sample', password: SAMPLE_PASSWORD });
    expect(await store.load('uid-1', 'signup:agent')).toEqual({ first_name: 'Sample' });
    const [record] = await backend.all();
    expect(record).toEqual({ key: 'uid-1:signup:agent', values: { first_name: 'Sample' }, saved_at: NOW });
  });

  it('never stores a draft whose only field is a national_id', async () => {
    const { store, backend } = setup();
    await store.save('uid-1', 'profile', { national_id: '12345678' });
    expect(await backend.all()).toEqual([]);
    expect(await store.load('uid-1', 'profile')).toBeNull();
  });

  it('keeps drafts per user: another user never reads them', async () => {
    const { store } = setup();
    await store.save('uid-1', 'signup:agent', { first_name: 'One' });
    await store.save('uid-2', 'signup:agent', { first_name: 'Two' });
    expect(await store.load('uid-1', 'signup:agent')).toEqual({ first_name: 'One' });
    expect(await store.load('uid-2', 'signup:agent')).toEqual({ first_name: 'Two' });
    expect(await store.load('uid-3', 'signup:agent')).toBeNull();
  });

  it('purges every draft older than 7 days when opened', async () => {
    const { store, backend } = setup([
      { key: 'uid-1:old', values: { first_name: 'Old' }, saved_at: NOW - DRAFT_TTL_MS - 1 },
      { key: 'uid-2:old', values: { first_name: 'Old' }, saved_at: NOW - 8 * DAY },
      { key: 'uid-1:fresh', values: { first_name: 'Fresh' }, saved_at: NOW - 6 * DAY },
      { key: 'uid-1:broken', values: { first_name: 'Broken' }, saved_at: Number.NaN },
      { key: 'uid-1:future', values: { first_name: 'Future' }, saved_at: NOW + 2 * DAY },
    ]);
    // Opening the store (any first call) purges.
    expect(await store.load('uid-1', 'fresh')).toEqual({ first_name: 'Fresh' });
    expect((await backend.all()).map((record) => record.key)).toEqual(['uid-1:fresh']);
  });

  it('treats a draft that expires while open as gone', async () => {
    const { store, tick } = setup();
    await store.save('uid-1', 'f', { first_name: 'Sample' });
    tick(DRAFT_TTL_MS + 1);
    expect(await store.load('uid-1', 'f')).toBeNull();
  });

  it('removes one draft', async () => {
    const { store } = setup();
    await store.save('uid-1', 'f', { first_name: 'Sample' });
    await store.remove('uid-1', 'f');
    expect(await store.load('uid-1', 'f')).toBeNull();
  });

  it('never fails the form when storage fails', async () => {
    const backend = memoryDraftBackend();
    backend.put = async () => {
      throw new Error('quota');
    };
    backend.all = async () => {
      throw new Error('blocked');
    };
    const store = new DraftStore(backend, () => NOW);
    await expect(store.save('uid-1', 'f', { first_name: 'Sample' })).resolves.toBeUndefined();
    await expect(store.load('uid-1', 'f')).resolves.toBeNull();
  });

  it('has a guest owner for forms filled before sign-in, without contact details', async () => {
    expect(GUEST).toBe('guest');
    const { store, backend } = setup();
    await store.save(GUEST, 'signup:agent', { first_name: 'Sample', email: 'sample.draft@example.test', phone: '9123 4567' });
    expect(await store.load(GUEST, 'signup:agent')).toEqual({ first_name: 'Sample' });
    expect(JSON.stringify(await backend.all())).not.toMatch(/example\.test|9123/);
  });

  it('a guest draft lasts one day; a user draft seven', async () => {
    const { store, tick } = setup();
    await store.save(GUEST, 'signup:agent', { first_name: 'Guest' });
    await store.save('uid-1', 'listing', { title: 'Mine' });
    tick(GUEST_TTL_MS + 1);
    expect(await store.load(GUEST, 'signup:agent')).toBeNull();
    expect(await store.load('uid-1', 'listing')).toEqual({ title: 'Mine' });
  });

  it('purges guest drafts older than a day when opened', async () => {
    const { store, backend } = setup([
      { key: 'guest:signup:agent', values: { first_name: 'Old' }, saved_at: NOW - 25 * 60 * 60 * 1000 },
      { key: 'guest:signup:construction', values: { first_name: 'New' }, saved_at: NOW - 60 * 60 * 1000 },
    ]);
    await store.load('uid-1', 'any');
    expect((await backend.all()).map((record) => record.key)).toEqual(['guest:signup:construction']);
  });

  it('removes every draft of one owner (the guest at sign-in), and only those', async () => {
    const { store, backend } = setup();
    await store.save(GUEST, 'signup:agent', { first_name: 'A' });
    await store.save(GUEST, 'signup:construction', { first_name: 'B' });
    await store.save('uid-1', 'listing', { title: 'Mine' });
    await store.save('guestbook', 'f', { title: 'Other owner' });
    await store.removeOwner(GUEST);
    expect((await backend.all()).map((record) => record.key).sort()).toEqual(['guestbook:f', 'uid-1:listing']);
  });
});

describe('drafts: debounced saver', () => {
  it('saves 1 s after the last change, only the last values, never the password', async () => {
    vi.useFakeTimers();
    const { store } = setup();
    const saver = new DraftSaver(store, registerSignOutCleanup, 1000);
    saver.schedule('guest', 'signup:agent', { first_name: 'S', password: SAMPLE_PASSWORD });
    await vi.advanceTimersByTimeAsync(500);
    saver.schedule('guest', 'signup:agent', { first_name: 'Sample', password: SAMPLE_PASSWORD });
    await vi.advanceTimersByTimeAsync(999);
    expect(await store.load('guest', 'signup:agent')).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    await saver.idle();
    expect(await store.load('guest', 'signup:agent')).toEqual({ first_name: 'Sample' });
    saver.dispose();
  });

  it('does not write a restored draft again while the form is unchanged, so it keeps its age', async () => {
    vi.useFakeTimers();
    const { store, backend, tick } = setup();
    await store.save('uid-1', 'listing', { title: 'Mine', floors: 2 });
    const [before] = await backend.all();
    tick(60_000);
    const saver = new DraftSaver(store, registerSignOutCleanup, 1000);
    const restored = await store.load('uid-1', 'listing');
    saver.remember('uid-1', 'listing', restored!);
    saver.schedule('uid-1', 'listing', { floors: 2, title: 'Mine' });
    await vi.advanceTimersByTimeAsync(2000);
    await saver.idle();
    expect((await backend.all())[0]!.saved_at).toBe(before!.saved_at);
    saver.schedule('uid-1', 'listing', { floors: 3, title: 'Mine' });
    await vi.advanceTimersByTimeAsync(1000);
    await saver.idle();
    expect((await backend.all())[0]).toMatchObject({ values: { floors: 3 }, saved_at: before!.saved_at + 60_000 });
    saver.dispose();
  });

  it('drops a pending save on sign-out, so nothing is written after the drafts are deleted', async () => {
    vi.useFakeTimers();
    const { store, backend } = setup();
    const saver = new DraftSaver(store, registerSignOutCleanup, 1000);
    await store.save('uid-1', 'other', { first_name: 'Earlier' });
    saver.schedule('uid-1', 'signup:agent', { first_name: 'Sample' });
    // The session's sign-out runs the registered clean-ups, then deletes the database.
    for (const cleanup of signOutCleanups()) await cleanup();
    await vi.advanceTimersByTimeAsync(2000);
    await saver.idle();
    expect(await backend.all()).toEqual([]);
    saver.dispose();
  });

  it('after sign-out the saver writes nothing more, even on flush (a form leaving the page)', async () => {
    vi.useFakeTimers();
    const { store, backend } = setup();
    const saver = new DraftSaver(store, registerSignOutCleanup, 1000);
    for (const cleanup of signOutCleanups()) await cleanup();
    saver.schedule('uid-1', 'listing', { title: 'Late' });
    await saver.flush();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await backend.all()).toEqual([]);
    saver.dispose();
  });

  it('sign-out waits at most 2 s for a stuck IndexedDB', async () => {
    vi.useFakeTimers();
    const stuck: DraftBackend = { ...memoryDraftBackend(), clear: () => new Promise(() => {}) };
    const saver = new DraftSaver(new DraftStore(stuck, () => NOW), registerSignOutCleanup, 1000);
    let done = false;
    const cleanups = Promise.all(signOutCleanups().map((cleanup) => cleanup())).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(1999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await cleanups;
    expect(done).toBe(true);
    saver.dispose();
  });

  it('flush writes the pending save now; cancel drops it', async () => {
    vi.useFakeTimers();
    const { store } = setup();
    const saver = new DraftSaver(store, registerSignOutCleanup, 1000);
    saver.schedule('uid-1', 'a', { first_name: 'A' });
    await saver.flush();
    expect(await store.load('uid-1', 'a')).toEqual({ first_name: 'A' });
    saver.schedule('uid-1', 'b', { first_name: 'B' });
    saver.cancel();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await store.load('uid-1', 'b')).toBeNull();
    saver.dispose();
  });
});

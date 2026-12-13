import { describe, expect, it, vi } from 'vitest';
import { createPushController, registerDevice, type PushMarker, type PushPort } from '../../src/features/push/controller';
import type { Permission } from '../../src/features/push/state';

// The opt-in flow with stand-ins for the browser / Firebase (PushPort), the API call and the browser marker.

function fakePort(options: { permission?: Permission; answer?: Permission; supported?: boolean; tokens?: string[]; deleteHangs?: boolean } = {}) {
  const tokens = [...(options.tokens ?? ['token-1'])];
  const port: PushPort & { current: Permission; prompts: number; tokenCalls: number; deletes: number } = {
    current: options.permission ?? ('default' as Permission),
    prompts: 0,
    tokenCalls: 0,
    deletes: 0,
    supported: vi.fn(async () => options.supported ?? true),
    permission: () => port.current,
    requestPermission: vi.fn(async () => {
      port.prompts++;
      port.current = options.answer ?? 'granted';
      return port.current;
    }),
    getToken: vi.fn(async () => {
      port.tokenCalls++;
      return tokens.length > 1 ? tokens.shift()! : tokens[0]!;
    }),
    deleteToken: vi.fn(() => {
      port.deletes++;
      return options.deleteHangs ? new Promise<void>(() => {}) : Promise.resolve();
    }),
  };
  return port;
}

function fakeMarker(initial: PushMarker | null = null) {
  let value = initial;
  return { read: () => value, write: (marker: PushMarker) => void (value = marker), clear: () => void (value = null), get value() { return value; } };
}

function setup(options: Parameters<typeof fakePort>[0] & { marker?: PushMarker | null; registerFails?: boolean } = {}) {
  const port = fakePort(options);
  const marker = fakeMarker(options.marker ?? null);
  const registered: string[] = [];
  const register = vi.fn(async (token: string) => {
    if (options.registerFails) throw new Error('network');
    registered.push(token);
  });
  const controller = createPushController({ port, register, marker, deleteTimeoutMs: 50 });
  return { port, marker, registered, register, controller };
}

describe('push controller: first visit', () => {
  it('never shows the browser prompt by itself and calls no API', async () => {
    const { port, controller, register } = setup();
    await controller.start('uid-1');
    expect(controller.state()).toBe('idle');
    expect(port.requestPermission).not.toHaveBeenCalled();
    expect(port.getToken).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });

  it('is unsupported without push in the browser, and a click does nothing', async () => {
    const { port, controller } = setup({ supported: false });
    await controller.start('uid-1');
    expect(controller.state()).toBe('unsupported');
    await controller.optIn();
    expect(port.requestPermission).not.toHaveBeenCalled();
  });

  it('is unavailable on a server without push', async () => {
    const marker = fakeMarker();
    const controller = createPushController({ port: null, register: vi.fn(), marker });
    await controller.start('uid-1');
    expect(controller.state()).toBe('unavailable');
  });
});

describe('push controller: opt-in', () => {
  it('asks after the click, then registers the browser as a web device', async () => {
    const { port, controller, registered, marker } = setup();
    await controller.start('uid-1');
    const seen: string[] = [];
    controller.subscribe(() => seen.push(controller.state()));
    await controller.optIn();
    expect(port.prompts).toBe(1);
    expect(registered).toEqual(['token-1']);
    expect(controller.state()).toBe('granted');
    expect(seen).toEqual(['prompting', 'registering', 'granted']);
    expect(marker.value).toEqual({ uid: 'uid-1', token: 'token-1' });
  });

  it('shows a message and calls no API when the prompt is denied, and never asks again', async () => {
    const { port, controller, register } = setup({ answer: 'denied' });
    await controller.start('uid-1');
    await controller.optIn();
    expect(controller.state()).toBe('denied');
    expect(register).not.toHaveBeenCalled();
    expect(port.getToken).not.toHaveBeenCalled();
    await controller.optIn();
    await controller.start('uid-1');
    expect(port.prompts).toBe(1);
  });

  it('starts denied, without prompting, when the browser already blocks the site', async () => {
    const { port, controller } = setup({ permission: 'denied' });
    await controller.start('uid-1');
    await controller.optIn();
    expect(controller.state()).toBe('denied');
    expect(port.requestPermission).not.toHaveBeenCalled();
  });

  it('goes back to idle when the prompt is dismissed', async () => {
    const { controller, register } = setup({ answer: 'default' });
    await controller.start('uid-1');
    await controller.optIn();
    expect(controller.state()).toBe('idle');
    expect(register).not.toHaveBeenCalled();
  });

  it('registers without a prompt when the site already has the permission', async () => {
    const { port, controller, registered } = setup({ permission: 'granted' });
    await controller.start('uid-1');
    expect(controller.state()).toBe('idle');
    await controller.optIn();
    expect(port.prompts).toBe(0);
    expect(registered).toEqual(['token-1']);
  });

  it('fails without saving the marker when the API refuses, and the retry registers again', async () => {
    const { controller, marker, register } = setup({ registerFails: true });
    await controller.start('uid-1');
    await controller.optIn();
    expect(controller.state()).toBe('failed');
    expect(marker.value).toBeNull();
    await controller.optIn();
    expect(register).toHaveBeenCalledTimes(2);
  });

  it('opts in once for parallel clicks', async () => {
    const { port, controller, register } = setup();
    await controller.start('uid-1');
    await Promise.all([controller.optIn(), controller.optIn()]);
    expect(port.prompts).toBe(1);
    expect(register).toHaveBeenCalledTimes(1);
  });
});

describe('push controller: token refresh', () => {
  it('registers again when the token changed', async () => {
    const { controller, registered, marker } = setup({ permission: 'granted', marker: { uid: 'uid-1', token: 'token-old' }, tokens: ['token-new'] });
    await controller.start('uid-1');
    expect(controller.state()).toBe('granted');
    expect(registered).toEqual(['token-new']);
    expect(marker.value).toEqual({ uid: 'uid-1', token: 'token-new' });
  });

  it('calls no API when the token is the same', async () => {
    const { controller, register, port } = setup({ permission: 'granted', marker: { uid: 'uid-1', token: 'token-1' } });
    await controller.start('uid-1');
    expect(port.getToken).toHaveBeenCalledTimes(1);
    expect(register).not.toHaveBeenCalled();
    expect(controller.state()).toBe('granted');
  });

  it('drops the marker when the permission was taken back in the browser', async () => {
    const { controller, marker, port } = setup({ permission: 'denied', marker: { uid: 'uid-1', token: 'token-1' } });
    await controller.start('uid-1');
    expect(controller.state()).toBe('denied');
    expect(port.getToken).not.toHaveBeenCalled();
    expect(marker.value).toBeNull();
  });
});

describe('push controller: sign-out', () => {
  it('deletes the token in this browser and the marker', async () => {
    const { controller, port, marker } = setup();
    await controller.start('uid-1');
    await controller.optIn();
    await controller.signOut();
    expect(port.deletes).toBe(1);
    expect(marker.value).toBeNull();
    expect(controller.state()).toBe('unavailable');
  });

  it('does nothing when this browser never opted in', async () => {
    const { controller, port } = setup();
    await controller.start('uid-1');
    await controller.signOut();
    expect(port.deletes).toBe(0);
  });

  it('never holds the sign-out back when the delete hangs', async () => {
    const { controller, marker } = setup({ deleteHangs: true, marker: { uid: 'uid-1', token: 'token-1' }, permission: 'granted' });
    await controller.signOut();
    expect(marker.value).toBeNull();
  });

  it('deletes a token left by another user, or by a session that ended without signing out', async () => {
    const other = setup({ permission: 'granted', marker: { uid: 'uid-2', token: 'token-2' } });
    await other.controller.start('uid-1');
    expect(other.port.deletes).toBe(1);
    expect(other.marker.value).toBeNull();
    expect(other.controller.state()).toBe('idle');
    expect(other.register).not.toHaveBeenCalled();

    const closed = setup({ permission: 'granted', marker: { uid: 'uid-1', token: 'token-1' } });
    await closed.controller.start(null);
    expect(closed.port.deletes).toBe(1);
    expect(closed.marker.value).toBeNull();
    expect(closed.controller.state()).toBe('unavailable');
  });
});

describe('registerDevice', () => {
  it('posts the token with platform web and a new idempotency key', async () => {
    const POST = vi.fn(async () => ({ data: undefined, response: new Response(null, { status: 204 }) }));
    await registerDevice({ POST } as never, 'token-1');
    expect(POST).toHaveBeenCalledWith('/me/devices', {
      body: { fcm_token: 'token-1', platform: 'web' },
      params: { header: { 'Idempotency-Key': expect.stringMatching(/^[0-9a-f-]{36}$/) } },
    });
  });

  it('throws when the API refuses', async () => {
    const POST = vi.fn(async () => ({ error: { error: { code: 'VALIDATION_FAILED' } }, response: new Response(null, { status: 400 }) }));
    await expect(registerDevice({ POST } as never, 'token-1')).rejects.toThrow();
  });
});

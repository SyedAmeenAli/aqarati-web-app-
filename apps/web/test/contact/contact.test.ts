import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { contactProblemOf, ContactReveal, leadBody, revealContact, telHref, whatsappHref, type ContactPorts, type ContactTarget } from '../../src/features/contact/contact';

// Contact actions (architecture 126.1): a signed-in caller's tap records a lead (POST /leads) BEFORE anything is
// revealed; only then is the item read again with the user's token for its contact. A failed lead reveals
// nothing. The number is returned to the caller only (kept in memory by the page).
const ID = '0192a1b2-c3d4-7e5f-8a6b-000000000001';
const CONTACT = { display_name: 'Sample Lister', phone_e164: '+96890000001' };

function ports(overrides: Partial<ContactPorts> = {}) {
  const log: string[] = [];
  const keys: string[] = [];
  const bodies: unknown[] = [];
  const base: ContactPorts = {
    postLead: async (body, key) => {
      log.push('lead');
      keys.push(key);
      bodies.push(body);
    },
    readContact: async (target) => {
      log.push(`read ${target.kind}`);
      return CONTACT;
    },
  };
  return { log, keys, bodies, ports: { ...base, ...overrides } };
}

describe('leadBody: one target per lead', () => {
  it('a listing, a professional (firm) and a provider each have their own field', () => {
    expect(leadBody({ kind: 'property', id: ID }, 'whatsapp')).toEqual({ property_id: ID, channel: 'whatsapp' });
    expect(leadBody({ kind: 'professional', id: ID }, 'call')).toEqual({ professional_id: ID, channel: 'call' });
    expect(leadBody({ kind: 'provider', id: ID }, 'call')).toEqual({ provider_id: ID, channel: 'call' });
  });
  it('a broker has no lead target in the contract (as the app: no lead)', () => {
    expect(leadBody({ kind: 'broker', id: ID }, 'call')).toBeNull();
  });
});

describe('revealContact: lead first, then the contact', () => {
  for (const kind of ['property', 'professional', 'provider'] as const) {
    it(`${kind}: posts the lead with the intent's key, then reads the item again`, async () => {
      const { log, keys, bodies, ports: p } = ports();
      const contact = await revealContact({ kind, id: ID }, 'whatsapp', 'key-1', p);
      expect(log).toEqual(['lead', `read ${kind}`]);
      expect(keys).toEqual(['key-1']);
      expect(bodies).toHaveLength(1);
      expect(contact).toEqual(CONTACT);
    });
  }

  it('broker: reads the profile again without a lead', async () => {
    const { log, ports: p } = ports();
    await revealContact({ kind: 'broker', id: ID }, 'call', 'key-1', p);
    expect(log).toEqual(['read broker']);
  });

  it('a failed lead reveals nothing: no read, the API error reaches the page', async () => {
    const failure = new ApiError('response', 500, 'INTERNAL', 'x', 'req-lead-1');
    const { log, ports: p } = ports({
      postLead: async () => {
        log.push('lead');
        throw failure;
      },
    });
    await expect(revealContact({ kind: 'property', id: ID }, 'call', 'key-1', p)).rejects.toBe(failure);
    expect(log).toEqual(['lead']);
  });

  it('the read waits for the lead to be answered (never in parallel)', async () => {
    let answerLead!: () => void;
    const { log, ports: p } = ports({ postLead: () => new Promise<void>((resolve) => (answerLead = () => (log.push('lead answered'), resolve()))) });
    const pending = revealContact({ kind: 'property', id: ID } as ContactTarget, 'call', 'k', p);
    await Promise.resolve();
    expect(log).toEqual([]);
    answerLead();
    await pending;
    expect(log).toEqual(['lead answered', 'read property']);
  });

  it('no contact in the answer (the account is no longer active): noContact', async () => {
    const { ports: p } = ports({ readContact: async () => null });
    await expect(revealContact({ kind: 'property', id: ID }, 'call', 'k', p)).rejects.toBeInstanceOf(ContactReveal);
  });
});

describe('links: the number only in tel: and wa.me', () => {
  it('tel: keeps the E.164 number', () => {
    expect(telHref('+96890000001')).toBe('tel:+96890000001');
  });
  it('wa.me takes the digits only', () => {
    expect(whatsappHref('+96890000001')).toBe('https://wa.me/96890000001');
  });
  it('anything that is not an E.164 number gives no link', () => {
    for (const bad of ['90000001', '+968 9000 0001', 'javascript:alert(1)', '+0123', '']) {
      expect(telHref(bad), bad).toBeNull();
      expect(whatsappHref(bad), bad).toBeNull();
    }
  });
});

describe('contactProblemOf: what a refused tap says, with the request id', () => {
  it('403: the caller is the lister or a member (or not active)', () => {
    expect(contactProblemOf(new ApiError('response', 403, 'FORBIDDEN', 'x', 'req-1'))).toEqual({ problem: 'own', requestId: 'req-1' });
  });
  it('404: not available any more', () => {
    expect(contactProblemOf(new ApiError('response', 404, 'NOT_FOUND', 'x', 'req-2')).problem).toBe('gone');
  });
  it('429: too many', () => {
    expect(contactProblemOf(new ApiError('response', 429, 'RATE_LIMITED', 'x', 'req-3')).problem).toBe('rateLimited');
  });
  it('no answer or still running: unknown (the same key is used again)', () => {
    expect(contactProblemOf(new ApiError('network', 0)).problem).toBe('unknown');
    expect(contactProblemOf(new ApiError('response', 409, 'IDEMPOTENCY_IN_PROGRESS', 'x', 'r')).problem).toBe('unknown');
  });
  it('no contact in the answer', () => {
    expect(contactProblemOf(new ContactReveal()).problem).toBe('noContact');
  });
  it('anything else: failed, with the request id when the API gave one', () => {
    expect(contactProblemOf(new ApiError('response', 500, 'INTERNAL', 'x', 'req-lead-1'))).toEqual({ problem: 'failed', requestId: 'req-lead-1' });
    expect(contactProblemOf(new Error('x'))).toEqual({ problem: 'failed', requestId: undefined });
  });
});

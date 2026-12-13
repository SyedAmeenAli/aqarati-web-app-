// Contact actions (architecture 126.1): a signed-in caller's Call or WhatsApp tap records a lead (POST /leads,
// one Idempotency-Key per intent; the API stores client_channel web from X-Client) BEFORE anything is shown; only
// then is the item read again with the caller's token for its contact. A failed lead shows nothing. The number is
// handed back to the page, which keeps it in memory only: never stored, never in the page URL, never logged.
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';

export type LeadCreate = components['schemas']['LeadCreate'];
export type Contact = components['schemas']['PropertyContact'];
export type Channel = components['schemas']['LeadChannel'];

/** What the contact belongs to: a listing, a firm (professional), a maintenance provider or an Aqarati Broker. */
export type ContactKind = 'property' | 'professional' | 'provider' | 'broker';
export interface ContactTarget {
  kind: ContactKind;
  id: string;
}

/** The lead of a tap; null for a broker, who has no lead target in the contract (as the app: no lead). */
export function leadBody(target: ContactTarget, channel: Channel): LeadCreate | null {
  switch (target.kind) {
    case 'property':
      return { property_id: target.id, channel };
    case 'professional':
      return { professional_id: target.id, channel };
    case 'provider':
      return { provider_id: target.id, channel };
    case 'broker':
      return null;
  }
}

/** The two API calls of a reveal; the page binds them to the signed-in client. */
export interface ContactPorts {
  postLead(body: LeadCreate, idempotencyKey: string): Promise<void>;
  /** The item read again with the caller's token: its contact, or null. */
  readContact(target: ContactTarget): Promise<Contact | null>;
}

/** The item was read but carries no contact (the account is no longer active). */
export class ContactReveal extends Error {
  constructor() {
    super('no contact');
    this.name = 'ContactReveal';
  }
}

/** Lead first (awaited), then the contact. Throws the lead's error without reading anything. */
export async function revealContact(target: ContactTarget, channel: Channel, idempotencyKey: string, ports: ContactPorts): Promise<Contact> {
  const lead = leadBody(target, channel);
  if (lead) await ports.postLead(lead, idempotencyKey);
  const contact = await ports.readContact(target);
  if (!contact) throw new ContactReveal();
  return contact;
}

const E164 = /^\+[1-9][0-9]{7,14}$/;

/** tel: link of an E.164 number; null for anything else. */
export function telHref(phone: string): string | null {
  return E164.test(phone) ? `tel:${phone}` : null;
}

/** WhatsApp link of an E.164 number (digits only); null for anything else. */
export function whatsappHref(phone: string): string | null {
  return E164.test(phone) ? `https://wa.me/${phone.slice(1)}` : null;
}

export type ContactProblem = 'own' | 'gone' | 'rateLimited' | 'unknown' | 'noContact' | 'failed';

/** What a refused tap says, with the request id for support. unknown: no answer; the same key is sent again. */
export function contactProblemOf(error: unknown): { problem: ContactProblem; requestId: string | undefined } {
  if (error instanceof ContactReveal) return { problem: 'noContact', requestId: undefined };
  if (!(error instanceof ApiError)) return { problem: 'failed', requestId: undefined };
  const requestId = error.requestId;
  if (error.kind !== 'response' || error.code === 'IDEMPOTENCY_IN_PROGRESS') return { problem: 'unknown', requestId };
  if (error.status === 403) return { problem: 'own', requestId };
  if (error.status === 404) return { problem: 'gone', requestId };
  if (error.status === 429) return { problem: 'rateLimited', requestId };
  return { problem: 'failed', requestId };
}

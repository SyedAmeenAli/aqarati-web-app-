import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APPLICANT_DOC_TYPES, DOC_TYPES, REASON_CODES, requiredDocuments } from '../../src/features/documents/labels';
import { messages } from '../../src/lib/messages';

const contract = readFileSync(new URL('../../../api/openapi/aqarati.v1.yaml', import.meta.url), 'utf8');

/** The enum values of a schema in the OpenAPI contract. */
function contractEnum(name: string): string[] {
  const start = contract.indexOf(`\n    ${name}:\n`);
  expect(start, name).toBeGreaterThan(0);
  const block = contract.slice(start + 1).split(/\n    [A-Za-z]/)[0]!;
  const inline = /enum: \[([^\]]+)\]/.exec(block);
  if (inline) return inline[1]!.split(',').map((value) => value.trim());
  return [...block.matchAll(/^ {8}- ([A-Z_a-z]+)$/gm)].map((match) => match[1]!);
}

describe('reason-code labels', () => {
  it('cover every ReasonCode of the contract', () => {
    expect([...REASON_CODES].sort()).toEqual(contractEnum('ReasonCode').sort());
  });

  it.each(['en', 'ar'] as const)('have a text for every code in %s', (locale) => {
    const labels = messages(locale).documents.reasons as Record<string, string>;
    for (const code of REASON_CODES) expect(labels[code]?.trim(), `${locale} ${code}`).toBeTruthy();
    expect(Object.keys(labels).sort()).toEqual([...REASON_CODES].sort());
  });

  it('are translated: EN and AR differ for every code, and AR is Arabic', () => {
    const en = messages('en').documents.reasons as Record<string, string>;
    const ar = messages('ar').documents.reasons as Record<string, string>;
    for (const code of REASON_CODES) {
      expect(ar[code], code).not.toBe(en[code]);
      expect(ar[code], code).toMatch(/[؀-ۿ]/);
    }
  });

  it('use the mobile app texts', () => {
    expect(messages('en').documents.reasons.DOC_UNREADABLE).toBe('Document unreadable');
    expect(messages('ar').documents.reasons.DOC_UNREADABLE).toBe('المستند غير مقروء');
    expect(messages('en').documents.reasons.OTHER).toBe('Other');
  });
});

describe('document labels', () => {
  it('cover every DocType and ApplicantDocType of the contract', () => {
    expect([...DOC_TYPES].sort()).toEqual(contractEnum('DocType').sort());
    expect([...APPLICANT_DOC_TYPES].sort()).toEqual(contractEnum('ApplicantDocType').sort());
  });

  it.each(['en', 'ar'] as const)('name every type and every document state in %s', (locale) => {
    const t = messages(locale).documents;
    for (const type of DOC_TYPES) expect((t.types as Record<string, string>)[type], type).toBeTruthy();
    for (const type of APPLICANT_DOC_TYPES) expect((t.descriptions as Record<string, string>)[type], type).toBeTruthy();
    for (const state of contractEnum('DocumentState')) expect((t.states as Record<string, string>)[state], state).toBeTruthy();
  });
});

describe('required documents per role (the API and the mobile app)', () => {
  it.each([
    ['seller', 'agent', [['photo_id', false], ['agent_licence', true], ['supporting', false]]],
    ['seller', 'aqarati_broker', [['photo_id', false], ['agent_licence', true], ['supporting', false]]],
    ['seller', 'owner', [['photo_id', false]]],
    ['professional', 'construction', [['cr_certificate', true], ['municipal_licence', true]]],
    ['professional', 'architecture', [['cr_certificate', true], ['municipal_licence', true]]],
    ['professional', 'interior_exterior', [['cr_certificate', true], ['municipal_licence', true]]],
    [
      'professional',
      'development',
      [['corporate_registration', false], ['cr_certificate', true], ['activity_licence', false], ['developer_licence', true]],
    ],
    ['provider', null, [['cr_certificate', true], ['municipal_licence', true]]],
  ] as const)('%s / %s', (role, subtype, expected) => {
    expect(requiredDocuments(role, subtype)?.map((doc) => [doc.type, doc.expiryTracked])).toEqual(expected);
  });

  it('has none for a buyer', () => {
    expect(requiredDocuments('buyer', null)).toBeNull();
  });
});

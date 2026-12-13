import { describe, expect, it } from 'vitest';
import { formatDate, localDigits, withoutContactDetails } from '../../src/features/professionals/text';

describe('withoutContactDetails', () => {
  it('hides emails, Omani and international phone numbers, in Latin and Arabic-Indic digits', () => {
    const out = withoutContactDetails('Mail sales@gulf.example, call +968 9123 4567, 0096891234567, 91234567 or ٩١٢٣ ٤٥٦٧, +971 50 123 4567.');
    expect(out).not.toMatch(/@|9123|4567|٩١٢٣|971|gulf/);
    expect(out).toContain('•••');
  });

  it('hides tel, mailto and WhatsApp links', () => {
    const out = withoutContactDetails('tel:+96891234567 mailto:a@b.co https://wa.me/96891234567 wa.me/96891234567');
    expect(out).not.toMatch(/tel:|mailto|wa\.me|9123|@/);
  });

  it('hides commercial registration and licence numbers written in the text', () => {
    expect(withoutContactDetails('CR number: 1234567, licence no. AB/123-45')).not.toMatch(/1234567|AB\/123/);
    expect(withoutContactDetails('رقم السجل التجاري: 1234567')).not.toContain('1234567');
  });

  it('leaves ordinary text, years and short numbers alone', () => {
    const text = 'Established in 2009. 120 villas, 3 offices and 4.5 stars.';
    expect(withoutContactDetails(text)).toBe(text);
  });
});

describe('withoutContactDetails: ordinary numbers stay, real contact shapes go', () => {
  it('keeps years, year ranges and counts', () => {
    for (const text of ['Serving Oman 2019-2024 with pride', 'Active 2005 2024', 'We built 2000 3000 homes', 'Founded 2009, 9 offices, 2500 clients']) {
      expect(withoutContactDetails(text)).toBe(text);
    }
  });

  it('keeps a year range even next to a phone word', () => {
    expect(withoutContactDetails('Call us about our 2019-2024 projects')).toBe('Call us about our 2019-2024 projects');
  });

  it('hides an 8-digit number only with a phone word before it or a country code', () => {
    expect(withoutContactDetails('Call 9123 4567 today')).not.toMatch(/9123|4567/);
    expect(withoutContactDetails('WhatsApp: 91234567')).not.toContain('91234567');
    expect(withoutContactDetails('Mobile 7123-4567')).not.toMatch(/7123|4567/);
    expect(withoutContactDetails('للتواصل اتصل ٩١٢٣ ٤٥٦٧')).not.toMatch(/٩١٢٣|٤٥٦٧/);
    expect(withoutContactDetails('جوال 91234567')).not.toContain('91234567');
    expect(withoutContactDetails('+968 9123 4567')).not.toMatch(/9123/);
    expect(withoutContactDetails('00968 91234567')).not.toContain('91234567');
    expect(withoutContactDetails('Order 91234567 shipped')).toBe('Order 91234567 shipped');
  });

  it('hides obfuscated emails', () => {
    for (const text of ['name (at) host (dot) com', 'name[at]host.com', 'sales [ at ] gulf [dot] example']) {
      expect(withoutContactDetails(text)).toBe('•••');
    }
  });

  it('hides labelled registration and licence numbers, and keeps a labelled year', () => {
    for (const text of ['license number: 12345678', 'CR no. 1234567', 'Licence 98-7654/AB', 'رقم السجل 1234567', 'رقم الترخيص: ١٢٣٤٥٦٧']) {
      expect(withoutContactDetails(text)).toContain('•••');
      expect(withoutContactDetails(text)).not.toMatch(/\d{4}|[٠-٩]{4}/);
    }
    expect(withoutContactDetails('Licence 2024')).toBe('Licence 2024');
  });
});

describe('withoutContactDetails: ordinary phrasings', () => {
  const masked = (text: string, ...gone: RegExp[]) => {
    const out = withoutContactDetails(text);
    expect(out, text).toContain('•••');
    for (const pattern of gone) expect(out, text).not.toMatch(pattern);
  };

  it('hides a number after a contact word, with a colon, a newline, a sentence break or odd grouping', () => {
    masked('Contact: 91234567', /91234567/);
    masked('contact 91234567', /91234567/);
    masked('reach us: 9123 4567', /9123|4567/);
    masked('Our number 91234567', /91234567/);
    masked('للتواصل: ٩١٢٣٤٥٦٧', /٩١٢٣٤٥٦٧/);
    masked('Phone\n91234567', /91234567/);
    masked('Call 9123 45 67', /9123|45 67/);
    masked('Call me. 91234567', /91234567/);
    masked('موبايل 71234567', /71234567/);
    masked('cell: 7123-4567', /7123|4567/);
  });

  it('hides emails written with the words at and dot', () => {
    masked('info at gulf dot com', /info|gulf/);
    masked('info AT gulf.com', /info|gulf/);
    masked('write to sales(at)gulf-builders(dot)om today', /sales|gulf/);
  });

  it('hides labelled registration, licence and tax numbers in their usual forms', () => {
    masked('License number: OM-LIC-123456', /123456/);
    masked('Our licence number is OM123456', /123456/);
    masked('Commercial registration number 1.234.567', /1\.234/);
    masked('Reg. No. 1234567', /1234567/);
    masked('VAT 1234567', /1234567/);
    masked('رقم السجل التجاري 1234567', /1234567/);
    masked('tax number: 12345678', /12345678/);
  });

  it('keeps ordinary prose and numbers', () => {
    for (const text of [
      'We are at the gulf dot',
      'Meet us at Gulf.',
      'Price 25000000 OMR, 2500000 in 2019',
      'Area 250 m2, 3 floors, built 2015',
      'Order 91234567 shipped',
      'Licence 2024',
      'Licence 2024-2025',
      'Handed over on 12/05/2024',
      'Call us about 2019 2024 projects',
      'Projects from 2000-2010 and 2011-2024',
    ]) {
      expect(withoutContactDetails(text), text).toBe(text);
    }
  });
});

describe('withoutContactDetails: more labels', () => {
  const hidden = (text: string, gone: RegExp) => {
    const out = withoutContactDetails(text);
    expect(out, text).toContain('•••');
    expect(out, text).not.toMatch(gone);
  };

  it('hides a number after other contact words', () => {
    for (const text of ['Mob: 91234567', 'M: 91234567', 'T: 24123456', 'Office: 24123456', 'Fax 24123456', 'Hotline 24123456', 'Direct line 91234567', 'Enquiries: 91234567', 'Enquiry 91234567', 'Inquiries 91234567', 'For booking 91234567', 'Ring 24123456', 'ring me on 91234567', 'Text 91234567', 'Message us 91234567', 'Whats app 91234567', 'Whatsapp 91234567']) {
      hidden(text, /\d{8}/);
    }
    for (const text of ['للاستفسار 91234567', 'للحجز 91234567', 'تلفون 24123456', 'ت: 91234567', 'استفسار 91234567', 'حجز 91234567']) hidden(text, /\d{8}/);
  });

  it('hides a number after other registration and licence labels', () => {
    for (const text of ['C.R. 1234567', 'Commercial record 1234567', 'Lic. No. 123456', 'Registered No: 1234567', 'سجل تجاري 1234567', 'رخصة رقم 123456', 'رقم القيد 1234567']) hidden(text, /\d{6}/);
  });

  it('hides an Omani number written with 968 and no plus, and keeps 968 as a size', () => {
    hidden('968 91234567', /91234567/);
    hidden('968 9123 4567', /9123|4567/);
    expect(withoutContactDetails('Plot of 968 sqm')).toBe('Plot of 968 sqm');
  });

  it('keeps names, single letters without a colon and short or year numbers', () => {
    for (const text of ['Registration 2024', 'Number 2 in Oman', 'Al Noor 2000', 'Tel Aviv Builders', 'Mobile Homes 2024', 'Item T 91234567 shipped', 'Team M 91234567', 'Licensed 2024', 'Spring 91234567']) {
      expect(withoutContactDetails(text), text).toBe(text);
    }
  });
});

describe('withoutContactDetails: bounded work', () => {
  const big = 100_000;
  const inputs: [string, string][] = [
    ['nines', '9'.repeat(big)],
    ['letters', 'a'.repeat(big)],
    ['arabic digits', '٩'.repeat(big)],
    ['zeros', '0'.repeat(big)],
    ['obfuscated email shapes', 'info (at) a.a.a...'.repeat(big / 18)],
    ['at signs', 'a@'.repeat(big / 2)],
    ['dots', 'a.'.repeat(big / 2)],
    ['one long token with a marker', `${'x'.repeat(big)} at a dot`],
  ];

  it.each(inputs)('finishes quickly on 100 kB of %s', (_name, text) => {
    const started = performance.now();
    const out = withoutContactDetails(text);
    expect(performance.now() - started).toBeLessThan(200);
    expect(out.length).toBeLessThanOrEqual(5001);
  });

  it('cuts long text at a word boundary with an ellipsis, and leaves short text alone', () => {
    const long = `${'word '.repeat(2000)}`;
    const out = withoutContactDetails(long);
    expect(out.length).toBeLessThanOrEqual(5001);
    expect(out.endsWith('…')).toBe(true);
    expect(out).toMatch(/word…$/);
    expect(withoutContactDetails('short text')).toBe('short text');
  });

  it('still hides contact data inside the part that is kept', () => {
    expect(withoutContactDetails(`Call 91234567 or mail a@b.co. ${'x '.repeat(5000)}`)).not.toMatch(/91234567|a@b\.co/);
  });
});

describe('localDigits', () => {
  it('writes digits in Arabic-Indic form for Arabic and leaves English alone', () => {
    expect(localDigits('08:00', 'ar')).toBe('٠٨:٠٠');
    expect(localDigits('08:00', 'en')).toBe('08:00');
  });
});

describe('formatDate', () => {
  it('writes a long date in Muscat time, with the digits of the page language', () => {
    expect(formatDate('2026-11-20T21:30:00Z', 'en')).toBe('November 21, 2026');
    expect(formatDate('2026-11-20T21:30:00Z', 'ar')).toMatch(/٢١/);
    expect(formatDate('2026-11-20T21:30:00Z', 'ar')).not.toMatch(/[0-9]/);
  });

  it('gives nothing for a value that is not a date', () => {
    expect(formatDate('yesterday', 'en')).toBe('');
  });
});

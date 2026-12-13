import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CONTACT, telHref, type AboutContact } from '../../src/features/about/contact';
import { DirectContact } from '../../src/features/about/DirectContact';

const LEAD = 'Or write to us directly:';
const render = (contact: AboutContact) => renderToStaticMarkup(createElement(DirectContact, { contact, lead: LEAD }));

describe('About Contact page direct contacts', () => {
  it('shows the lead, a mailto link and a tel link', () => {
    const html = render({ email: 'hello@example.com', phone: '+968 0000 0000' });
    expect(html).toContain(LEAD);
    expect(html).toContain('<a href="mailto:hello@example.com" dir="ltr">hello@example.com</a>');
    expect(html).toContain('<a href="tel:+96800000000" dir="ltr">+968 0000 0000</a>');
  });

  it('renders nothing at all when both values are empty', () => {
    expect(render({ email: '', phone: '' })).toBe('');
    expect(render({ email: '  ', phone: ' ' })).toBe('');
  });

  it('leaves out only the line whose value is empty', () => {
    const noPhone = render({ email: 'hello@example.com', phone: '' });
    expect(noPhone).toContain('mailto:hello@example.com');
    expect(noPhone).not.toContain('tel:');
    const noEmail = render({ email: '', phone: '+968 0000 0000' });
    expect(noEmail).toContain('tel:+96800000000');
    expect(noEmail).not.toContain('mailto:');
  });

  it('renders both configured CONTACT values from their one place', () => {
    expect(CONTACT.email).toMatch(/^\S+@\S+$/);
    expect(CONTACT.phone).toMatch(/^\+968 \d+$/);
    const html = render(CONTACT);
    expect(html).toContain(`href="mailto:${CONTACT.email}"`);
    expect(html).toContain(`href="${telHref(CONTACT.phone)}"`);
  });
});

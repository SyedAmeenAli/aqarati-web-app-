export type AboutContact = { readonly phone: string; readonly email: string };

/**
 * The support contacts of the About Contact page, as shown on the About site. This is the only place they are
 * written: the page (DirectContact) and its e2e test read them from here. An empty value hides its line, and both
 * empty hide the whole block.
 */
export const CONTACT: AboutContact = { phone: '+968 72388823', email: 'Talalscorpions@hotmail.com' };

/** The tel: link of a phone number as shown (spaces removed). */
export const telHref = (phone: string) => `tel:${phone.replaceAll(' ', '')}`;

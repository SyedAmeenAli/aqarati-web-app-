import { telHref, type AboutContact } from './contact';

/**
 * The Contact page's direct contacts as mailto and tel links. A line with an empty value is left out, and with
 * both empty nothing is rendered at all (not even the lead), so CONTACT in contact.ts can be emptied in one edit.
 */
export function DirectContact({ contact, lead }: { contact: AboutContact; lead: string }) {
  const email = contact.email.trim();
  const phone = contact.phone.trim();
  if (!email && !phone) return null;
  return (
    <div className="about-panel about-contact">
      <p>{lead}</p>
      {email ? (
        <p>
          <a href={`mailto:${email}`} dir="ltr">
            {email}
          </a>
        </p>
      ) : null}
      {phone ? (
        <p>
          <a href={telHref(phone)} dir="ltr">
            {phone}
          </a>
        </p>
      ) : null}
    </div>
  );
}

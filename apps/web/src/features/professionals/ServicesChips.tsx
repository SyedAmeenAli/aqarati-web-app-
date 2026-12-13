import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';

type Service = components['schemas']['ProfessionalService'];

/** The services a company offers, as chips in the API's order and the page's language; nothing when it has none. */
export function ServicesChips({ services, locale, title }: { services: readonly Service[]; locale: Locale; title: string }) {
  if (services.length === 0) return null;
  return (
    <section className="profile__section" aria-labelledby="services-title">
      <h2 id="services-title">{title}</h2>
      <ul className="service-area">
        {services.map((service) => (
          <li key={service.id}>
            {locale === 'ar' ? service.name_ar : service.name_en}
          </li>
        ))}
      </ul>
    </section>
  );
}

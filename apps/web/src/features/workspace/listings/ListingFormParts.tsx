import { Fragment } from 'react';
import { formatCount, formatPrice } from '../../../lib/format';
import type { Locale } from '../../../lib/locale';
import type { Messages } from '../../../lib/messages';
import { normaliseDigits } from '../../onboarding/digits';
import { fieldId } from '../../onboarding/Field';
import { parsePrice } from '../../properties/search';
import { placeName, type Governorate } from '../parts';
import { attributeFields, valuesOf, type Field, type ListingValues, type PropertyDetail, type Step } from './form';

// What the listing form says: the words of each field and its problems, the review of what will be sent, and the live
// version of a listing being changed. Text only: user text is never HTML.

type Texts = Messages['workspace']['listingForm'];
type Row = [label: string, value: string];

/** The words of the form's own rule on a field. */
export function problemText(t: Texts, field: Field): string {
  const p = t.problems;
  const words: Partial<Record<Field, string>> = {
    title: p.title,
    description: p.description,
    price: p.price,
    area_sqm: p.size,
    land_sqm: p.size,
    beds: p.rooms,
    baths: p.rooms,
    pin: p.pin,
    address_text: p.address,
    title_deed_number: p.deed,
    unit_ref: p.unit,
    documents: p.documents,
  };
  return words[field] ?? p.choose;
}

/** The fields in form order: the order of the summary, and the first one is where the focus goes. */
export const FIELD_ORDER: readonly Field[] = [
  'category',
  'listing_type',
  'property_type',
  'title',
  'description',
  'price',
  'area_sqm',
  'land_sqm',
  'beds',
  'baths',
  'governorate_id',
  'wilayat_id',
  'pin',
  'address_text',
  'title_deed_number',
  'unit_ref',
  'documents',
];

export function labelOf(t: Texts, field: Field): string {
  const f = t.fields;
  const labels: Partial<Record<Field, string>> = {
    category: t.category,
    listing_type: t.listingType,
    property_type: t.propertyType,
    title: f.title,
    description: f.description,
    price: f.price,
    area_sqm: f.area_sqm,
    land_sqm: f.land_sqm,
    beds: f.beds,
    baths: f.baths,
    governorate_id: f.governorate,
    wilayat_id: f.wilayat,
    pin: t.pin.heading,
    address_text: f.address,
    title_deed_number: f.title_deed_number,
    unit_ref: f.unit_ref,
  };
  return labels[field] ?? t.stages.documents;
}

export const DOCUMENTS_ID = 'listing-documents';

/** The element a summary link, or a step that cannot be left, moves the focus to. */
export function targetOf(field: Field): string {
  if (field === 'documents') return DOCUMENTS_ID;
  return fieldId(`listing.${field === 'pin' ? 'lat' : field === 'governorate_id' ? 'governorate' : field}`);
}

type RowsInput = { texts: Messages; locale: Locale; values: ListingValues; tree: readonly Governorate[]; documents: readonly string[]; editing: boolean };

/** The rows of one step, in the page language. */
function rowsOf(step: Step, { texts, locale, values, tree, documents, editing }: RowsInput): Row[] {
  const t = texts.workspace.listingForm;
  const none = t.review.none;
  const comma = locale === 'ar' ? '، ' : ', ';
  const named = (names: Record<string, string>, key: string) => (Object.hasOwn(names, key) ? names[key]! : none);
  const number = (typed: string) => {
    const plain = normaliseDigits(typed.trim());
    return /^\d+$/.test(plain) ? formatCount(Number(plain), locale) : none;
  };
  switch (step) {
    case 'type':
      return [
        [t.category, named(texts.listing.categories, values.category)],
        [t.listingType, named(texts.listing.purposes, values.listing_type)],
        [t.propertyType, named(texts.listing.types, values.property_type)],
      ];
    case 'details': {
      const price = parsePrice(values.price);
      return [
        [t.fields.title, values.title.trim() || none],
        [t.fields.description, values.description.trim() || none],
        [t.fields.price, price ? formatPrice(price, locale) : none],
        ...attributeFields(values.property_type).map(({ field }): Row => [t.fields[field], number(values[field])]),
      ];
    }
    case 'location': {
      const governorate = tree.find((item) => item.id === values.governorate_id);
      const wilayat = governorate?.wilayats.find((item) => item.id === values.wilayat_id);
      const area = wilayat?.areas.find((item) => item.id === values.area_id);
      const place = [area, wilayat, governorate].flatMap((part) => (part ? [placeName(part, locale)] : [])).join(comma);
      // The pin as one left-to-right run, so it reads the same in Arabic.
      const pin = values.lat && values.lng ? `⁦${values.lat}, ${values.lng}⁩` : none;
      return [[t.review.place, place || none], values.place_mode === 'address' ? [t.fields.address, values.address_text.trim() || none] : [t.pin.heading, pin]];
    }
    case 'deed':
      return [
        // Never shown again: only that it was typed, or that the listing keeps the one it has.
        [t.fields.title_deed_number, values.title_deed_number.trim() ? t.review.deedEntered : editing ? t.review.deedKept : none],
        [t.fields.unit_ref, values.unit_ref.trim() || none],
      ];
    case 'documents':
      return [[t.review.documents, documents.join(comma) || none]];
    default:
      return [];
  }
}

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="listing-manage__facts">
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd className="listing-form__value">
            <bdi>{value}</bdi>
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** What will be sent, by step, each with its Edit. */
export function Review({ steps, disabled, onEdit, ...input }: RowsInput & { steps: readonly Step[]; disabled: boolean; onEdit: (step: Step) => void }) {
  const t = input.texts.workspace.listingForm;
  return steps
    .filter((step) => step !== 'review')
    .map((step) => (
      <section key={step} className="listing-form__section" aria-labelledby={`review-${step}`}>
        <h3 id={`review-${step}`}>{t.stages[step]}</h3>
        <Rows rows={rowsOf(step, input)} />
        <div className="actions">
          <button type="button" className="button button--secondary" disabled={disabled} onClick={() => onEdit(step)}>
            {t.review.edit.replace('{section}', t.stages[step])}
          </button>
        </div>
      </section>
    ));
}

/** The version buyers see now: it stays until a reviewer approves the change. */
export function LiveValues({ texts, locale, detail }: { texts: Messages; locale: Locale; detail: PropertyDetail }) {
  const { governorate, wilayat, area } = detail.location;
  const tree: Governorate[] = [{ ...governorate, wilayats: [{ ...wilayat, areas: area ? [area] : [] }] }];
  const input = { texts, locale, values: valuesOf(detail), tree, documents: [], editing: true };
  return (
    <section className="listing-form__section" aria-labelledby="listing-live">
      <h2 id="listing-live">{texts.workspace.listingForm.edit.liveTitle}</h2>
      <Rows rows={(['type', 'details', 'location'] as const).flatMap((step) => rowsOf(step, input))} />
    </section>
  );
}

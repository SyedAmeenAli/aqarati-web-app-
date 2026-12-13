'use client';

import { useEffect, useState } from 'react';
import { call } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import { useSession } from '../../state/session';
import { Field, fieldId } from './Field';
import type { SignUpValues } from './rules';

type Governorate = components['schemas']['LocationGovernorate'];

const WILAYAT = 'organization.address.wilayat_id';
const AREA = 'organization.address.area_id';

/**
 * Governorate, wilayat, area and address line of a company (GET /reference/locations, public reference data in
 * both languages). Required for architecture firms; otherwise optional until one part is filled.
 */
export function AddressFields({
  values,
  errorText,
  required,
  disabled,
  onChange,
}: {
  values: SignUpValues;
  errorText: (key: string) => string | undefined;
  required: boolean;
  disabled: boolean;
  onChange: (name: keyof SignUpValues, value: string) => void;
}) {
  const { store, locale, texts } = useSession();
  const t = texts.onboarding.form;
  const [tree, setTree] = useState<Governorate[] | null | 'error'>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    if (!store.publicApi) return;
    call(store.publicApi.GET('/reference/locations')).then(
      ({ governorates }) => live && setTree(governorates),
      () => live && setTree('error'),
    );
    return () => {
      live = false;
    };
  }, [store, attempt]);

  const name = (place: { name_en: string; name_ar: string }) => (locale === 'ar' ? place.name_ar : place.name_en);
  const list = Array.isArray(tree) ? tree : [];
  const wilayats = list.find((governorate) => governorate.id === values.governorate_id)?.wilayats ?? [];
  const areas = wilayats.find((wilayat) => wilayat.id === values.wilayat_id)?.areas ?? [];
  const off = disabled || !Array.isArray(tree);
  const select = (id: string, label: string, value: string, options: { id: string; name_en: string; name_ar: string }[], change: (value: string) => void, error?: string, empty = t.choose) => (
    <Field name={id} label={label} error={error}>
      <select
        id={fieldId(id)}
        value={value}
        disabled={off}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId(id)}-error` : undefined}
        onChange={(event) => change(event.target.value)}
      >
        <option value="">{empty}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {name(option)}
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <fieldset className="fieldset">
      <legend>{required ? t.addressTitle : t.addressOptionalTitle}</legend>
      {tree === 'error' && (
        <p className="notice notice--error">
          {t.locationsError}{' '}
          <button
            type="button"
            className="button button--secondary"
            onClick={() => {
              setTree(null);
              setAttempt(attempt + 1);
            }}
          >
            {t.retry}
          </button>
        </p>
      )}
      {select('governorate', t.governorate, values.governorate_id, list, (id) => {
        onChange('governorate_id', id);
        onChange('wilayat_id', '');
        onChange('area_id', '');
      })}
      {select(WILAYAT, t.wilayat, values.wilayat_id, wilayats, (id) => {
        onChange('wilayat_id', id);
        onChange('area_id', '');
      }, errorText(WILAYAT))}
      {select(AREA, t.area, values.area_id, areas, (id) => onChange('area_id', id), errorText(AREA), t.areaNone)}
      <Field
        name="organization.address.address_line"
        label={t.addressLine}
        autoComplete="street-address"
        value={values.address_line}
        disabled={disabled}
        error={errorText('organization.address.address_line')}
        onChange={(event) => onChange('address_line', event.target.value)}
      />
    </fieldset>
  );
}

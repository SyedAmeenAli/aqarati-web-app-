import type { InputHTMLAttributes, ReactNode } from 'react';
import { Icon } from '../../components/shell/Icon';

/** The element id of a form field (its request path with dots as dashes). */
export const fieldId = (name: string) => `f-${name.replace(/\./g, '-')}`;

/** The app's icon set has no envelope: a plain line one, drawn like the others. */
function MailIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="m4.5 7.5 7.5 6 7.5-6" />
    </svg>
  );
}

/**
 * A labelled input with its hint and its error, linked by aria-describedby; aria-invalid while it has an error.
 * Errors are text from messages only, never from the server. With an icon the field is drawn as a single boxed row
 * (the label stays for screen readers and the placeholder repeats it); prefix and trailing sit inside that box.
 */
export function Field({
  name,
  label,
  hint,
  error,
  children,
  icon,
  prefix,
  trailing,
  ...input
}: { name: string; label: string; hint?: string; error?: string; children?: ReactNode; icon?: string; prefix?: string; trailing?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = fieldId(name);
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const control = children ?? <input id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={described} placeholder={icon ? label : undefined} {...input} />;
  return (
    <div className={icon ? 'field field--icon' : 'field'}>
      <label htmlFor={id}>{label}</label>
      {icon ? (
        <div className={error ? 'field__box field__box--error' : 'field__box'}>
          <span className="field__icon">{icon === 'mail' ? <MailIcon /> : <Icon name={icon} />}</span>
          {prefix && (
            <span className="field__prefix" dir="ltr">
              {prefix}
            </span>
          )}
          {control}
          {trailing}
        </div>
      ) : (
        control
      )}
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}

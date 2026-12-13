import { Icon } from '../../components/shell/Icon';
import type { Messages } from '../../lib/messages';
import { normaliseDigits } from './digits';

type Texts = Messages['onboarding']['form'];

/** Only the 8 digits of an Omani mobile number: either digit set, no spaces or signs, a pasted +968 / 00968 dropped. */
export function phoneDigits(value: string): string {
  const raw = normaliseDigits(value).trim();
  let digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+') || raw.startsWith('00') || digits.length >= 11) digits = digits.replace(/^(?:00)?968/, '');
  return digits.slice(0, 8);
}

/** What the phone field says while typing: how many digits, and that Omani mobiles start with 7 or 9. */
export function PhoneLive({ digits, t }: { digits: string; t: Texts }) {
  if (!digits) return null;
  const badStart = !/^[79]/.test(digits);
  const done = digits.length === 8 && !badStart;
  const text = badStart ? t.phoneStart : done ? t.phoneDone : t.phoneCount.replace('{count}', String(digits.length));
  return (
    <p className={`live-rule ${badStart ? 'live-rule--bad' : done ? 'live-rule--ok' : ''}`} role="status">
      <Icon name={badStart ? 'alert' : done ? 'check' : 'info'} />
      {text}
    </p>
  );
}

/** The password rules as a checklist that ticks while the visitor types, and whether the retype matches. */
export function PasswordLive({ password, t }: { password: string; t: Texts }) {
  const rules = [
    { ok: [...password].length >= 8, label: t.ruleLength },
    { ok: /[A-Z]/.test(password), label: t.ruleUpper },
    { ok: /[0-9]/.test(password), label: t.ruleNumber },
  ];
  const started = password.length > 0;
  return (
    <div className="live-rules" aria-live="polite">
      <p className="live-rules__title">{t.rulesTitle}</p>
      <ul>
        {rules.map((rule) => (
          <li key={rule.label} className={started ? (rule.ok ? 'live-rules__item live-rules__item--ok' : 'live-rules__item live-rules__item--bad') : 'live-rules__item'}>
            <Icon name={started && rule.ok ? 'check' : started ? 'close' : 'info'} />
            {rule.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RetypeLive({ password, retype, t }: { password: string; retype: string; t: Texts }) {
  if (!retype) return null;
  const same = password === retype;
  return (
    <p className={`live-rule ${same ? 'live-rule--ok' : 'live-rule--bad'}`} role="status">
      <Icon name={same ? 'check' : 'alert'} />
      {same ? t.ruleMatch : t.ruleMismatch}
    </p>
  );
}

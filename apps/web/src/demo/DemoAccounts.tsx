import { DEMO_PASSWORD, DEMO_USERS } from './backend';

/** DEMO BACKEND ONLY (DEMO_BACKEND=1): the demo accounts, shown under the sign-in form. Nothing renders otherwise. */
export function DemoAccounts() {
  if (process.env.DEMO_BACKEND !== '1') return null;
  return (
    <aside className="demo-accounts" aria-label="Demo accounts" dir="ltr" lang="en">
      <p className="demo-accounts__title">Demo accounts</p>
      <p className="demo-accounts__lead">This is a demo with synthetic data. Sign in with any of these, or create your own account.</p>
      <ul>
        {Object.values(DEMO_USERS).map((user) => (
          <li key={user.email}>
            <strong>{user.label}</strong>
            <code>{user.email}</code>
          </li>
        ))}
      </ul>
      <p className="demo-accounts__password">
        Password for all: <code>{DEMO_PASSWORD}</code>
      </p>
    </aside>
  );
}

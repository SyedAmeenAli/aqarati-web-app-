// Idle sign-out (decision P5-D13): a public setting read on the server at request time, like public-config.ts.

export interface IdleSettings {
  /** Minutes without input or visibility before a session without "keep me signed in" ends. */
  minutes: number;
  /** Outside production, a test may shorten (never lengthen) the period for the tab (src/state/idle.ts). */
  testHook: boolean;
}

export const DEFAULT_IDLE_MINUTES = 30;
const MAX_IDLE_MINUTES = 24 * 60;

type Env = Record<string, string | undefined>;

/** IDLE_SIGN_OUT_MINUTES: whole minutes, 1 to 1440; missing or not valid: 30 (a bad value is named, never shown). */
export function idleSettings(env: Env = process.env): IdleSettings {
  const value = env.IDLE_SIGN_OUT_MINUTES;
  let minutes = DEFAULT_IDLE_MINUTES;
  if (value !== undefined && value !== '') {
    const parsed = /^[0-9]{1,4}$/.test(value) ? Number(value) : NaN;
    if (parsed >= 1 && parsed <= MAX_IDLE_MINUTES) minutes = parsed;
    else console.warn(`web config: IDLE_SIGN_OUT_MINUTES is not valid; using ${DEFAULT_IDLE_MINUTES}`);
  }
  return { minutes, testHook: env.APP_ENV === 'development' || env.APP_ENV === 'dev' || env.APP_ENV === 'staging' };
}

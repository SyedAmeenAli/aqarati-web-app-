// Idle sign-out (architecture 125.1, decision P5-D13): a session kept only for this tab ("keep me signed in" off)
// ends after the configured minutes without input while the page is visible; a hidden tab counts as no input. A
// warning shows 60 s before. Kept per tab, as the session it guards.
import type { IdleSettings } from '../lib/idle-config';
import type { SessionState } from './guards';

export const IDLE_WARNING_MS = 60_000;

/** The sessionStorage key of the test hook (outside production only, shorten-only). */
export const IDLE_TEST_KEY = 'aqarati.idleTestSeconds';

export interface IdleTimerOptions {
  limitMs: number;
  warningMs?: number;
  /** The warning shows; deadline: when the session ends (epoch ms). */
  onWarning(deadline: number): void;
  /** Input after the warning: the warning goes. */
  onActive(): void;
  onIdle(): void;
}

/** The timer itself: no DOM, so the rules are tested alone. The caller feeds it input and visibility. */
export class IdleTimer {
  private last = 0;
  private visible = true;
  private warned = false;
  private running = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: IdleTimerOptions) {}

  private get warningMs() {
    return this.options.warningMs ?? IDLE_WARNING_MS;
  }

  start(): void {
    this.running = true;
    this.last = Date.now();
    this.warned = false;
    this.schedule();
  }

  stop(): void {
    this.running = false;
    clearTimeout(this.timer);
  }

  /** Any input (key, pointer, wheel, touch, scroll). Ignored while the page is hidden. */
  input(): void {
    if (!this.running || !this.visible) return;
    this.activity();
  }

  /** Hidden: no input from now on. Visible again: the end is checked at once (hidden tabs' timers may be held back). */
  visibilityChanged(visible: boolean): void {
    this.visible = visible;
    if (!this.running || !visible) return;
    if (!this.check()) this.activity();
  }

  private activity(): void {
    this.last = Date.now();
    if (this.warned) {
      this.warned = false;
      this.options.onActive();
    }
    this.schedule();
  }

  /** true when the session ended. */
  private check(): boolean {
    const { limitMs } = this.options;
    const elapsed = Date.now() - this.last;
    if (elapsed >= limitMs) {
      this.stop();
      this.options.onIdle();
      return true;
    }
    if (elapsed >= limitMs - this.warningMs && !this.warned) {
      this.warned = true;
      this.options.onWarning(this.last + limitMs);
    }
    return false;
  }

  private schedule(): void {
    clearTimeout(this.timer);
    if (!this.running) return;
    const { limitMs } = this.options;
    const elapsed = Date.now() - this.last;
    const next = elapsed < limitMs - this.warningMs ? limitMs - this.warningMs - elapsed : limitMs - elapsed;
    this.timer = setTimeout(() => {
      if (this.running && !this.check()) this.schedule();
    }, Math.max(0, next));
  }
}

/** Only a signed-in session kept for this tab. */
export function idleApplies(state: SessionState, keepSignedIn: boolean): boolean {
  return state.status === 'signedIn' && !keepSignedIn;
}

/** The period in ms; the test hook (whole seconds) may only shorten it, and only where it is allowed. */
export function idleLimitMs(settings: IdleSettings, testSeconds: string | null): number {
  const limit = settings.minutes * 60_000;
  if (!settings.testHook || !testSeconds || !/^[0-9]{1,6}$/.test(testSeconds)) return limit;
  const seconds = Number(testSeconds);
  return seconds > 0 ? Math.min(limit, seconds * 1000) : limit;
}

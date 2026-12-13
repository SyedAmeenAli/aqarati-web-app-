import { newIdempotencyKey } from '../../api/client';

/**
 * One Idempotency-Key per user intent (architecture 125.2), as the app's listing actions: a confirmed action gets a
 * key; when its outcome is unknown (no answer, or the same action still running) the key is kept, so trying again
 * is the same action and is never done twice; once the API has answered, or the user chooses something else, the
 * next attempt is a new intent with a new key. Held in memory only.
 */
export class IntentKeys {
  private intent: string | null = null;
  private key: string | null = null;

  constructor(private readonly create: () => string = newIdempotencyKey) {}

  /** The key of this intent: the kept one when it is the same intent, else a new one. */
  keyFor(intent: string): string {
    if (this.intent !== intent || this.key === null) {
      this.intent = intent;
      this.key = this.create();
    }
    return this.key;
  }

  /** After an attempt: keep the key only while the outcome is unknown. */
  settle({ keep }: { keep: boolean }): void {
    if (!keep) this.intent = this.key = null;
  }
}

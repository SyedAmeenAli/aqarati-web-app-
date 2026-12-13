import { describe, expect, it } from 'vitest';
import { IntentKeys } from '../../src/features/workspace/intent';

const counter = () => {
  let n = 0;
  return () => `key-${++n}`;
};

describe('IntentKeys: one Idempotency-Key per user intent', () => {
  it('a retry of the same intent whose outcome is unknown sends the same key', () => {
    const keys = new IntentKeys(counter());
    const first = keys.keyFor('renew');
    keys.settle({ keep: true });
    expect(keys.keyFor('renew')).toBe(first);
  });

  it('after an answer the next attempt is a new intent with a new key', () => {
    const keys = new IntentKeys(counter());
    const first = keys.keyFor('renew');
    keys.settle({ keep: false });
    expect(keys.keyFor('renew')).not.toBe(first);
  });

  it('choosing something else drops the kept key', () => {
    const keys = new IntentKeys(counter());
    const first = keys.keyFor('status:sold:3');
    keys.settle({ keep: true });
    const other = keys.keyFor('status:withdrawn:3');
    expect(other).not.toBe(first);
    keys.settle({ keep: true });
    expect(keys.keyFor('status:sold:3')).not.toBe(first);
  });

  it('uses a UUID by default', () => {
    expect(new IntentKeys().keyFor('x')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });
});

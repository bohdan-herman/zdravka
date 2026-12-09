import { describe, expect, it } from 'vitest';
import { DEMO_FAILURE_COPY, demoFailureOf } from './demo-api.ts';

describe('landing demo panel (B4)', () => {
  it('maps server answers to the designed states', () => {
    expect(demoFailureOf(403, 'turnstile_failed')).toBe('turnstile');
    expect(demoFailureOf(429, 'demo_cap_reached')).toBe('cap');
    expect(demoFailureOf(429, 'rate_limited')).toBe('cap');
    expect(demoFailureOf(503, 'unavailable')).toBe('server');
    expect(DEMO_FAILURE_COPY.cap).toContain('Ukázek je dnes moc');
  });
});

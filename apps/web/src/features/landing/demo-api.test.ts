import { describe, expect, it } from 'vitest';
import { DEMO_FAILURE_COPY, demoFailureOf } from './demo-api.ts';

describe('landing demo panel (B4)', () => {
  it('maps server answers to the designed states', () => {
    expect(demoFailureOf(403, 'turnstile_failed')).toBe('turnstile');
    expect(demoFailureOf(429, 'demo_cap_reached')).toBe('cap');
    expect(demoFailureOf(429, 'rate_limited')).toBe('cap');
    expect(demoFailureOf(503, 'unavailable')).toBe('off');
    expect(demoFailureOf(500, 'internal')).toBe('server');
    expect(demoFailureOf(429, 'quota_exceeded')).toBe('quota');
    expect(DEMO_FAILURE_COPY.cap).toContain('Ukázek je dnes moc');
    expect(DEMO_FAILURE_COPY.quota).toBe('Ukázek z této sítě je dnes moc. Zkuste to zítra.');
    expect(DEMO_FAILURE_COPY.off).toContain('vypnutá');
  });
});

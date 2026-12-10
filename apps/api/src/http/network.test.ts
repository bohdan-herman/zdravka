import { describe, expect, it } from 'vitest';
import { networkOf } from './network.ts';

describe('networkOf (N-4)', () => {
  it('keeps an IPv4 address as it is', () => {
    expect(networkOf('192.0.2.17')).toBe('192.0.2.17');
  });

  it('reduces any IPv6 address of one /64 to the same prefix', () => {
    const prefix = '2001:db8:1:2::/64';
    expect(networkOf('2001:db8:1:2::1')).toBe(prefix);
    expect(networkOf('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe(prefix);
    expect(networkOf('2001:0DB8:0001:0002:0000:0000:0000:0042')).toBe(prefix);
    expect(networkOf('2001:db8:1:3::1')).toBe('2001:db8:1:3::/64');
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(networkOf('::1')).toBe('0:0:0:0::/64');
  });

  it('treats an IPv4-mapped IPv6 address as the IPv4 address', () => {
    expect(networkOf('::ffff:192.0.2.17')).toBe('192.0.2.17');
    expect(networkOf('::ffff:c000:211')).toBe('192.0.2.17');
  });

  it('returns anything unparsable unchanged', () => {
    expect(networkOf('no-client-ip')).toBe('no-client-ip');
    expect(networkOf('fe80::1%eth0')).toBe('fe80::1%eth0');
    expect(networkOf('1:2:3')).toBe('1:2:3');
  });
});

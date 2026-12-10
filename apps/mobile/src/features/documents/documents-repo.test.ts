import { createHash } from 'node:crypto';
import { describe, expect, it, jest } from '@jest/globals';
import { ApiRequestError, NetworkError } from '../../api/client';
import { classifyUploadFailure, matchesSha256 } from './documents-repo';

jest.mock('expo-crypto', () => {
  const { createHash: hash } = jest.requireActual<{ createHash: typeof createHash }>('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digest: async (_algorithm: string, data: Uint8Array) => {
      const out = hash('sha256').update(data).digest();
      return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    },
  };
});
jest.mock('../../api/staff', () => ({ staffApi: {} }));

const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const hex = createHash('sha256').update(bytes).digest('hex');

// Security review L-13: a downloaded document is stored only when it hashes to the synced SHA-256.
describe('document integrity', () => {
  it('accepts bytes with the recorded hash, in either case', async () => {
    await expect(matchesSha256(bytes, hex)).resolves.toBe(true);
    await expect(matchesSha256(bytes, hex.toUpperCase())).resolves.toBe(true);
  });

  it('refuses tampered or truncated bytes', async () => {
    await expect(matchesSha256(new Uint8Array([0xff, 0xd8, 0xff, 0xe1]), hex)).resolves.toBe(false);
    await expect(matchesSha256(bytes.slice(0, 2), hex)).resolves.toBe(false);
  });
});

// Security review M-1: the camp's document limit is final and named on the card.
describe('upload failures', () => {
  it('marks the document limit as over_limit', () => {
    expect(classifyUploadFailure(new ApiRequestError(409, 'too_many_documents'))).toBe('over_limit');
  });

  it('rejects other client errors for good, retries the rest later', () => {
    expect(classifyUploadFailure(new ApiRequestError(400, 'validation_failed'))).toBe('rejected');
    expect(classifyUploadFailure(new ApiRequestError(401))).toBe('stop');
    expect(classifyUploadFailure(new ApiRequestError(429))).toBe('stop');
    expect(classifyUploadFailure(new ApiRequestError(503))).toBe('stop');
    expect(classifyUploadFailure(new NetworkError())).toBe('stop');
  });
});

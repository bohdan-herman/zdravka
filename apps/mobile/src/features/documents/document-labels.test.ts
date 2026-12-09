import { describe, expect, it } from '@jest/globals';
import { documentState } from './document-labels';
import { dataUri, formatBytes, toHex } from './bytes';

describe('documents segment (A8)', () => {
  it('names where a document is', () => {
    expect(documentState({ status: 'pending_upload' }, true)).toBe('čeká na nahrání');
    expect(documentState({ status: 'stored' }, true)).toBe('v telefonu');
    expect(documentState({ status: 'stored' }, false)).toBe('jen online');
    expect(documentState({ status: 'over_limit' }, true)).toBe(
      'Další dokument už se k tomuto táboru nevejde.',
    );
  });

  it('encodes bytes for the viewer and counts storage', () => {
    expect(toHex(new Uint8Array([0, 255]))).toBe('00ff');
    expect(dataUri(new Uint8Array([0xff, 0xd8]), 'image/jpeg')).toBe('data:image/jpeg;base64,/9g=');
    expect(formatBytes(600 * 1024)).toBe('600 kB');
    expect(formatBytes(42 * 1024 * 1024)).toBe('42,0 MB');
  });
});

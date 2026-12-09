import { describe, expect, it } from 'vitest';
import { documentStatus, fileProblem, fileProblemText, reviewStatus } from './uploads.ts';

describe('parent uploads (03 § File capture)', () => {
  it('accepts photos of any size (they are compressed) and PDFs up to 8 MB', () => {
    expect(fileProblem({ type: 'image/heic', size: 20e6 })).toBeNull();
    expect(fileProblem({ type: 'application/pdf', size: 1e6 })).toBeNull();
    const big = fileProblem({ type: 'application/pdf', size: 14 * 1024 * 1024 });
    expect(big).toEqual({ kind: 'too_big', megabytes: 14 });
    expect(fileProblemText(big ?? { kind: 'wrong_type' })).toContain('14 MB');
    expect(fileProblem({ type: 'text/html', size: 10 })).toEqual({ kind: 'wrong_type' });
  });

  it('says per document whether it reached the medic (MJ-1)', () => {
    expect(documentStatus('failed')).toBe('Nenahráno');
    expect(reviewStatus('stored')).toBe('Nahráno');
    expect(reviewStatus('failed')).toBe('Nenahráno — zkuste znovu');
    expect(reviewStatus('uploading')).toBe('Nahrává se…');
  });
});

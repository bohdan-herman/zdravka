import { MAX_UPLOAD_BYTES, UploadContentType } from '@zdravka/contracts';

export type FileProblem = { kind: 'too_big'; megabytes: number } | { kind: 'wrong_type' };

/** Checked before compression; the server checks again with magic bytes (T-25). */
export function fileProblem(file: { size: number; type: string }): FileProblem | null {
  const type = UploadContentType.safeParse(file.type);
  if (!type.success && !file.type.startsWith('image/')) return { kind: 'wrong_type' };
  // Photos are compressed first; only a PDF must already fit.
  if (file.type === 'application/pdf' && file.size > MAX_UPLOAD_BYTES) {
    return { kind: 'too_big', megabytes: Math.ceil(file.size / 1024 / 1024) };
  }
  return null;
}

export function fileProblemText(problem: FileProblem): string {
  return problem.kind === 'too_big'
    ? `Soubor má ${problem.megabytes} MB, víc než 8 MB. Vyfoťte ho znovu, nebo vyberte menší.`
    : 'Tento typ souboru neumíme. Pošlete fotku (JPEG, PNG) nebo PDF.';
}

export function compressedTooBig(blob: Blob): FileProblem | null {
  return blob.size > MAX_UPLOAD_BYTES
    ? { kind: 'too_big', megabytes: Math.ceil(blob.size / 1024 / 1024) }
    : null;
}

type UploadStatus = 'compressing' | 'uploading' | 'stored' | 'failed';

/** The row status on step 4. */
export function documentStatus(status: UploadStatus): string {
  switch (status) {
    case 'compressing':
      return 'Zmenšuji…';
    case 'uploading':
      return 'Nahrávám…';
    case 'stored':
      return 'Nahráno';
    case 'failed':
      return 'Nenahráno';
  }
}

/** *Kontrola* says per document whether the medic will get it (MJ-1). */
export function reviewStatus(status: UploadStatus): string {
  return status === 'stored' ? 'Nahráno' : status === 'failed' ? 'Nenahráno — zkuste znovu' : 'Nahrává se…';
}

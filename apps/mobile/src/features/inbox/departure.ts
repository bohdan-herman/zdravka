import type { DeclarationStatus } from '@zdravka/domain';

export type BoardRow = {
  child: {
    id: string;
    firstName: string;
    lastName: string;
    groupName: string | null;
    guardianPhone: string | null;
  };
  status: DeclarationStatus;
  declarationDate: string | null;
};

/** Board search (A12 header search when > 20 rows): diacritics-insensitive, by name or group. */
export function searchBoard<R extends BoardRow>(rows: readonly R[], query: string): R[] {
  const fold = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  const needle = fold(query.trim());
  if (needle === '') return [...rows];
  return rows.filter((row) =>
    fold(`${row.child.firstName} ${row.child.lastName} ${row.child.groupName ?? ''}`).includes(needle),
  );
}

/** `tel:` link for *Zavolat*; null when the child has no guardian phone (*Telefon chybí*). */
export function callUrl(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  return digits.length >= 9 ? `tel:${digits}` : null;
}

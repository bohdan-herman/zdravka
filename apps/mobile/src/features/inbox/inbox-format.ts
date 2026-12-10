import { formatClock, formatIsoDate, formatWeekdayDate } from '../../ui/format';
import type { InboxItem } from './inbox';

export const STATE_WORD = { accepted: 'Převzato', dismissed: 'Bez změn', flagged: 'Označeno' } as const;

/** *Lenka Šťastná, 7:36* — who signed and when, without a gendered verb (01 Voice, mi-M16). */
export function signatureValue(signer: string, submittedAt: string, timeZone: string): string {
  return `${signer}, ${formatClock(submittedAt, timeZone)}`;
}

/** The row's summary line (03 § Inbox row): the status word first. */
export function itemSummary(item: InboxItem, timeZone: string): string {
  const parts: string[] = [];
  if (item.state !== 'unread') parts.push(STATE_WORD[item.state]);
  if (item.declaration) {
    if (item.declaration.check === 'valid') {
      parts.push(`✓ Platné · podpis: ${signatureValue(item.declaration.signer, item.submittedAt, timeZone)}`);
    } else if (item.declaration.check === 'too_early') {
      parts.push(`⚠ Příliš brzy · podepsáno už ${formatWeekdayDate(item.declaration.date)}`);
    } else {
      parts.push(`⚠ Po odjezdu · ${formatIsoDate(item.declaration.date)}`);
    }
  }
  if (item.replacesAt) parts.push(`nahrazuje ${formatClock(item.replacesAt, timeZone)}`);
  return parts.join(' · ');
}

export function itemLabel(item: InboxItem, kind: string, timeZone: string): string {
  return [
    item.state === 'unread' ? 'nepřečteno' : null,
    item.childName,
    kind,
    item.groupName,
    formatClock(item.submittedAt, timeZone),
    itemSummary(item, timeZone),
  ]
    .filter(Boolean)
    .join(', ');
}

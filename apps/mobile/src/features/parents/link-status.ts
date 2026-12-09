import { formatIsoDate } from '../../ui/format';

export type LinkStatusInput = {
  link: {
    createdAt: string;
    lastUsedAt: string | null;
    revokedAt: string | null;
    expiresAt: string;
    reportLockedAt?: string | null;
  } | null;
  questionnaireAt: string | null;
  declarationAt: string | null;
};

const day = (instant: string) => formatIsoDate(instant.slice(0, 10));

/** A10 status line: *Odesláno 8. 7. · otevřeno 9. 7. · dotazník vyplněn*. */
export function linkStatus(
  { link, questionnaireAt, declarationAt }: LinkStatusInput,
  now = new Date(),
): string {
  if (!link || link.revokedAt !== null) return 'Odkaz zatím nemá.';
  if (link.expiresAt <= now.toISOString()) return 'Platnost odkazu skončila.';
  return [
    `Vytvořeno ${day(link.createdAt)}`,
    link.lastUsedAt ? `otevřeno ${day(link.lastUsedAt)}` : 'zatím neotevřeno',
    questionnaireAt ? 'dotazník vyplněn' : null,
    declarationAt ? 'prohlášení podepsáno' : null,
    link.reportLockedAt ? 'zpráva zamčená' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** H-2: five wrong birth dates locked the family report behind this link; only a new link opens it. */
export const REPORT_LOCKED_NOTE =
  'Rodič pětkrát zadal špatné datum narození, zpráva je pro tento odkaz zamčená. Pošlete mu nový odkaz.';

/** The prefilled Czech share message; the link is for this one child only. */
export function shareMessage(firstName: string, campName: string, url: string): string {
  return `Dobrý den, posíláme odkaz na zdravotní dotazník a prohlášení o bezinfekčnosti pro ${firstName} (${campName}). Odkaz je jen pro vaše dítě, nepřeposílejte ho prosím: ${url}`;
}

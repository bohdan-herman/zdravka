import { ApiRequestError, NetworkError } from '../api/client';

/** The server's daily limits per user and network (security review M-2). */
export const QUOTA_TEXT = {
  camp: 'Dnes jste založili příliš mnoho táborů. Zkuste to zítra.',
  demo: 'Ukázek je dnes moc. Zkuste to zítra.',
} as const;

/**
 * Plain-Czech cause and next step for a failed online action (03 § Error
 * states: never *Něco se pokazilo* alone). Domain codes get their own text
 * where the screen handles them.
 */
export function describeError(error: unknown, quota?: keyof typeof QUOTA_TEXT): string {
  if (error instanceof NetworkError)
    return 'Telefon je offline nebo server neodpovídá. Zkuste to znovu, až bude signál.';
  if (error instanceof ApiRequestError) {
    if (error.code === 'quota_exceeded') return QUOTA_TEXT[quota ?? 'camp'];
    if (error.code === 'demo_cap_reached')
      return 'Ukázek je dnes moc. Zkuste to zítra, nebo si pusťte video na webu.';
    if (error.status === 429) return 'Příliš mnoho pokusů za krátkou dobu. Zkuste to za minutu.';
    if (error.status === 401)
      return 'Přihlášení tohoto telefonu vypršelo. Požádejte zdravotníka o novou pozvánku.';
    if (error.status === 403) return 'K tomu tento telefon nemá oprávnění.';
    if (error.status >= 500) return 'Server teď nefunguje. Zkuste to za chvíli znovu.';
  }
  return 'Akce se nepovedla. Zkuste to znovu.';
}

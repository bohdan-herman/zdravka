export const DOCUMENT_KIND_LABEL: Record<string, string> = {
  health_certificate: 'Posudek o zdravotní způsobilosti',
  insurance_card: 'Kartička pojištěnce',
  prescription: 'Recept',
  declaration_signature: 'Podpis prohlášení',
  other: 'Jiné',
};

export const CAPTURE_KINDS = [
  { value: 'health_certificate', label: 'Posudek' },
  { value: 'insurance_card', label: 'Kartička pojištěnce' },
  { value: 'prescription', label: 'Recept' },
  { value: 'other', label: 'Jiné' },
] as const;

/** A8 Dokumenty status: *čeká na nahrání* / *v telefonu* / *jen online*. */
export function documentState(doc: { status: string }, onDevice: boolean): string {
  if (doc.status === 'pending_upload') return onDevice ? 'čeká na nahrání' : 'nahrává rodič';
  if (doc.status === 'rejected') return 'server soubor odmítl';
  if (doc.status === 'over_limit') return 'Další dokument už se k tomuto táboru nevejde.';
  return onDevice ? 'v telefonu' : 'jen online';
}

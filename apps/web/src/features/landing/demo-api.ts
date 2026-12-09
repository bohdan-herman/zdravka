import { DemoParentLinkResponse } from '@zdravka/contracts';
import { readError } from '../api-error.ts';

/** B4 demo panel states after the button (idle and verifying live in the widget). */
export type DemoFailure = 'turnstile' | 'cap' | 'quota' | 'off' | 'offline' | 'server';

export const DEMO_FAILURE_COPY: Record<DemoFailure, string> = {
  turnstile: 'Ověření se nepovedlo. Zkuste to znovu.',
  cap: 'Ukázek je dnes moc. Zkuste to zítra, nebo si pusťte video.',
  // M-2: the per-network daily limit (hashed IP), not the global cap.
  quota: 'Ukázek z této sítě je dnes moc. Zkuste to zítra.',
  // 04 § B4 *switched off*: retrying cannot help, so no retry (mi-W14).
  off: 'Ukázka formuláře je teď vypnutá. Pusťte si video, nebo si stáhněte aplikaci pro Android.',
  offline: 'Jste offline.',
  server: 'Ukázku se nepodařilo připravit. Zkuste to za chvíli.',
};

export class DemoError extends Error {
  override readonly name = 'DemoError';
  constructor(readonly failure: DemoFailure) {
    super(failure);
  }
}

export function demoFailureOf(status: number, code: string | null): DemoFailure {
  if (status === 503 && code === 'unavailable') return 'off';
  if (status >= 500) return 'server';
  if (code === 'turnstile_failed') return 'turnstile';
  if (code === 'quota_exceeded') return 'quota';
  if (code === 'demo_cap_reached' || status === 429) return 'cap';
  return 'server';
}

/** `POST /api/v1/public/demo-parent-link` → the `/f#t=…` URL of a fictional child. */
export async function createDemoParentLink(turnstileToken: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/v1/public/demo-parent-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turnstileToken }),
      cache: 'no-store',
    });
  } catch {
    throw new DemoError('offline');
  }
  if (!response.ok) {
    const { code } = await readError(response);
    throw new DemoError(demoFailureOf(response.status, code));
  }
  const parsed = DemoParentLinkResponse.safeParse(await response.json());
  if (!parsed.success) throw new DemoError('server');
  // Only our own form: never navigate to whatever a response names.
  const url = new URL(parsed.data.url);
  if (url.origin !== window.location.origin || url.pathname !== '/f') throw new DemoError('server');
  return url.toString();
}

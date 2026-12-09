import { ApiErrorBody, DemoParentLinkResponse } from '@zdravka/contracts';

/** B4 demo panel states after the button (idle and verifying live in the widget). */
export type DemoFailure = 'turnstile' | 'cap' | 'offline' | 'server';

export const DEMO_FAILURE_COPY: Record<DemoFailure, string> = {
  turnstile: 'Ověření se nepovedlo. Zkuste to znovu.',
  cap: 'Ukázek je dnes moc. Zkuste to zítra, nebo si pusťte video.',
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
  if (code === 'turnstile_failed') return 'turnstile';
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
    const body = ApiErrorBody.safeParse(await response.json().catch(() => null));
    throw new DemoError(demoFailureOf(response.status, body.success ? body.data.error.code : null));
  }
  const parsed = DemoParentLinkResponse.safeParse(await response.json());
  if (!parsed.success) throw new DemoError('server');
  // Only our own form: never navigate to whatever a response names.
  const url = new URL(parsed.data.url);
  if (url.origin !== window.location.origin || url.pathname !== '/f') throw new DemoError('server');
  return url.toString();
}

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import type { ParentContextResponse } from '@zdravka/contracts';

/** M5.7 — `/f` on a phone: questionnaire, declaration, failure states, axe, headers. */

const TOKEN = 'e2eTokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function context(overrides: Partial<ParentContextResponse> = {}): ParentContextResponse {
  return {
    child: { firstName: 'Tomáš' },
    camp: {
      name: 'Bobří řeka 2026',
      startsOn: '2026-07-12',
      endsOn: '2026-07-25',
      timezone: 'Europe/Prague',
      isDemo: true,
    },
    today: '2026-07-01',
    submitted: { questionnaire: null, declaration: null, declarationSigner: null },
    open: { questionnaire: true, declaration: false, report: false },
    ...overrides,
  };
}

async function mockParentApi(page: Page, ctx: ParentContextResponse, submissions: unknown[] = []) {
  await page.route('**/api/v1/parent/context', (route) => route.fulfill({ json: ctx }));
  await page.route('**/api/v1/parent/documents', async (route: Route) => {
    const body = route.request().postDataJSON() as { clientDocumentId: string };
    await route.fulfill({
      status: 201,
      json: { documentId: body.clientDocumentId, uploadPath: `/api/v1/files/${body.clientDocumentId}` },
    });
  });
  await page.route('**/api/v1/files/*', (route) =>
    route.fulfill({ json: { documentId: route.request().url().split('/').pop(), status: 'stored' } }),
  );
  await page.route('**/api/v1/parent/submissions', async (route) => {
    submissions.push(route.request().postDataJSON());
    expect(route.request().headers()['authorization']).toBe(`ParentLink ${TOKEN}`);
    await route.fulfill({
      status: 201,
      json: { id: '0193a000-0000-7000-8000-0000000000aa', submittedAt: '2026-07-01T12:00:00.000Z' },
    });
  });
}

const open = (page: Page) => page.goto(`/f#t=${TOKEN}`);

test('the questionnaire goes through five steps, autosaves and submits', async ({ page }) => {
  const submissions: unknown[] = [];
  await mockParentApi(page, context(), submissions);
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jak se vám ozveme?');
  await expect(page.getByText('Ukázková data · nejde o právní ani zdravotní radu')).toBeVisible();

  await page.getByRole('button', { name: 'Pokračovat' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Zkontrolujte 2 údaje' })).toBeFocused();

  await page.getByLabel('Vaše jméno a příjmení').fill('Petra Nováková');
  await page.getByLabel('Telefon').fill('777 123 456');
  await expect(page.getByText(/Uloženo v telefonu/)).toBeVisible();
  await page.getByLabel('Telefon').press('Enter');

  await page.getByLabel('Zdravotní pojišťovna').selectOption('111');
  await page.getByRole('button', { name: 'Pokračovat' }).click();

  await page.getByLabel('Tomáš nebere žádné léky').check();
  await page.getByRole('button', { name: 'Pokračovat' }).click();
  await page.getByRole('button', { name: 'Pokračovat' }).click();

  // A reload keeps the answers (24 h localStorage draft).
  await page.reload();
  await expect(page.getByText('Pokračujete tam, kde jste skončili (krok 5).')).toBeVisible();
  await expect(page.getByText('Petra Nováková')).toBeVisible();

  await page.getByRole('button', { name: 'Odeslat' }).click();
  await expect(page.getByRole('heading', { name: 'Hotovo, dotazník dorazil zdravotníkovi.' })).toBeVisible();
  expect(submissions).toHaveLength(1);
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('zdravka:'))),
  ).toEqual([]);
});

test('a revoked link shows nothing about the child', async ({ page }) => {
  await page.route('**/api/v1/parent/context', (route) =>
    route.fulfill({ status: 401, json: { error: { code: 'unauthorized', message: 'x', requestId: 'r' } } }),
  );
  await open(page);
  await expect(page.getByText('Tento odkaz už neplatí. Požádejte zdravotníka tábora o nový.')).toBeVisible();
  await expect(page.getByText('Tomáš')).toHaveCount(0);
});

test('the declaration is refused before the day before departure', async ({ page }) => {
  await mockParentApi(page, context({ open: { questionnaire: true, declaration: false, report: false } }));
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jak se vám ozveme?');
});

test('the declaration can be signed with the typed alternative', async ({ page }) => {
  const submissions: { payload?: { signature?: unknown; declarationDate?: string } }[] = [];
  await mockParentApi(
    page,
    context({ today: '2026-07-12', open: { questionnaire: true, declaration: true, report: false } }),
    submissions,
  );
  await open(page);
  await page.getByRole('button', { name: 'Prohlášení o bezinfekčnosti' }).click();
  await expect(page.getByText('Dnes je den odjezdu — prohlášení platí.')).toBeVisible();
  await page.getByRole('button', { name: 'Podepsat a odeslat' }).click();
  await expect(page.getByText('Zbývá zaškrtnout 3 prohlášení.').first()).toBeVisible();

  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page.getByLabel('Vaše jméno a příjmení').fill('Petra Nováková');
  await page.getByRole('button', { name: 'Nemůžu se podepsat prstem' }).click();
  await page.getByRole('button', { name: 'Podepsat a odeslat' }).click();
  await expect(
    page.getByRole('heading', { name: 'Hotovo, prohlášení dorazilo zdravotníkovi.' }),
  ).toBeVisible();
  expect(submissions[0]?.payload).toMatchObject({
    declarationDate: '2026-07-12',
    signature: { method: 'typed' },
  });
});

test('the form has no axe violations', async ({ page }) => {
  await mockParentApi(page, context());
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('/f is served with the security headers', async ({ request }) => {
  const response = await request.get('/f');
  const headers = response.headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['content-security-policy']).toContain("script-src 'self'");
  expect(headers['strict-transport-security']).toContain('max-age=');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
});

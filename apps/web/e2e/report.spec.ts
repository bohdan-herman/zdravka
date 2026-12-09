import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { ParentContextResponse, ParentReportResponse } from '@zdravka/contracts';

/** M6.4 — `/r`: birth-date gate, report, not-yet-published and purged states, axe. */

const TOKEN = 'e2eTokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const context = (report: boolean): ParentContextResponse => ({
  child: { firstName: 'Tomáš' },
  camp: {
    name: 'Bobří řeka 2026',
    startsOn: '2026-07-12',
    endsOn: '2026-07-25',
    timezone: 'Europe/Prague',
    isDemo: true,
  },
  today: '2026-07-26',
  submitted: { questionnaire: null, declaration: null, declarationSigner: null },
  open: { questionnaire: false, declaration: false, report },
});

const report: ParentReportResponse = {
  child: { firstName: 'Tomáš' },
  camp: { name: 'Bobří řeka 2026', startsOn: '2026-07-12', endsOn: '2026-07-25', timezone: 'Europe/Prague' },
  medications: [{ drugName: 'Zyrtec', doseText: '1 tableta večer', asNeeded: false, given: 13, refused: 1 }],
  entries: [
    {
      kind: 'tick',
      occurredAt: '2026-07-22T08:00:00.000Z',
      summary: 'Klíště odstraněno celé',
      details: null,
      bodyPoint: { view: 'back', x: 0.42, y: 0.76, region: 'popliteal_l' },
    },
  ],
  publishedAt: '2026-07-25T08:14:00.000Z',
};

/** Mirrors the server's H-2 gate: 5 wrong dates in 24 h lock the report, even for the right date. */
async function mock(page: Page, published: boolean, birthDate = '2015-05-03') {
  let failures = 0;
  await page.route('**/api/v1/parent/context', (route) => route.fulfill({ json: context(published) }));
  await page.route('**/api/v1/parent/report', async (route) => {
    const body = route.request().postDataJSON() as { birthDate: string };
    if (failures >= 5) {
      await route.fulfill({ status: 403, json: { error: { code: 'report_locked', message: 'x' } } });
      return;
    }
    if (body.birthDate !== birthDate) {
      failures += 1;
      await route.fulfill({
        status: 403,
        json: { error: { code: 'birth_date_mismatch', message: 'x', attemptsLeft: 5 - failures } },
      });
      return;
    }
    await route.fulfill({ json: report });
  });
}

test('the gate checks the birth date, then shows the report', async ({ page }) => {
  await mock(page, true);
  await page.goto(`/r#t=${TOKEN}`);
  await expect(page.getByText('Pro zobrazení zprávy zadejte datum narození dítěte.')).toBeVisible();

  await page.getByLabel('Den').fill('4');
  await page.getByLabel('Měsíc').fill('5');
  await page.getByLabel('Rok').fill('2015');
  await page.getByRole('button', { name: 'Zobrazit zprávu' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Datum nesouhlasí' })).toHaveText(
    'Datum nesouhlasí. Zkontrolujte ho, máte ještě 4 pokusy.',
  );
  expect(new URL(page.url()).hash).toBe('');

  await page.getByLabel('Den').fill('3');
  await page.getByRole('button', { name: 'Zobrazit zprávu' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zpráva z tábora · Tomáš');
  await expect(page.getByText('Na co dávat pozor')).toBeVisible();
  await expect(page.getByText('podáno 13 · 1 odmítnuto')).toBeVisible();
  await expect(page.getByRole('img', { name: /zezadu, značky 1/ })).toBeVisible();
  // N-W2: from 640 the figures are 150 wide, and a numbered pin stays at least 22 px on screen.
  if (test.info().project.name === 'desktop') {
    const figure = await page.getByRole('img', { name: /zezadu/ }).boundingBox();
    expect(figure?.width).toBeCloseTo(150, 0);
  }
  const pin = await page.locator('.report-body-pin').first().boundingBox();
  expect(pin?.width).toBeGreaterThanOrEqual(21.9);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('before publishing the page says when the report comes', async ({ page }) => {
  await mock(page, false);
  await page.goto(`/r#t=${TOKEN}`);
  await expect(page.getByText(/Zpráva bude k dispozici po skončení tábora/)).toBeVisible();
});

test('after the purge the report is gone', async ({ page }) => {
  await page.route('**/api/v1/parent/context', (route) =>
    route.fulfill({ status: 410, json: { error: { code: 'gone', message: 'x' } } }),
  );
  await page.goto(`/r#t=${TOKEN}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zpráva už není k dispozici.');
});

test('five wrong dates lock the report, even for the right date (H-2)', async ({ page }) => {
  await mock(page, true);
  await page.goto(`/r#t=${TOKEN}`);
  await page.getByLabel('Měsíc').fill('5');
  await page.getByLabel('Rok').fill('2015');
  for (const day of ['4', '5', '6', '7']) {
    await page.getByLabel('Den').fill(day);
    await page.getByRole('button', { name: 'Zobrazit zprávu' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Datum nesouhlasí' })).toBeVisible();
  }
  await expect(page.getByRole('alert').filter({ hasText: 'Datum nesouhlasí' })).toContainText('1 pokus.');
  await page.getByLabel('Den').fill('8');
  await page.getByRole('button', { name: 'Zobrazit zprávu' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zpráva je zamčená');
  await expect(page.getByText(/Požádejte zdravotníka tábora o nový odkaz/)).toBeVisible();

  // A reload keeps the link (L-8) and the server keeps the lock.
  await page.reload();
  await page.getByLabel('Den').fill('3');
  await page.getByLabel('Měsíc').fill('5');
  await page.getByLabel('Rok').fill('2015');
  await page.getByRole('button', { name: 'Zobrazit zprávu' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zpráva je zamčená');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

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

async function mock(page: Page, published: boolean, birthDate = '2015-05-03') {
  await page.route('**/api/v1/parent/context', (route) => route.fulfill({ json: context(published) }));
  await page.route('**/api/v1/parent/report', async (route) => {
    const body = route.request().postDataJSON() as { birthDate: string };
    if (body.birthDate !== birthDate) {
      await route.fulfill({ status: 403, json: { error: { code: 'birth_date_mismatch', message: 'x' } } });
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
  await expect(page.getByRole('alert').filter({ hasText: 'Datum nesouhlasí' })).toBeVisible();

  await page.getByLabel('Den').fill('3');
  await page.getByRole('button', { name: 'Zobrazit zprávu' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zpráva z tábora · Tomáš');
  await expect(page.getByText('Na co dávat pozor')).toBeVisible();
  await expect(page.getByText('podáno 13 · 1 odmítnuto')).toBeVisible();
  await expect(page.getByRole('img', { name: /zezadu, značky 1/ })).toBeVisible();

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
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(/Zpráva už není k dispozici/);
});

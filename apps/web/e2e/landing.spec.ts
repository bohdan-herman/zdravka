import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** M7.2 / M7.2b — landing → demo parent form; Turnstile replaced by a stub that "passes". */

const FAKE_TURNSTILE = `
  window.turnstile = {
    pass() { setTimeout(() => this.opts.callback('XXXX.DUMMY.TOKEN.XXXX'), 50); },
    render(el, opts) { this.opts = opts; this.pass(); return 'w1'; },
    reset() { this.pass(); },
  };`;

/** A stub that first asks the visitor (as a real managed challenge can), then passes. */
const FAKE_TURNSTILE_INTERACTIVE = `
  window.turnstile = {
    render(el, opts) {
      this.opts = opts;
      setTimeout(() => opts['before-interactive-callback'](), 20);
      return 'w1';
    },
    reset() {},
  };`;

async function stubTurnstile(page: Page, body = FAKE_TURNSTILE) {
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({ contentType: 'text/javascript', body }),
  );
}

test('the landing page explains the app and passes axe, with Turnstile allowed only here', async ({
  page,
}) => {
  await stubTurnstile(page);
  const response = await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Zdravotnický deník, který funguje i bez signálu.',
  );
  await expect(page.locator('section[lang="en"]')).toContainText('offline-first health diary');
  // N-W3: the two calls to action never wrap inside their 56 px buttons.
  for (const name of ['Stáhnout pro Android', 'Vyzkoušet formulář rodiče']) {
    const box = await page.getByRole('link', { name }).boundingBox();
    expect(box?.height).toBeLessThanOrEqual(57);
  }
  const csp = response?.headers()['content-security-policy'] ?? '';
  expect(csp).toContain('frame-src https://challenges.cloudflare.com');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('the demo panel opens a fictional parent form', async ({ page }) => {
  await stubTurnstile(page);
  let body: unknown = null;
  await page.route('**/api/v1/public/demo-parent-link', async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      json: {
        url: new URL('/f#t=e2eTokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', route.request().url()).toString(),
      },
    });
  });
  await page.route('**/api/v1/parent/context', (route) =>
    route.fulfill({
      json: {
        child: { firstName: 'Tomáš' },
        camp: {
          name: 'Bobří řeka 2026',
          startsOn: '2026-07-12',
          endsOn: '2026-07-25',
          timezone: 'Europe/Prague',
          isDemo: true,
        },
        today: '2026-07-11',
        submitted: { questionnaire: null, declaration: null, declarationSigner: null },
        open: { questionnaire: true, declaration: true, report: false },
      },
    }),
  );
  await page.goto('/#rodice');
  const open = page.getByRole('button', { name: 'Otevřít ukázkový formulář' });
  await expect(open).toBeEnabled();
  await open.click();
  await expect(page).toHaveURL(/\/f#t=/);
  await expect(page.getByRole('heading', { name: 'Co chcete vyplnit?' })).toBeVisible();
  expect(body).toEqual({ turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX' });
});

test('a failed verification and the daily cap show their messages', async ({ page }) => {
  await stubTurnstile(page);
  let calls = 0;
  await page.route('**/api/v1/public/demo-parent-link', (route) => {
    calls += 1;
    return route.fulfill(
      calls === 1
        ? { status: 403, json: { error: { code: 'turnstile_failed', message: 'x' } } }
        : { status: 429, json: { error: { code: 'demo_cap_reached', message: 'x' } } },
    );
  });
  await page.goto('/#rodice');
  const open = page.getByRole('button', { name: 'Otevřít ukázkový formulář' });
  await open.click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'Ověření se nepovedlo. Zkuste to znovu.',
  );
  await expect(open).toBeEnabled();
  await open.click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Ukázek je dnes moc');
});

test('the privacy page states retention and who sees what', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zásady ochrany soukromí');
  await expect(page.getByRole('link', { name: 'Zdravka' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('contentinfo')).toContainText('Není zdravotnický prostředek');
  await expect(page.getByText(/Šest měsíců od konce tábora/)).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('a switched-off demo says so and offers no retry (mi-W14)', async ({ page }) => {
  await stubTurnstile(page);
  await page.route('**/api/v1/public/demo-parent-link', (route) =>
    route.fulfill({ status: 503, json: { error: { code: 'unavailable', message: 'x' } } }),
  );
  await page.goto('/#rodice');
  await page.getByRole('button', { name: 'Otevřít ukázkový formulář' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Ukázka formuláře je teď vypnutá.');
  await expect(
    page.getByRole('main').getByRole('alert').getByRole('link', { name: 'Stáhnout pro Android' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Otevřít ukázkový formulář' })).toHaveCount(0);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('the per-network demo limit has its own message (M-2)', async ({ page }) => {
  await stubTurnstile(page);
  await page.route('**/api/v1/public/demo-parent-link', (route) =>
    route.fulfill({ status: 429, json: { error: { code: 'quota_exceeded', message: 'x' } } }),
  );
  await page.goto('/#rodice');
  await page.getByRole('button', { name: 'Otevřít ukázkový formulář' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    'Ukázek z této sítě je dnes moc. Zkuste to zítra.',
  );
});

test('the 404 page has its own title and a way home (mi-W2)', async ({ page }) => {
  await page.goto('/neexistuje');
  await expect(page).toHaveTitle('Stránka nenalezena · Zdravka');
  await expect(page.getByRole('link', { name: 'Zpět na úvod' })).toBeVisible();
});

test('the "try the parent form" links jump to the demo card and focus it', async ({ page }) => {
  await stubTurnstile(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Try the parent form in this browser — nothing to install' }).click();
  await expect(page).toHaveURL(/#vyzkouset$/);
  await expect(page.getByRole('heading', { name: 'Vyzkoušejte si formulář rodiče' })).toBeFocused();
  await page.goto('/');
  await page.getByRole('link', { name: 'Vyzkoušet formulář rodiče' }).click();
  await expect(page.getByRole('heading', { name: 'Vyzkoušejte si formulář rodiče' })).toBeFocused();
});

test('Turnstile stays invisible unless Cloudflare needs the visitor', async ({ page }) => {
  await stubTurnstile(page);
  await page.goto('/#vyzkouset');
  const box = page.getByRole('group', { name: 'Ověření Cloudflare Turnstile' });
  await expect(page.getByRole('button', { name: 'Otevřít ukázkový formulář' })).toBeEnabled();
  await expect(box).toHaveAttribute('data-interactive', 'false');
  expect((await box.boundingBox())?.height ?? 0).toBe(0);
});

test('a challenge that needs the visitor opens the widget and keeps the button disabled', async ({
  page,
}) => {
  await stubTurnstile(page, FAKE_TURNSTILE_INTERACTIVE);
  await page.goto('/#vyzkouset');
  const box = page.getByRole('group', { name: 'Ověření Cloudflare Turnstile' });
  await expect(box).toHaveAttribute('data-interactive', 'true');
  await expect(page.getByRole('status')).toContainText('Potvrďte prosím, že nejste robot.');
  await expect(page.getByRole('button', { name: 'Otevřít ukázkový formulář' })).toBeDisabled();
});

test('back from the demo form, the card starts over with a fresh token', async ({ page }) => {
  await stubTurnstile(page);
  let calls = 0;
  await page.route('**/api/v1/public/demo-parent-link', () => {
    calls += 1; // never answered: the page is "leaving" while it waits
  });
  await page.goto('/#vyzkouset');
  const open = page.getByRole('button', { name: 'Otevřít ukázkový formulář' });
  await open.click();
  await expect(page.getByText('Připravuji smyšlený tábor…')).toBeVisible();
  // What a back/forward-cache restore delivers to the page.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.getByText('Připravuji smyšlený tábor…')).toHaveCount(0);
  await expect(open).toBeEnabled();
  expect(calls).toBe(1);
});

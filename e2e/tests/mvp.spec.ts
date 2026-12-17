import { expect, test, type Page } from '@playwright/test';

const level = (page: Page) => page.getByTestId('dashboard').getAttribute('data-level');

async function startDemo(page: Page) {
  await page.goto('/');
  await page.getByTestId('demo-button').click();
  await expect(page.getByTestId('dashboard')).toBeVisible();
}

test('home explains the product and offers a one-tap demo', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Know before you run.');
  await expect(page.getByTestId('demo-button')).toBeVisible();
  await expect(page.getByText('Sample timetable').first()).toBeVisible();
});

test('MVP flow: delay → silence (no false alarm) → fog → at risk with plan B → clear → safe', async ({
  page,
}) => {
  await startDemo(page);
  await expect(page.getByTestId('risk-word')).toHaveText('Safe');
  await expect(page.getByTestId('freshness')).toContainText('Last train update');
  await expect(page.getByTestId('visibility')).toBeVisible();

  await page.getByRole('button', { name: 'Add 5 minutes of delay' }).click();
  await expect(page.getByText('5 min late')).toBeVisible();

  await page.getByRole('button', { name: 'Go silent 25 min' }).click();
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Skip 5 min' }).click();
    await expect(page.getByRole('button', { name: 'Skip 5 min' })).toBeEnabled();
  }
  await expect(page.getByTestId('freshness')).toContainText('20 min ago');
  expect(await level(page)).not.toBe('AT_RISK');

  await page.getByRole('button', { name: 'Updates silent' }).click();
  await page.getByRole('button', { name: 'Roll in fog' }).click();
  await expect(page.getByText('Dense fog at New Delhi')).toBeVisible();
  for (let i = 0; i < 4 && (await level(page)) !== 'AT_RISK'; i++) {
    await page.getByRole('button', { name: 'Skip 5 min' }).click();
    await expect(page.getByRole('button', { name: 'Skip 5 min' })).toBeEnabled();
  }
  await expect(page.getByTestId('risk-word')).toHaveText('At risk');
  await expect(page.getByTestId('risk-percent')).toContainText('% chance you miss it');
  await expect(page.getByTestId('planb')).toContainText('Next option');
  await expect(page.getByText('Your connection is at risk')).toBeVisible(); // in-app toast

  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByTestId('risk-word')).toHaveText('Safe');
  await expect(page.getByText("You're safe again")).toBeVisible();
  await expect(page.getByRole('heading', { name: 'How it decides' })).toBeVisible();
});

test('a 30-minute delay is a missed connection with plan B', async ({ page }) => {
  await startDemo(page);
  await page.getByRole('button', { name: 'Add 30 minutes of delay' }).click();
  await expect(page.getByTestId('risk-word')).toHaveText('Missed');
  await expect(page.getByTestId('planb')).toContainText('Haryana Link');
});

test('set up my own trip with the searchable pickers', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Set up my own trip' }).click();
  const pick = async (testId: string, search: string, option: RegExp) => {
    await page.getByTestId(testId).getByRole('button').click();
    await page.getByRole('combobox').fill(search);
    await page.getByRole('option', { name: option }).click();
  };
  await pick('pick-from', 'kanpur', /Kanpur Central/);
  await pick('pick-change', 'luck', /Lucknow/);
  await pick('pick-train1', '90303', /90303/);
  await pick('pick-to', 'gor', /Gorakhpur/);
  await pick('pick-train2', 'purv', /Purvanchal/);
  await page.getByRole('button', { name: 'Watch my connection' }).click();
  await expect(page.getByTestId('dashboard')).toBeVisible();
  await expect(page.getByText('Kanpur Lucknow MEMU')).toBeVisible();
  await expect(page.getByTestId('sim-panel')).toHaveCount(0);
});

test('unknown trip shows a clear way out', async ({ page }) => {
  await page.goto('/trip/00000000-0000-4000-8000-000000000000');
  await expect(page.getByRole('heading', { name: 'This trip no longer exists' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start a trip' })).toBeVisible();
});

test('API failure shows an error with retry', async ({ page }) => {
  await page.route('**/trips/*', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { code: 'INTERNAL', message: 'Something went wrong. Please retry.' },
      }),
    }),
  );
  await page.goto('/trip/11111111-1111-4111-8111-111111111111');
  await expect(page.getByRole('heading', { name: "Couldn't load your trip" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
});

test('offline banner appears when the connection drops', async ({ page, context }) => {
  await startDemo(page);
  await context.setOffline(true);
  await expect(page.getByRole('alert').filter({ hasText: "You're offline" })).toBeVisible();
  await context.setOffline(false);
});

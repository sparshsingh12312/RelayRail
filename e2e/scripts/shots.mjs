// Screenshots of the main screens at phone size. Usage: BASE_URL=http://localhost:5173 node scripts/shots.mjs [outDir]
import { chromium, devices } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://localhost:5173';
const out = process.argv[2] ?? '../docs/screenshots';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
const page = await ctx.newPage();
await page.goto(base);
await page.screenshot({ path: `${out}/01-home.png`, fullPage: true });
await page.getByTestId('demo-button').click();
await page.getByTestId('dashboard').waitFor();
await page.screenshot({ path: `${out}/02-dashboard-safe.png`, fullPage: true });
await page.getByRole('button', { name: 'Add 5 minutes of delay' }).click();
await page.waitForTimeout(1500);
await page.getByRole('button', { name: 'Go silent 25 min' }).click();
await page.waitForTimeout(1000);
for (let i = 0; i < 4; i++) {
  await page.getByRole('button', { name: 'Skip 5 min' }).click();
  await page.waitForTimeout(900);
}
await page.screenshot({ path: `${out}/03-dashboard-silent.png`, fullPage: true });
await page.getByRole('button', { name: 'Updates silent' }).click();
await page.waitForTimeout(900);
await page.getByRole('button', { name: 'Roll in fog' }).click();
await page.waitForTimeout(900);
for (let i = 0; i < 3; i++) {
  if ((await page.getByTestId('dashboard').getAttribute('data-level')) === 'AT_RISK') break;
  await page.getByRole('button', { name: 'Skip 5 min' }).click();
  await page.waitForTimeout(1000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/04-dashboard-at-risk.png`, fullPage: true });
await page.screenshot({ path: `${out}/04b-at-risk-top.png` });
console.log('level', await page.getByTestId('dashboard').getAttribute('data-level'), page.url());
await browser.close();

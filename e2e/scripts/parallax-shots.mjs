// Captures the Fog Mode screens used as cards in the home page's hero parallax.
// Usage (from e2e/): BASE_URL=http://localhost:5173 node scripts/parallax-shots.mjs
// Writes apps/web/public/parallax/01.jpg … 15.jpg. Creates one demo trip on the API it talks to.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://localhost:5173';
const out = new URL('../../apps/web/public/parallax/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const RATIO = 480 / 384;
const PAD = 28;

const browser = await chromium.launch(
  process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {},
);
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 1024 },
  deviceScaleFactor: 2,
  reducedMotion: 'reduce',
});
const page = await ctx.newPage();

const file = (n) => `${out}${String(n).padStart(2, '0')}.jpg`;
const jpeg = { type: 'jpeg', quality: 78 };

/** Screenshot an element framed in a card-shaped box, with some page around it. */
async function shot(n, locator) {
  await locator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const b = await locator.boundingBox();
  if (!b) throw new Error(`card ${n}: element not visible`);
  let w = b.width + PAD * 2;
  let h = b.height + PAD * 2;
  if (w / h < RATIO) w = h * RATIO;
  else h = w / RATIO;
  const vp = page.viewportSize();
  const x = Math.max(0, Math.min(b.x + b.width / 2 - w / 2, vp.width - w));
  const y = Math.max(0, b.y + b.height / 2 - h / 2);
  await page.screenshot({ ...jpeg, path: file(n), clip: { x, y, width: w, height: h } });
  console.log('card', n);
}
const section = (name) =>
  page
    .getByRole('heading', { name })
    .locator('xpath=ancestor::*[self::section or contains(@class,"rounded")][1]');
const gaugePanel = () => page.getByTestId('dashboard').locator(':scope > div').first();
const level = () => page.getByTestId('dashboard').getAttribute('data-level');
const press = async (name, wait = 1000) => {
  await page.getByRole('button', { name }).click();
  await page.waitForTimeout(wait);
};

// Home: the setup form.
await page.goto(base);
await page.locator('#setup').scrollIntoViewIfNeeded();
await shot(12, page.locator('#setup form').locator('xpath=..'));

// Demo trip, safe.
await page.goto(base);
await page.getByTestId('demo-button').click();
await page.getByTestId('dashboard').waitFor();
await page.waitForTimeout(1500);
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(400);
await page.screenshot({ ...jpeg, path: file(14) });
await shot(1, gaugePanel());
await shot(2, section('Your journey'));
await shot(
  3,
  page.getByText('Live visibility from Open-Meteo').locator('xpath=ancestor::section[1]'),
);
await shot(4, section(/Plan B/));
await shot(5, page.getByTestId('sim-panel'));
await shot(10, section(/Alerts/));

// Delay the first train until the level moves to Watch.
for (let i = 0; i < 4 && (await level()) === 'SAFE'; i++) await press('+5 min delay', 1500);
await shot(6, gaugePanel());

// Updates go silent.
await press('Go silent 25 min');
for (let i = 0; i < 4; i++) await press('Skip 5 min', 900);
await shot(7, gaugePanel());

// Fog rolls in until at risk.
await press('Updates silent', 900);
await press('Roll in fog', 900);
for (let i = 0; i < 4 && (await level()) !== 'AT_RISK'; i++) await press('Skip 5 min');
await page.waitForTimeout(1500);
await shot(8, gaugePanel());
await shot(13, section(/Plan B/));
await shot(15, section(/ at New Delhi$/));
await shot(9, section('How it decides'));
console.log('final level', await level());

// Phone: the home page as it looks on a narrow screen.
const phone = await browser.newContext({
  viewport: { width: 600, height: 480 },
  deviceScaleFactor: 2,
  reducedMotion: 'reduce',
});
const p2 = await phone.newPage();
await p2.goto(base);
await p2.waitForTimeout(800);
await p2.screenshot({ ...jpeg, path: file(11) });
console.log('card 11');
await browser.close();

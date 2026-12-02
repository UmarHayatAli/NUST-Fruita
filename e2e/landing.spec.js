// The landing page (F54, spec 13.3): its six sections, and the still picture instead of the
// 3D canvas for reduced motion, missing WebGL and low memory.
import { expect, test } from '@playwright/test';

const hero = (page) => page.locator('section').first();
const still = (page) => hero(page).locator('img[src="/hero.webp"]');

async function expectStill(page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForTimeout(4000); // longer than the canvas would wait
  await expect(still(page)).toBeVisible();
  await expect(hero(page).locator('canvas')).toHaveCount(0);
}

test('landing: all six sections, with featured fruits and hostels from the database', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'How delivery works' })).toBeVisible();
  for (const name of [
    'How it works',
    'Featured fruits',
    'Delivered to your hostel',
    'Good for you',
  ]) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  const featured = await (await page.request.get('/api/catalog/featured')).json();
  await expect(page.getByRole('list', { name: 'Featured fruits' }).locator('> li')).toHaveCount(
    featured.length
  );
  const hostels = await (await page.request.get('/api/catalog/hostels')).json();
  const number = page
    .locator('p', { hasText: 'NUST hostels' })
    .locator('xpath=preceding-sibling::p');
  await number.scrollIntoViewIfNeeded();
  await expect(number.locator('[aria-hidden]')).toHaveText(String(hostels.length));
  await expect(page.getByRole('link', { name: 'WhatsApp us' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/92\d{10}$/
  );
});

test('landing: reduced motion shows the still picture and stops the health tips', async ({
  browser,
}) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await expectStill(page);
  const animation = await page
    .locator('.animate-marquee')
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(animation).toBe('none');
});

test('landing: without WebGL the still picture stays', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await expectStill(page);
});

test('landing: on a low-memory device the still picture stays', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2 });
  });
  await expectStill(page);
});

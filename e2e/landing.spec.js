// The landing page (F54, spec 13.3, D76, D78): its five sections with data from the database, the
// hero's fruit photographs and how they are chosen, and reduced motion.
import { expect, test } from '@playwright/test';

const hero = (page) => page.locator('section').first();

test('landing: all five sections, with featured fruits and reviews from the database', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Read reviews' })).toBeVisible();
  for (const name of [
    'Featured fruits',
    'What customers say',
    'Good for you',
    'Hungry for something fresh?',
  ]) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  const featured = await (await page.request.get('/api/catalog/featured')).json();
  await expect(page.getByRole('list', { name: 'Featured fruits' }).locator('> li')).toHaveCount(
    featured.length
  );
  await expect(
    page.getByRole('link', { name: `Shop ${featured[0].product_name}`, exact: true })
  ).toHaveAttribute('href', `/product/${featured[0].product_id}`);
  const latest = await (await page.request.get('/api/catalog/reviews/latest')).json();
  const reviews = page.locator('#reviews');
  await expect(reviews.locator('blockquote')).toHaveCount(latest.reviews.length);
  await expect(reviews.getByText(latest.reviews[0].comment)).toBeVisible();
  await expect(reviews.getByText(`from ${latest.total} reviews`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'WhatsApp us' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/92\d{10}$/
  );
});

test('landing: the hero shows the featured fruits and changes fruit and colour on a click', async ({
  page,
}) => {
  const featured = await (await page.request.get('/api/catalog/featured')).json();
  await page.goto('/');
  const choices = page.getByRole('group', { name: 'Choose a fruit' }).getByRole('button');
  await expect(choices).toHaveCount(featured.length);
  await expect(hero(page).locator('canvas')).toHaveCount(0); // photographs, no 3D scene

  // One fruit is chosen at the start; choose another one.
  await expect(choices.and(page.locator('[aria-pressed="true"]'))).toHaveCount(1);
  const before = await hero(page).evaluate((el) => getComputedStyle(el).backgroundColor);
  const other = featured.find((p) => !/mango/i.test(p.product_name)) ?? featured[1];
  await page.getByRole('button', { name: other.product_name, exact: true }).click();
  await expect(page.getByRole('button', { name: other.product_name, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(hero(page).getByRole('img', { name: other.product_name })).toBeVisible();
  await expect(page.getByRole('link', { name: `View ${other.product_name}` })).toHaveAttribute(
    'href',
    `/product/${other.product_id}`
  );
  await expect
    .poll(() => hero(page).evaluate((el) => getComputedStyle(el).backgroundColor))
    .not.toBe(before);

  // The arrow buttons move to the next and the previous fruit.
  const at = featured.indexOf(other);
  const next = featured[(at + 1) % featured.length];
  await page.getByRole('button', { name: 'Next fruit' }).click();
  await expect(page.getByRole('button', { name: next.product_name, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await page.getByRole('button', { name: 'Previous fruit' }).click();
  await expect(page.getByRole('button', { name: other.product_name, exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('landing: with reduced motion nothing animates', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible();
  expect(await title.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  const photo = hero(page).locator('img[aria-hidden]').first();
  expect(await photo.evaluate((el) => getComputedStyle(el).transitionProperty)).toBe('none');

  const orchard = page.locator('#reviews img').first();
  expect(await orchard.evaluate((el) => getComputedStyle(el).transitionProperty)).toBe('none');
});

// End-to-end flows 1 and 2 of spec 14.3, through the real website, API and MySQL.
import { expect, test } from '@playwright/test';

const PASSWORD = 'Customer@123';

test('flow 1: a guest browses, searches, filters, registers on Add to cart and adds 1.5 kg', async ({
  page,
}) => {
  // Browse and search
  await page.goto('/');
  await page.getByRole('link', { name: 'Shop now' }).first().click();
  await expect(page).toHaveURL(/\/shop$/);
  await page.getByLabel('Search fruit').fill('mango');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('2 fruits', { exact: true })).toBeVisible();

  // Filter: in stock only
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('dialog').getByLabel('In stock only').check();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
  await expect(page).toHaveURL(/q=mango.*in_stock=true|in_stock=true.*q=mango/);

  // Open a product; Add to cart sends the guest to log in
  await page.getByRole('link', { name: /Sindhri Mango/ }).click();
  await expect(page.getByRole('heading', { name: 'Sindhri Mango' })).toBeVisible();
  const productUrl = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page).toHaveURL(/\/login\?next=/);

  // Register instead, and come back to the product
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Full name').fill('Zainab Khan');
  await page.getByLabel('Email').fill(`zainab.${Date.now()}@student.nust.edu.pk`);
  await page.getByLabel('Phone').fill('03214567890');
  await page.getByLabel('Password').fill('Fruit1234');
  await page.getByLabel('I am a').selectOption('STUDENT');
  await page.getByRole('button', { name: /Create account/ }).click();
  await expect(page).toHaveURL(new RegExp(`${productUrl}$`));

  // 0.25 kg + 5 steps of 0.25 = 1.5 kg
  for (let i = 0; i < 5; i += 1) await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByText('1.5 kg', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByText('Added 1.5 kg to your cart.')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Cart/ })
  ).toContainText('1');
});

test('flow 2: a customer checks out to a hostel, sees the order PLACED and cancels another', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('usman@seecs.edu.pk');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/shop$/);

  // Two orders, so that one can be cancelled afterwards.
  const orderIds = [];
  for (const product of ['Kinnow', 'Guava']) {
    await page.goto('/shop');
    await page
      .getByRole('link', { name: new RegExp(product) })
      .first()
      .click();
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByText(/Added .* to your cart\./)).toBeVisible();

    await page.goto('/cart');
    await page.getByRole('link', { name: 'Checkout' }).click();

    // A hostel address typed in (usman's saved address is HOME), WhatsApp and a slot.
    await page.getByText('NUST hostel').click();
    await page.getByLabel('Hostel', { exact: true }).selectOption({ label: 'Hajveri' });
    await page.getByLabel('Room no').fill('42');
    await page.getByLabel('WhatsApp number').fill('03451234567');
    await page.locator('input[name="slot_id"]').first().check();
    await page.getByRole('button', { name: /Review order/ }).click();

    await expect(page.getByRole('heading', { name: 'Review your order' })).toBeVisible();
    await expect(page.getByText('Hajveri Hostel, Room 42')).toBeVisible();
    await expect(page.getByText('Cash on delivery')).toBeVisible();
    await page.getByRole('button', { name: /Place order/ }).click();

    await expect(page).toHaveURL(/\/orders\/\d+$/);
    await expect(page.getByText('Order placed!')).toBeVisible();
    await expect(page.getByText('Placed', { exact: true }).first()).toBeVisible();
    orderIds.push(Number(page.url().match(/(\d+)$/)[1]));
  }

  // My orders lists both; cancel the first one.
  await page.getByRole('link', { name: 'My orders' }).first().click();
  for (const id of orderIds) await expect(page.getByText(`Order #${id}`)).toBeVisible();
  await page.getByRole('link', { name: new RegExp(`Order #${orderIds[0]}`) }).click();
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel order' })).toBeHidden();

  // The other order is still PLACED.
  await page.goto(`/orders/${orderIds[1]}`);
  await expect(page.getByText('Placed', { exact: true }).first()).toBeVisible();
});

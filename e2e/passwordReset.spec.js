// Flow: a customer who forgot the password asks the shop from the login page, the admin
// approves, the temporary password shows on the customer's device before login, and the customer
// logs in with it and chooses a new one (D81).
import { expect, test } from '@playwright/test';

const HEADERS = { 'X-Requested-With': 'fruita' };
const CODE = /^[A-HJKMNP-Z2-9]{4}$/;
const TEMP_PASSWORD = /^[a-hjkmnp-z2-9]{10}$/;

test('the shop resets a forgotten password; it shows on the device that asked (D81)', async ({
  browser,
  request,
}) => {
  // A new customer, so that the demo accounts the other flows use keep their passwords.
  const customer = {
    full_name: 'Hina Forgetful',
    email: `hina.${Date.now()}@example.com`,
    phone: '03214567890',
    password: 'Original123',
    user_type: 'EXTERNAL',
  };
  const created = await request.post('/api/auth/register', { headers: HEADERS, data: customer });
  expect(created.status()).toBe(201);

  // A wrong password points to the way out.
  const guest = await browser.newPage();
  await guest.goto('/login');
  await guest.getByLabel('Email').fill(customer.email);
  await guest.getByLabel('Password', { exact: true }).fill('Wrong12345');
  await guest.getByRole('button', { name: 'Log in' }).click();
  await guest.getByRole('alert').getByRole('link', { name: 'Forgot your password?' }).click();

  await expect(guest.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  await guest.getByLabel('Email').fill(customer.email);
  await guest.getByLabel('Phone number on your account').fill(customer.phone);
  await guest.getByRole('button', { name: 'Ask for a reset' }).click();
  await expect(guest.getByText('Waiting for the shop')).toBeVisible();
  const code = (await guest.getByText(CODE).textContent()).trim();

  // The admin finds the request with the same code and approves it.
  const admin = await browser.newPage();
  const login = await admin.request.post('/api/auth/login', {
    headers: HEADERS,
    data: { email: 'admin@fruita.local', password: 'Admin@12345' },
  });
  expect(login.ok()).toBe(true);
  await admin.goto('/admin/reset-requests');
  const card = admin.getByRole('listitem').filter({ hasText: customer.email });
  await expect(card.getByText(code, { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Approve reset' }).click();
  const dialog = admin.getByRole('alertdialog');
  await expect(dialog).toContainText(code);
  await dialog.getByRole('button', { name: 'Approve reset' }).click();
  await expect(admin.getByText(/^Approved\./)).toBeVisible();
  await expect(admin.getByText(/^Waiting \(0\)/)).toBeVisible();

  // Still logged out, the customer opens the bell and sees the temporary password.
  await guest.goto('/');
  await guest
    .getByRole('button', { name: 'Notifications: news about your password reset' })
    .click();
  const notice = guest.getByRole('status').filter({ hasText: 'Your password was reset' });
  const temp = (await notice.getByText(TEMP_PASSWORD).textContent()).trim();

  // Logging in with it leads straight to choosing a new password.
  await guest.goto('/login');
  await expect(guest.getByText(temp, { exact: true })).toBeVisible(); // shown here too
  await guest.getByLabel('Email').fill(customer.email);
  await guest.getByLabel('Password', { exact: true }).fill(temp);
  await guest.getByRole('button', { name: 'Log in' }).click();
  await expect(guest).toHaveURL(/\/change-password$/);
  await guest.getByLabel('Temporary password').fill(temp);
  await guest.getByLabel('New password', { exact: true }).fill('MyNewPass123');
  await guest.getByLabel('Confirm new password').fill('MyNewPass123');
  await guest.getByRole('button', { name: 'Save new password' }).click();
  await expect(guest).toHaveURL(/\/shop$/);
  expect(await guest.evaluate(() => localStorage.getItem('fruita.passwordReset'))).toBeNull();
});

test('a waiting request can be asked again after a day, e.g. after a wrong phone number (D85)', async ({
  page,
}) => {
  // The phone number is wrong, so nothing reaches the shop; the page still says it is waiting.
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill('sara@student.nust.edu.pk');
  await page.getByLabel('Phone number on your account').fill('03000000000');
  await page.getByRole('button', { name: 'Ask for a reset' }).click();
  await expect(page.getByText('Waiting for the shop')).toBeVisible();
  await expect(page.getByText(/You can ask again from/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ask again' })).toHaveCount(0);

  // A day later (the saved request is moved back 25 hours), Ask again appears.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('fruita.passwordReset'));
    saved.askedAt -= 25 * 60 * 60 * 1000;
    localStorage.setItem('fruita.passwordReset', JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.getByText(/Still nothing after a day\?/)).toBeVisible();
  await page.getByRole('button', { name: 'Ask again' }).click();

  // The empty form is back, so the right details can be sent.
  await expect(page.getByRole('button', { name: 'Ask for a reset' })).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('');
});

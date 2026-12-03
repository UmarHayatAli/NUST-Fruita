// End-to-end flow 5 of spec 14.3: the admin creates a rider, blocks a customer, resets a
// password, edits the landing title and sees it on /.
import { expect, test } from '@playwright/test';

async function login(page, email, password) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}
const newPage = async (browser) => (await browser.newContext()).newPage();

test('flow 5: admin creates a rider, blocks a customer, resets a password, edits the landing title', async ({
  browser,
}) => {
  const admin = await newPage(browser);
  await login(admin, 'admin@fruita.local', 'Admin@12345');
  await expect(admin.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(admin.getByRole('link', { name: /^Notifications: [1-9]/ })).toBeVisible();

  // Create a rider, who must change the temporary password.
  const email = `rider.${Date.now()}@fruita.local`;
  await admin.goto('/admin/riders');
  await admin.getByRole('button', { name: 'New rider' }).click();
  await admin.getByLabel('Full name').fill('Flow Rider');
  await admin.getByLabel('Email').fill(email);
  await admin.getByLabel('Phone').fill('03111234567');
  const riderPassword = await admin.getByLabel('Temporary password').inputValue();
  await admin.getByRole('button', { name: 'Create rider' }).click();
  await expect(admin.getByText('Temporary password for Flow Rider')).toBeVisible();
  const rider = await newPage(browser);
  await login(rider, email, riderPassword);
  await expect(rider).toHaveURL(/\/change-password/);

  // Block a customer.
  const openUser = async (q) => {
    await admin.goto(`/admin/users?q=${q}`);
    await admin.locator('tbody a').first().click();
  };
  await openUser('hamza@gmail.com');
  await admin.getByRole('button', { name: 'Block', exact: true }).click();
  await admin.getByRole('alertdialog').getByLabel('Reason').fill('Fake orders');
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Block' }).click();
  await expect(admin.getByText(/Blocked on .*Fake orders/)).toBeVisible();
  const hamza = await newPage(browser);
  await login(hamza, 'hamza@gmail.com', 'Customer@123');
  await expect(hamza.getByText(/account is blocked/)).toBeVisible();

  // Reset a password: the old one stops working, the new one must be changed.
  await openUser('ayesha@student.nust.edu.pk');
  await admin.getByRole('button', { name: 'Reset password' }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Reset password' }).click();
  const temporary = admin.locator('p.font-mono');
  await expect(temporary).toHaveText(/^[a-z2-9]{10}$/);
  const ayesha = await newPage(browser);
  await login(ayesha, 'ayesha@student.nust.edu.pk', 'Customer@123');
  await expect(ayesha.getByText('Email or password is incorrect.')).toBeVisible();
  await login(ayesha, 'ayesha@student.nust.edu.pk', await temporary.innerText());
  await expect(ayesha).toHaveURL(/\/change-password/);

  // Edit the landing title and see it on / as a guest.
  const title = `Mango season ${Date.now()}`;
  await admin.goto('/admin/settings');
  const form = admin.getByRole('form', { name: 'Title', exact: true });
  await form.getByLabel('Title').fill(title);
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Saved.')).toBeVisible();
  const guest = await newPage(browser);
  await guest.goto('/');
  await expect(guest.getByRole('heading', { name: title })).toBeVisible();
});

test('admin deletes a delivery slot no order has used (D79)', async ({ page }) => {
  await login(page, 'admin@fruita.local', 'Admin@12345');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.goto('/admin/slots');
  await page.getByRole('button', { name: 'New slot' }).click();
  const form = page.getByRole('form', { name: 'New slot' });
  await form.getByLabel('Start').fill('05:00');
  await form.getByLabel('End').fill('06:00');
  await form.getByRole('button', { name: 'Add slot' }).click();
  await expect(page.getByText(/^Added .*5:00–6:00 AM/)).toBeVisible();

  const remove = page.getByRole('button', { name: /^Delete .* 5:00–6:00 AM$/ });
  await expect(remove).toHaveCount(1);
  await remove.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete slot' }).click();
  await expect(page.getByText(/^Deleted .*5:00–6:00 AM/)).toBeVisible();
  await expect(remove).toHaveCount(0);
});

// End-to-end flows 3 and 4 of spec 14.3: admin, riders and customer work on the same order,
// each in their own browser session.
import { expect, test } from '@playwright/test';

const HEADERS = { 'X-Requested-With': 'fruita' };
const PASSWORDS = { admin: 'Admin@12345', rider: 'Rider@12345', customer: 'Customer@123' };

// Opens a new browser session and logs in through the login page.
async function loginAs(browser, email, role) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORDS[role]);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

// Flow 2 already covers the checkout pages, so here the order is placed through the API.
async function placeOrder(page) {
  const call = async (method, path, data) => {
    const res = await page.request[method](`/api${path}`, { headers: HEADERS, data });
    expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
    return res.json();
  };
  await call('post', '/cart/items', { product_id: 1, quantity: 1 });
  const [day] = await call('get', '/orders/slots');
  const hostels = await call('get', '/catalog/hostels');
  const { order_id: id } = await call('post', '/orders', {
    slot_id: day.slots[0].slot_id,
    whatsapp_number: '03001234567',
    delivery_type: 'HOSTEL',
    hostel_id: hostels.find((h) => h.hostel_name === 'Ghazali').hostel_id,
    room_no: '12',
  });
  return id;
}

async function confirmAndPack(admin, id) {
  await admin.goto(`/admin/orders/${id}`);
  await admin.getByRole('button', { name: 'Confirm order' }).click();
  await expect(admin.getByText('Order confirmed.')).toBeVisible();
  await admin.getByRole('button', { name: 'Mark as packed' }).click();
  await expect(admin.getByText('Order packed.')).toBeVisible();
}

const cardOf = (rider, id) =>
  rider
    .getByRole('list', { name: 'Active deliveries' })
    .locator('> li')
    .filter({ hasText: new RegExp(`Order #${id}(?!\\d)`) });

async function pickUp(rider, id) {
  await rider.goto('/rider/deliveries');
  await cardOf(rider, id).getByRole('button', { name: 'Picked up' }).click();
  await expect(cardOf(rider, id).getByRole('link', { name: 'Enter code' })).toBeVisible();
}

async function claimAndPickUp(rider, id) {
  await rider.goto('/rider');
  await rider.getByRole('button', { name: `Claim order ${id}`, exact: true }).click();
  await expect(rider.getByText(`Order #${id} is yours.`)).toBeVisible();
  await pickUp(rider, id);
}

// The customer reads the code from the order page; the rider types it in.
async function deliverWithCode(customer, rider, id) {
  await customer.goto(`/orders/${id}`);
  const code = (await customer.getByLabel(/^Code \d/).innerText()).trim();
  expect(code).toMatch(/^\d{4}$/);
  await cardOf(rider, id).getByRole('link', { name: 'Enter code' }).click();
  await rider.getByLabel('Digit 1').click();
  await rider.keyboard.type(code);
  await rider.getByRole('button', { name: 'Confirm' }).click();
  await expect(rider.getByText(/Delivered\. The cash is recorded/)).toBeVisible();
}

test('flow 3: admin confirms and packs, rider delivers with the customer code, cash is collected', async ({
  browser,
}) => {
  const customer = await loginAs(browser, 'sara@student.nust.edu.pk', 'customer');
  const admin = await loginAs(browser, 'admin@fruita.local', 'admin');
  const rider = await loginAs(browser, 'rider1@fruita.local', 'rider');

  const delivered = rider.locator('dl dd').first();
  await rider.goto('/rider/stats');
  await expect(delivered).toBeVisible();
  const before = Number(await delivered.innerText());

  const adminTotal = admin.locator('dl > div', { hasText: 'Orders delivered' }).locator('dd');
  await admin.goto('/admin/stats');
  const adminBefore = Number(await adminTotal.innerText());

  const id = await placeOrder(customer);
  await confirmAndPack(admin, id);
  await expect(admin.getByLabel('Assign a rider')).toBeVisible();
  await expect(admin.getByText(/chosen by the customer/)).toBeVisible();

  // Live updates: the admin's and the customer's open pages follow without a reload, faster
  // than their slow polling.
  const soon = { timeout: 8_000 };
  await customer.goto(`/orders/${id}`);
  await rider.goto('/rider');
  await rider.getByRole('button', { name: `Claim order ${id}`, exact: true }).click();
  await expect(admin.getByText('Claimed by Rider One')).toBeVisible(soon);
  await expect(admin.getByLabel('Assign a rider')).toBeHidden();
  await expect(customer.getByRole('term').filter({ hasText: 'Rider' })).toBeVisible(soon);

  // Taking the order away must be confirmed; the admin changes their mind.
  await admin.getByRole('button', { name: 'Take away from this rider…' }).click();
  await admin.getByRole('button', { name: 'Choose another rider' }).click();
  await expect(admin.getByLabel(/Give it to another rider/)).toBeVisible();
  await admin.getByRole('button', { name: 'Keep Rider One' }).click();
  await expect(admin.getByText('Claimed by Rider One')).toBeVisible();

  await pickUp(rider, id);
  await expect(customer.getByText('Your delivery code')).toBeVisible(soon);
  await expect(admin.getByText('Out for delivery').first()).toBeVisible(soon);
  await deliverWithCode(customer, rider, id);

  await expect(customer.getByText('Paid', { exact: true })).toBeVisible(soon);
  await expect(customer.getByText('Your delivery code')).toBeHidden();
  await expect(admin.getByText('Paid', { exact: true })).toBeVisible(soon);
  await expect(admin.getByText(/Collected by Rider One/)).toBeVisible();

  // Both the admin's and the rider's statistics include it.
  await admin.goto('/admin/stats');
  await expect(adminTotal).toHaveText(String(adminBefore + 1));
  await rider.goto('/rider/stats');
  await expect(delivered).toHaveText(String(before + 1));
});

test('flow 4: a delivery fails, the admin sees the alert and reassigns, another rider completes it', async ({
  browser,
}) => {
  const customer = await loginAs(browser, 'sara@student.nust.edu.pk', 'customer');
  const admin = await loginAs(browser, 'admin@fruita.local', 'admin');
  const rider1 = await loginAs(browser, 'rider1@fruita.local', 'rider');
  const rider2 = await loginAs(browser, 'rider2@fruita.local', 'rider');

  const id = await placeOrder(customer);
  await confirmAndPack(admin, id);
  await claimAndPickUp(rider1, id);

  await cardOf(rider1, id).getByRole('button', { name: 'Mark failed' }).click();
  const dialog = rider1.getByRole('alertdialog');
  await dialog.getByLabel('Reason').fill('Customer not answering');
  await dialog.getByRole('button', { name: 'Mark failed' }).click();
  await expect(cardOf(rider1, id)).toHaveCount(0);

  // The admin sees the alert and gives the order to the other rider.
  await admin.goto('/admin/orders');
  await admin.getByRole('link', { name: `Order #${id}`, exact: true }).click();
  await expect(admin.getByText(/The last delivery failed/)).toBeVisible();
  const select = admin.getByLabel('Assign a rider');
  const option = select.locator('option', { hasText: 'Rider Two' });
  await expect(option).toHaveCount(1);
  await select.selectOption(await option.getAttribute('value'));
  await admin.getByRole('button', { name: 'Assign', exact: true }).click();
  await expect(admin.getByText('Rider assigned.')).toBeVisible();
  await expect(admin.getByText(/The last delivery failed/)).toBeHidden();

  await pickUp(rider2, id);
  await deliverWithCode(customer, rider2, id);

  await expect(admin.getByText(/Collected by Rider Two/)).toBeVisible();
  await expect(admin.getByText('Failed: Customer not answering')).toBeVisible(); // kept
});

test('the admin moves a failed order to another slot; the customer is told the new time and why (D83)', async ({
  browser,
}) => {
  const customer = await loginAs(browser, 'sara@student.nust.edu.pk', 'customer');
  const admin = await loginAs(browser, 'admin@fruita.local', 'admin');
  const rider = await loginAs(browser, 'rider1@fruita.local', 'rider');
  const reason = 'The rider could not find your block';

  const id = await placeOrder(customer);
  await confirmAndPack(admin, id);
  await claimAndPickUp(rider, id);
  await cardOf(rider, id).getByRole('button', { name: 'Mark failed' }).click();
  const dialog = rider.getByRole('alertdialog');
  await dialog.getByLabel('Reason').fill('Block not found');
  await dialog.getByRole('button', { name: 'Mark failed' }).click();
  await expect(cardOf(rider, id)).toHaveCount(0);

  // The customer is on another page; the bell has nothing new.
  await customer.goto('/shop');
  await expect(customer.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

  await admin.goto(`/admin/orders/${id}`);
  const select = admin.getByLabel('Move to another slot');
  const option = select.locator('option').nth(1);
  await expect(option).toHaveText(/left/);
  const newSlot = (await option.innerText()).split(' · ')[0];
  await select.selectOption(await option.getAttribute('value'));
  const button = admin.getByRole('button', { name: 'Reschedule' });
  await expect(button).toBeDisabled(); // no reason yet
  await admin.getByLabel('Reason (the customer sees this)').fill(reason);
  if (process.env.SHOTS) await admin.screenshot({ path: `${process.env.SHOTS}/admin.png` });
  await button.click();
  await expect(admin.getByText(/Moved to the new slot/)).toBeVisible();
  await expect(admin.getByText(/not seen yet/)).toBeVisible();

  // The badge appears without a reload.
  const bell = customer.getByRole('button', { name: 'Notifications: 1 new' });
  await expect(bell).toBeVisible({ timeout: 8_000 });
  await bell.click();
  const notice = customer.getByRole('link', {
    name: new RegExp(`Order #${id}: new delivery time`),
  });
  await expect(notice).toContainText(newSlot);
  await expect(notice).toContainText(`Reason: ${reason}`);
  await expect(notice).toContainText('New');
  await expect(customer.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
  await expect(admin.getByText(/seen by the customer/)).toBeVisible({ timeout: 8_000 });
  if (process.env.SHOTS)
    await customer.screenshot({
      path: `${process.env.SHOTS}/bell-${customer.viewportSize().width}.png`,
    });

  await notice.click();
  await expect(customer).toHaveURL(new RegExp(`/orders/${id}$`));
  await expect(customer.getByText(`Reason: ${reason}`)).toBeVisible();
});

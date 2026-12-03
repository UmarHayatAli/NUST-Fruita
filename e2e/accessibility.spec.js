// Accessibility with axe on 12 key pages (spec 15, P9): no serious or critical issues.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PASSWORD = { admin: 'Admin@12345', rider: 'Rider@12345', customer: 'Customer@123' };
const HEADERS = { 'X-Requested-With': 'fruita' };

const GROUPS = [
  { name: 'guest', pages: ['/', '/shop', '/product/6', '/login', '/forgot-password'] },
  {
    name: 'customer',
    email: 'ali@student.nust.edu.pk',
    pages: ['/cart', '/checkout', '/orders', '/profile'],
  },
  { name: 'rider', email: 'rider1@fruita.local', pages: ['/rider/deliveries'] },
  { name: 'admin', email: 'admin@fruita.local', pages: ['/admin', '/admin/reset-requests'] },
];

for (const { name, email, pages } of GROUPS) {
  test(`axe finds no serious issue: ${name} pages ${pages.join(' ')}`, async ({ browser }) => {
    // Reduced motion: axe measures the page as it stands still.
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    if (email) {
      const data = { email, password: PASSWORD[name] };
      const res = await page.request.post('/api/auth/login', { headers: HEADERS, data });
      expect(res.ok()).toBe(true);
    }
    if (name === 'customer') {
      const data = { product_id: 1, quantity: 1 };
      await page.request.post('/api/cart/items', { headers: HEADERS, data });
    }
    for (const path of pages) {
      await page.goto(path);
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page }).analyze();
      const serious = violations
        .filter((v) => ['serious', 'critical'].includes(v.impact))
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
      expect(serious, path).toEqual([]);
    }
    if (name === 'customer') await page.request.delete('/api/cart', { headers: HEADERS });
  });
}

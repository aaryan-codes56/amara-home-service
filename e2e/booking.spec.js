import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// The browser is set to New York time on purpose: times must still read as Indian time.
test('a booking goes from request to accepted, on both sides', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Service' }).selectOption('drill-and-hang');
  await page.getByRole('button', { name: 'Compare providers' }).click();
  await expect(page.getByRole('heading', { name: 'Drill and hang' })).toBeVisible();
  await page.getByRole('link', { name: 'Ravi Kulkarni' }).click();

  // Choosing a time before logging in must survive the login.
  const slot = page.getByRole('group', { name: 'Start time' }).getByRole('button').first();
  const time = await slot.innerText();
  await slot.click();
  await page.getByRole('button', { name: 'Log in to send request' }).click();
  await page.getByRole('button', { name: 'Try as a customer' }).click();
  await expect(page.getByRole('button', { name: time, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Send request' }).click();

  await expect(page.getByText('Request sent to Ravi Kulkarni')).toBeVisible();
  const mine = page.getByRole('listitem').filter({ hasText: 'Drill and hang' }).filter({ hasText: 'Waiting for reply' }).filter({ hasText: time });
  await expect(mine).toBeVisible();

  // A second tab has its own session.
  const provider = await context.newPage();
  await provider.goto('/login');
  await provider.getByRole('button', { name: 'Try as a provider' }).click();
  const request = provider.getByRole('listitem').filter({ hasText: 'Drill and hang' }).filter({ hasText: time })
    .filter({ has: provider.getByRole('button', { name: 'Accept' }) });
  await expect(request).toBeVisible();
  await expect(request).not.toContainText('Sample Street');
  await request.getByRole('button', { name: 'Accept' }).click();
  await expect(provider.getByRole('status')).toContainText('Accepted');

  await page.reload();
  const accepted = page.getByRole('listitem').filter({ hasText: 'Drill and hang' }).filter({ hasText: 'Accepted' }).filter({ hasText: time });
  await accepted.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText('Booking cancelled.')).toBeVisible();
});

test('a finished job can be completed, then reviewed', async ({ page, context }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Try as a provider' }).click();
  await page.getByRole('button', { name: 'Mark as completed' }).first().click();
  await expect(page.getByRole('status')).toContainText('Marked as completed');

  const customer = await context.newPage();
  await customer.goto('/login');
  await customer.getByRole('button', { name: 'Try as a customer' }).click();
  await customer.getByRole('button', { name: 'Write a review' }).first().click();
  await customer.getByRole('radio', { name: '4 stars' }).check({ force: true });
  await customer.getByRole('button', { name: 'Post review' }).click();
  await expect(customer.getByText('Review posted.')).toBeVisible();
});

test('the contact form sends what was typed', async ({ page }) => {
  let sent;
  await page.route('https://api.web3forms.com/submit', async (route) => {
    sent = route.request().postData();
    await route.fulfill({ json: { success: true } });
  });
  await page.goto('/contact');
  await page.getByLabel('Name').fill('Ana');
  await page.getByLabel('Email').fill('ana@example.com');
  await page.getByLabel('Message').fill('The tap page is lovely.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('Message sent.')).toBeVisible();
  expect(sent).toContain('ana@example.com');
  expect(sent).toContain('The tap page is lovely.');
});

test('login never redirects to another site', async ({ page }) => {
  await page.goto('/login?next=//evil.example');
  await page.getByRole('button', { name: 'Try as a customer' }).click();
  await expect(page).toHaveURL(/localhost:\d+\/bookings$/);
});

test('phones get the full layout with no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/', '/services', '/services/tap-repair', '/providers/1', '/about', '/contact', '/login']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(extra, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
  }
});

test('pages pass automated accessibility checks', async ({ page }) => {
  const check = async (path) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${path}: ${v.id} ${v.nodes[0].target}`)).toEqual([]);
  };
  for (const path of ['/', '/services', '/services/tap-repair', '/providers/1', '/about', '/contact', '/login']) await check(path);
  await page.getByRole('button', { name: 'Try as a provider' }).click();
  await expect(page).toHaveURL(/dashboard/);
  await check('/dashboard');
});

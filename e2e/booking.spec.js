import { readFile } from 'node:fs/promises';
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

  // The provider answers once, and the answer is public.
  const answer = 'Thank you for the review.';
  await page.reload();
  await page.getByRole('button', { name: /^Notifications/ }).click();
  await page.getByRole('link', { name: /left a review/ }).first().click();
  await page.getByRole('button', { name: answer }).click();
  await expect(page.getByRole('region', { name: 'Review' })).toContainText(`replied ${answer}`);
  await expect(page.getByRole('button', { name: answer })).toHaveCount(0);

  await customer.getByRole('listitem').filter({ hasText: 'You rated this' }).first().getByRole('heading').getByRole('link').click();
  await customer.getByRole('link', { name: 'Receipt' }).click();
  await expect(customer.getByRole('heading', { name: 'Receipt' })).toBeVisible();
  await expect(customer.getByRole('row', { name: /Total/ })).toContainText('₹');
});

test('search opens from the keyboard and leads to a provider', async ({ page }) => {
  await page.goto('/about');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
  const search = page.getByRole('dialog', { name: 'Search' });
  await search.getByRole('searchbox').fill('zzzz');
  await expect(search.getByRole('status')).toContainText('Nothing matches');
  await search.getByRole('searchbox').fill('joseph');
  await expect(search.getByRole('link', { name: /Joseph Dsouza/ })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Joseph Dsouza' })).toBeVisible();
  await expect(search).toHaveCount(0);
});

test('messages reach the other side, with a notification', async ({ page, context }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Try as a customer' }).click();
  await page.getByRole('link', { name: 'Flush tank repair' }).first().click();
  await expect(page.getByText('You requested this time')).toBeVisible();
  await page.getByRole('button', { name: 'Could you bring a ladder?' }).click();
  await expect(page.getByRole('list', { name: 'History' })).toContainText('Could you bring a ladder?');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Add to calendar' }).click();
  const calendar = await readFile(await (await download).path(), 'utf8');
  // The booking is at 11:00 in India, which is 05:30 in world time.
  expect(calendar).toMatch(/DTSTART:\d{8}T053000Z/);
  expect(calendar).toContain('SUMMARY:Flush tank repair with Ravi Kulkarni');

  const provider = await context.newPage();
  await provider.goto('/login');
  await provider.getByRole('button', { name: 'Try as a provider' }).click();
  await provider.getByRole('button', { name: /^Notifications, \d+ new/ }).click();
  await provider.getByRole('link', { name: /sent a message.*ladder/ }).first().click();
  await expect(provider.getByRole('list', { name: 'History' })).toContainText('Could you bring a ladder?');
  await expect(provider.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});

test('a provider can be saved and removed again', async ({ page }) => {
  await page.goto('/providers/3');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Try as a customer' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();

  await page.getByRole('button', { name: /account menu/ }).click();
  await page.getByRole('link', { name: 'Saved providers' }).click();
  await expect(page.getByRole('link', { name: 'Joseph Dsouza' })).toBeVisible();
  await page.getByRole('button', { name: 'Saved' }).click();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Nobody saved yet.')).toBeVisible();
});

test('blocking a date takes it off the public calendar', async ({ page, context }) => {
  const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + 86_400_000);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Try as a provider' }).click();
  const profile = await page.getByRole('link', { name: 'See your public profile' }).getAttribute('href');

  const visitor = await context.newPage();
  const times = visitor.getByRole('group', { name: 'Start time' }).getByRole('button');
  await visitor.goto(profile);
  await expect(times.first()).toBeVisible();

  await page.getByRole('link', { name: 'Profile and hours' }).click();
  await page.getByLabel('Block a date').fill(tomorrow);
  await page.getByRole('button', { name: 'Block date', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByRole('heading', { level: 1 })).toBeVisible();
  await visitor.waitForLoadState('networkidle');
  await expect(times).toHaveCount(0);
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

const PUBLIC = ['/', '/services', '/services/tap-repair', '/providers/1', '/about', '/contact', '/login'];
const SIGNED_IN = { customer: ['/bookings', '/saved'], provider: ['/dashboard', '/dashboard/earnings', '/dashboard/settings'] };

/** Runs `check` on every page: signed out, then as a customer, then as a provider. */
async function onEveryPage(page, check) {
  const visit = async (path) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await check(path);
  };
  for (const path of PUBLIC) await visit(path);
  for (const [role, paths] of Object.entries(SIGNED_IN)) {
    await page.goto('/');
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('/login');
    await page.getByRole('button', { name: `Try as a ${role}` }).click();
    await expect(page).toHaveURL(/bookings|dashboard/);
    const booking = await page.locator('.booking h3 a').first().getAttribute('href');
    for (const path of [...paths, booking]) await visit(path);
  }
}

test('phones get the full layout with no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await onEveryPage(page, async (path) => {
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(extra, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
  });
});

test('pages pass automated accessibility checks', async ({ page }) => {
  const scan = async (name) => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${name}: ${v.id} ${v.nodes[0].target}`)).toEqual([]);
  };
  await onEveryPage(page, scan);
  for (const name of [/^Services/, /^Notifications/, /account menu/]) {
    await page.getByRole('banner').getByRole('button', { name }).click();
    await page.waitForTimeout(200); // the panel fades in, which would confuse the contrast check
    await scan(`menu ${name}`);
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: /^Search services/ }).click();
  await scan('search');
});

test('asking for less motion turns the animations off', async ({ page }) => {
  const running = () => page.evaluate(() => document.getAnimations().length);
  await page.goto('/');
  await expect.poll(running).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/services/tap-repair');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await running()).toBe(0);
});

test.describe('on a computer that is not a Mac', () => {
  test.use({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36' });

  test('the search button names the right shortcut and passes accessibility checks', async ({ page }) => {
    await page.goto('/about');
    const button = page.getByRole('button', { name: 'Search services or providers' });
    await expect(button).toHaveAttribute('aria-keyshortcuts', 'Control+K');
    await page.waitForLoadState('networkidle');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible();
  });
});

test('the logo leads home, and to the top when already there', async ({ page }) => {
  const logo = page.getByRole('banner').getByRole('link', { name: 'Amara home' });
  await page.goto('/about');
  await logo.click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await expect(page.getByRole('heading', { name: 'Browse by category' })).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
  await logo.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('the home page answers what it costs, how it works and common questions', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/^\d+ providers$/)).toBeVisible();
  await page.getByLabel('City').selectOption('Pune');
  await expect(page.getByRole('heading', { name: 'What common jobs cost in Pune' })).toBeVisible();
  await expect(page.getByText('How booking works')).toBeVisible();

  const answer = page.getByText('You pay the provider directly once the job is done.');
  await expect(answer).toBeHidden();
  await page.getByText('How do I pay?').click();
  await expect(answer).toBeVisible();

  await page.getByRole('listitem').getByRole('link', { name: /^Fan repair/ }).click();
  await expect(page).toHaveURL(/services\/fan-repair\?city=Pune/);
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Source code' })).toHaveCount(0);
});

test('the services menu opens on hover and stays open on the way to it', async ({ page }) => {
  await page.goto('/about');
  const button = page.getByRole('banner').getByRole('button', { name: 'Services', exact: true });
  const painting = page.getByRole('banner').getByRole('link', { name: 'Painting' });
  await button.hover();
  await expect(painting).toBeVisible();
  await button.click();
  await expect(painting).toBeVisible();
  await page.mouse.move(700, 600);
  await expect(painting).toHaveCount(0);

  await button.hover();
  await painting.click();
  await expect(page).toHaveURL(/category=painting/);
  await expect(page.getByRole('heading', { name: 'Painting' })).toBeVisible();
});

import { test, expect } from '@playwright/test';

async function ready(page) {
  await page.goto('/');
  await expect(page.locator('#room')).toHaveClass(/is-ready/);
  await expect(page.locator('#room')).not.toHaveClass(/fallback/);
}

test('renders a real 3D room and each of the twelve books opens its own chapter', async ({ page }) => {
  test.slow(); // Twelve cover openings and page turns on the CPU-rendered room.
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // The dedicated cover test checks animation; keep the full collection check fast.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  await expect(page.locator('.room-canvas')).toBeVisible();
  const buttons = page.locator('#book-targets button');
  await expect(buttons).toHaveCount(12);
  for (let i = 0; i < 12; i++) {
    const button = buttons.nth(i);
    const name = await button.locator('span').textContent();
    await button.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#reader')).toHaveClass(/is-closed/);
    await expect(page.locator('.reader-pages')).toBeHidden();
    await page.getByRole('button', { name: `Open cover of ${name}`, exact: true }).click();
    await expect(page.locator('#reader')).not.toHaveClass(/is-opening/);
    await expect(page.locator('#reader-title')).toHaveText(name);
    await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 1 of 4');
    await expect(page.locator('.book-toc-link')).toHaveCount(3);
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 2 of 4');
    if (i < 2) await expect(page.locator('.reader-cover .coding-card')).toHaveCount(1);
    else await expect(page.locator('.reader-cover .content-section')).toHaveCount(1);
    await expect(page.locator('.reader-pages .page-bullets li').first()).toBeVisible();
    await page.getByRole('button', { name: 'Close book' }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('hover gives the matching overview and leaves the reading view closed', async ({ page }) => {
  await ready(page);
  const button = page.getByRole('button', { name: 'Open Competitive Programming', exact: true });
  await button.hover();
  await expect(page.locator('#book-preview')).toBeVisible();
  await expect(page.locator('#book-preview h2')).toHaveText('Competitive Programming');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.mouse.move(40, 40);
  await expect(page.locator('#book-preview')).toBeHidden();
});

test('selected covers stay closed until activated and reset when selected again', async ({ page }) => {
  await ready(page);
  const book = page.locator('#book-targets button').first();
  const reader = page.locator('#reader');
  await book.click();
  // Wait longer than the old automatic opening animation.
  await page.waitForTimeout(1300);
  await expect(reader).toHaveClass(/is-closed/);
  await expect(page.locator('.reader-pages')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 1 of 4');
  await page.keyboard.press('Escape');
  await expect(reader).not.toBeVisible();
  await expect(book).toBeFocused();
  await book.click();
  await page.locator('.open-cover').click();
  await expect(reader).toHaveClass(/is-opening/);
  await expect(reader).not.toHaveClass(/is-opening/);
  await expect(page.getByRole('region', { name: 'Chapter content' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(reader).not.toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await book.click();
  await expect(reader).toHaveClass(/is-closed/);
  await page.locator('.open-cover').click();
  await expect(reader).not.toHaveClass(/is-closed|is-opening/);
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 2 of 4');
});

test('keyboard readers can open and close a book with focus restored', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Dark mode', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#book-targets button').first()).toBeFocused();
  await expect(page.locator('#book-preview')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.open-cover')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Close book' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.open-cover')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#reader')).not.toHaveClass(/is-opening/);
  await expect(page.getByRole('button', { name: 'Close book' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('region', { name: 'Chapter content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 2 of 4');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 3 of 4');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 4 of 4');
  await expect(page.getByRole('button', { name: 'Previous page', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 3 of 4');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.locator('#book-targets button').first()).toBeFocused();
});

test('mobile supports touch opening, scrolling the full content, and dismissal', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await ready(page);
  const lamp = page.getByRole('button', { name: 'Desk lamp', exact: true });
  await lamp.tap();
  await expect(lamp).toHaveAttribute('aria-pressed', 'false');
  await lamp.tap();
  await expect(lamp).toHaveAttribute('aria-pressed', 'true');
  const curtains = page.getByRole('button', { name: 'Window curtains', exact: true });
  await curtains.tap();
  await expect(curtains).toHaveAttribute('aria-pressed', 'true');
  await curtains.tap();
  await expect(curtains).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.mobile-collection')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open Selected work', exact: true }).tap();
  await expect(page.locator('.reader-pages')).toBeHidden();
  await page.getByRole('button', { name: 'Open cover of Selected work', exact: true }).tap();
  await expect(page.locator('#reader-title')).toHaveText('Selected work');
  await page.getByRole('combobox', { name: 'Go to page' }).selectOption('3');
  const highlight = page.locator('.reader-pages .page-bullets li').last();
  await highlight.scrollIntoViewIfNeeded();
  await expect(highlight).toBeInViewport();
  await page.getByRole('button', { name: 'Close book' }).tap();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: 'Open Say hello', exact: true }).tap();
  await page.getByRole('button', { name: 'Open cover of Say hello', exact: true }).tap();
  await expect(page.locator('#reader-title')).toHaveText('Say hello');
  await page.getByRole('button', { name: 'Close book' }).tap();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test('WebGL unavailable still provides all book content', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.includes('webgl')) return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto('/');
  await expect(page.locator('#room')).toHaveClass(/fallback/);
  await expect(page.getByRole('button', { name: 'Desk lamp', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Desktop monitor', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Window curtains', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Open Say hello', exact: true }).click();
  await page.getByRole('button', { name: 'Open cover of Say hello', exact: true }).click();
  await expect(page.locator('#reader-title')).toHaveText('Say hello');
});

test('dark mode follows the system initially and remembers an explicit choice', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await ready(page);
  const toggle = page.getByRole('button', { name: 'Dark mode', exact: true });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('#book-targets button').first().click();
  await page.locator('.open-cover').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  for (const selector of ['.reader-cover', '.reader-pages', '.book-navigation select']) {
    await expect(page.locator(selector).first()).toHaveCSS('background-color', 'rgb(251, 243, 223)');
  }
});

test('the desktop monitor zooms to the viewport and returns to the room', async ({ page }) => {
  await ready(page);
  const monitor = page.getByRole('button', { name: 'Desktop monitor' });
  const desktop = page.locator('#desktop');
  await monitor.click();
  await expect(desktop).toBeVisible();
  await expect(desktop).toHaveCSS('transform', 'none');
  const requests = [];
  await page.route('**/api/chat', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { answer: 'Education\n• Aditya University\n• Second item', sources: ['Education'] } });
  });
  const prompt = page.getByRole('textbox', { name: 'Desktop prompt' });
  await expect(prompt).toBeFocused();
  for (const line of ['Hello world!', '<b>plain text</b>']) {
    await prompt.fill(line);
    await prompt.press('Enter');
    await expect(page.getByRole('log')).not.toHaveAttribute('aria-busy', 'true');
    await expect(prompt).toHaveValue('');
    await expect(prompt).toBeFocused();
  }
  await expect(page.getByRole('log').locator('.chat-question')).toHaveText(['> Hello world!', '> <b>plain text</b>']);
  expect(await desktop.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  await prompt.fill('Where does Akhil study?');
  await prompt.press('Enter');
  await expect(page.locator('.chat-answer').last()).toContainText('Aditya University');
  await expect(page.locator('.chat-answer').last().locator('ul > li')).toHaveText(['Aditya University', 'Second item']);
  await expect(page.locator('.chat-source').last()).toContainText('Education');
  expect(requests[2].history).toHaveLength(2);
  expect(requests[2].question).toBe('Where does Akhil study?');
  await page.route('**/api/chat', route => route.fulfill({ status: 503, json: { error: 'Chat unavailable' } }));
  await prompt.fill('Can I retry?');
  await prompt.press('Enter');
  await expect(page.locator('.chat-answer').last()).toHaveText('Chat unavailable');
  await expect(prompt).toHaveValue('Can I retry?');
  await expect(page.getByRole('log').locator('b')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(desktop).toBeHidden();
  await expect(monitor).toBeFocused();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Back to room' }).click();
  await expect(desktop).toBeHidden();
});

test('the desktop monitor fits portrait screens and can still be powered off', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  const monitor = page.getByRole('button', { name: 'Desktop monitor' });
  const canvas = page.locator('.room-canvas');
  const screenOn = await canvas.screenshot();
  await monitor.click();
  const desktop = page.locator('#desktop');
  expect(await desktop.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  expect(await desktop.evaluate(el => el.getAnimations().length)).toBe(0);
  await page.getByRole('button', { name: 'Turn off monitor' }).click();
  await expect(desktop).toBeHidden();
  await expect.poll(async () => (await canvas.screenshot()).equals(screenOn), { timeout: 15_000 }).toBe(false);
  await monitor.click();
  await expect(desktop).toBeVisible();
});

test('the lamp changes rendered lighting and works independently of the theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await ready(page);
  const lamp = page.getByRole('button', { name: 'Desk lamp', exact: true });
  const toggle = page.getByRole('button', { name: 'Dark mode', exact: true });
  const canvas = page.locator('.room-canvas');
  await toggle.click();
  await expect(lamp).toHaveAttribute('aria-pressed', 'true');
  const illuminated = await canvas.screenshot();
  await lamp.click();
  await expect(lamp).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await canvas.screenshot()).equals(illuminated), { timeout: 15_000 }).toBe(false);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await toggle.click();
  await expect(lamp).toHaveAttribute('aria-pressed', 'false');
  await lamp.focus();
  await page.keyboard.press('Space');
  await expect(lamp).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(lamp).toHaveAttribute('aria-pressed', 'false');
});

test('curtains change the room, retain their state across themes, and support keyboard reversal', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await ready(page);
  const curtains = page.getByRole('button', { name: 'Window curtains', exact: true });
  const lamp = page.getByRole('button', { name: 'Desk lamp', exact: true });
  const canvas = page.locator('.room-canvas');
  const open = await canvas.screenshot();
  await curtains.click();
  await expect(curtains).toHaveAttribute('aria-pressed', 'true');
  await expect(curtains).toBeEmpty();
  await expect.poll(async () => (await canvas.screenshot()).equals(open)).toBe(false);
  await expect(lamp).toHaveAttribute('aria-pressed', 'true');
  // Click the fabric below the accessible target to exercise the 3D hit test.
  const target = await curtains.boundingBox();
  await page.mouse.click(target.x + target.width / 2, target.y + target.height + 4);
  await expect(curtains).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.click(target.x + target.width / 2, target.y + target.height + 4);
  await expect(curtains).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click();
  await expect(curtains).toHaveAttribute('aria-pressed', 'true');
  await curtains.focus();
  await page.keyboard.press('Space');
  await expect(curtains).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Enter');
  await expect(curtains).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('readers can hold and drag to turn pages forward, backward, or cancel mid-turn', async ({ page }) => {
  await ready(page);
  await page.locator('#book-targets button').first().click();
  await page.locator('.open-cover').click();
  await expect(page.locator('#reader')).not.toHaveClass(/is-opening/);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 1 of 4');

  const reader = page.locator('#reader');
  const leftPage = page.locator('.reader-cover');
  const rightPage = page.locator('.reader-pages');
  await expect(rightPage).toHaveAttribute('data-can-turn', 'true');
  const rightBox = await rightPage.boundingBox();
  const rightStartX = rightBox.x + rightBox.width * 0.8;
  const rightY = rightBox.y + rightBox.height * 0.5;

  // Hold and drag left on the right page past threshold to turn to spread 2.
  await page.mouse.move(rightStartX, rightY);
  await page.mouse.down();
  await page.mouse.move(rightStartX - rightBox.width * 0.55, rightY, { steps: 8 });
  await expect(reader).toHaveClass(/is-turning-page/);
  await page.mouse.up();
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 2 of 4');
  await expect(leftPage).toHaveAttribute('data-can-turn', 'true');

  // Small drag left on the right page cancels and stays on spread 2.
  await page.mouse.move(rightStartX, rightY);
  await page.mouse.down();
  await page.mouse.move(rightStartX - 24, rightY, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 2 of 4');

  // Hold and drag right on the left page past threshold to turn back to spread 1.
  const leftBox = await leftPage.boundingBox();
  const leftStartX = leftBox.x + leftBox.width * 0.2;
  const leftY = leftBox.y + leftBox.height * 0.5;
  await page.mouse.move(leftStartX, leftY);
  await page.mouse.down();
  await page.mouse.move(leftStartX + leftBox.width * 0.55, leftY, { steps: 8 });
  await expect(reader).toHaveClass(/is-turning-page/);
  await page.mouse.up();
  await expect(page.locator('.reader-pages .book-page-status')).toHaveText('Spread 1 of 4');
});

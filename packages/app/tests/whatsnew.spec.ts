// The news of the last versions (src/whatsNew/), not in Valkyrie: not shown to who starts for the first time; once to
// who comes from an older version, on the main menu; again from its button; and within its frame on small screens with
// the largest text. In the tests' schematic mode (?schematic).
import { expect, test, type Page } from '@playwright/test';
import { layoutFaults } from './fixtures/layoutFaults.ts';

test.use({ locale: 'es-ES' });

test.beforeEach(async ({ page }) => {
  await page.route('https://raw.githubusercontent.com/**', (route) => route.abort());
});

async function mansionsMenu(page: Page): Promise<void> {
  await page.goto('/?schematic');
  await page.getByRole('button', { name: /Las Mansiones de la Locura/ }).click();
  await expect(page.locator('.splash')).toHaveCount(0);
}

const news = (page: Page) => page.getByRole('dialog', { name: 'Novedades' });

test('tells the news once after an update, and again from the menu', async ({ page }, testInfo) => {
  await mansionsMenu(page);
  await expect(page.getByRole('button', { name: 'Novedades' })).toBeVisible();
  await expect(news(page)).toHaveCount(0);

  // As who comes from an older version
  await page.evaluate("import('/src/ui/preferences.ts').then((p) => p.setSeenNews('0.1.0'))");
  await page.waitForTimeout(1000);
  await mansionsMenu(page);
  await expect(news(page)).toContainText('Juega en la tele.');
  await expect(news(page).getByRole('listitem')).toHaveCount(5);
  await page.waitForTimeout(300);
  await page.screenshot({ path: testInfo.outputPath('news.png') });
  expect(await layoutFaults(page)).toEqual([]);
  await news(page).getByRole('button', { name: 'Entendido' }).click();
  await expect(news(page)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('menu.png') });
  await page.waitForTimeout(1000);

  // Seen: neither the next start nor the options put back show it again
  await page.evaluate("import('/src/ui/preferences.ts').then((p) => p.resetOptions())");
  await page.waitForTimeout(1000);
  await mansionsMenu(page);
  await expect(page.getByRole('button', { name: 'Novedades' })).toBeVisible();
  await expect(news(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Novedades' }).click();
  await expect(news(page).getByRole('button', { name: 'Entendido' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(news(page)).toHaveCount(0);
});

for (const viewport of [{ width: 568, height: 320 }, { width: 412, height: 915 }]) {
  test(`lays the news out at ${viewport.width}×${viewport.height}, with the largest text`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The sizes are set here');
    await page.setViewportSize(viewport);
    await mansionsMenu(page);
    await page.evaluate("import('/src/ui/preferences.ts').then((p) => p.setTextSize('larger'))");
    await page.getByRole('button', { name: 'Novedades' }).click();
    await expect(news(page).getByRole('heading')).toBeInViewport();
    await page.waitForTimeout(300);
    expect(await layoutFaults(page)).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('news.png') });
  });
}

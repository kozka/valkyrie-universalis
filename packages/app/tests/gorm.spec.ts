// Gorm, who recommends adventures on Descent's menu as Igor does on Mansions' (src/igor/hosts.ts), not in Valkyrie: a
// whole conversation up to the list, his mug, his naps, and his window on small screens with the largest text. In the
// tests' schematic mode (?schematic), with chance fixed.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const storeLists = join(dirname(fileURLToPath(import.meta.url)), '../../../referencias/valkyrie-store/D2E');
const PICTURE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test.use({ locale: 'es-ES' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript('Math.random = () => 0.5');
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    const headers = { 'access-control-allow-origin': '*' };
    const list = /valkyrie-store\/(?:refs\/heads\/)?master\/D2E\/(\w+Download)\.ini$/.exec(url);
    if (list !== null && existsSync(storeLists)) return route.fulfill({ body: readFileSync(join(storeLists, `${list[1]}.ini`)), headers });
    if (/\.(png|jpe?g)$/i.test(url)) return route.fulfill({ body: PICTURE, contentType: 'image/png', headers });
    return route.abort();
  });
});

async function menu(page: Page, game: RegExp): Promise<void> {
  await page.goto('/?schematic');
  await page.getByRole('button', { name: game }).click();
  await expect(page.locator('.splash')).toHaveCount(0);
}

const gorm = (page: Page) => page.getByRole('dialog', { name: 'Gorm' });
const mug = (page: Page) => page.getByRole('button', { name: 'Tocar la jarra de Gorm' });

test('recommends three adventures and takes the player to one', async ({ page }, testInfo) => {
  test.skip(!existsSync(storeLists), 'Needs referencias/valkyrie-store (node referencias/clonar.mjs)');
  await menu(page, /Descent/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: testInfo.outputPath('menu.png') });
  await page.getByRole('button', { name: 'Hablar con Gorm' }).click();
  await expect(gorm(page).locator('.igor-line')).toHaveCount(1);
  // His lines come one after another
  await expect(gorm(page).locator('.igor-line')).toHaveCount(3, { timeout: 10_000 });
  await page.screenshot({ path: testInfo.outputPath('greeting.png') });
  await gorm(page).getByRole('button', { name: 'Busco pelea.' }).click();
  await gorm(page).getByRole('button', { name: 'Tres' }).click();
  await gorm(page).getByRole('button', { name: 'Una sola partida' }).click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: testInfo.outputPath('question.png') });
  await gorm(page).locator('.igor-choice').first().click();
  await expect(gorm(page).locator('.igor-adventure')).toHaveCount(3);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: testInfo.outputPath('adventures.png') });
  const name = await gorm(page).locator('.igor-adventure-name').first().textContent();
  await gorm(page).getByRole('button', { name: 'Vamos a por ella' }).first().click();
  await expect(gorm(page)).toHaveCount(0);
  await expect(page.locator('.quest.card').filter({ hasText: name! })).toBeInViewport({ timeout: 15_000 });
});

test('drinks when his mug is pressed, until it is empty', async ({ page }, testInfo) => {
  await menu(page, /Descent/);
  await page.getByRole('button', { name: 'Hablar con Gorm' }).click();
  for (const [words, face] of [['¡Salud!', 'drink'], ['sigue siendo la primera', 'toast'], ['¡Otra!', 'laugh'], ['¿Tú no querías una aventura?', 'stern'], ['Está vacía', 'empty'], ['No la toques más', 'empty']] as const) {
    await mug(page).click();
    await expect(gorm(page)).toContainText(words);
    await expect(mug(page)).toHaveAttribute('data-face', face);
  }
  await expect(gorm(page)).not.toContainText('¡Salud!');
  await page.waitForTimeout(700);
  await page.screenshot({ path: testInfo.outputPath('empty.png') });
});

test('falls asleep when nobody answers, and wakes', async ({ page }, testInfo) => {
  await page.clock.install();
  await menu(page, /Descent/);
  await page.getByRole('button', { name: 'Hablar con Gorm' }).click();
  await expect(gorm(page).locator('.igor-line')).toHaveCount(3, { timeout: 15_000 });
  await expect(mug(page)).not.toHaveAttribute('data-face', 'asleep');
  await page.clock.fastForward(41_000);
  await expect(mug(page)).toHaveAttribute('data-face', 'asleep');
  await expect(gorm(page)).toContainText('seis monedas, Ñisk');
  await page.screenshot({ path: testInfo.outputPath('asleep.png') });
  await mug(page).click();
  await expect(mug(page)).not.toHaveAttribute('data-face', 'asleep');
  await expect(gorm(page)).not.toContainText('seis monedas, Ñisk');
  await page.keyboard.press('Escape');
  await expect(gorm(page)).toHaveCount(0);
});

test('leaves Mansions to Igor', async ({ page }, testInfo) => {
  await menu(page, /Las Mansiones de la Locura/);
  await page.getByRole('button', { name: 'Hablar con Igor' }).click();
  await expect(page.getByRole('dialog', { name: 'Igor' }).locator('.igor-line').first()).toBeVisible();
  await expect(mug(page)).toHaveCount(0);
  await page.waitForTimeout(700);
  await page.screenshot({ path: testInfo.outputPath('igor.png') });
  await expect(page.getByRole('button', { name: 'Hablar con Gorm' })).toHaveCount(0);
});

for (const viewport of [{ width: 568, height: 320 }, { width: 412, height: 915 }, { width: 1024, height: 768 }]) {
  test(`fits at ${viewport.width}×${viewport.height}, with the largest text`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'The sizes are set here');
    await page.setViewportSize(viewport);
    await menu(page, /Descent/);
    await page.evaluate("import('/src/ui/preferences.ts').then((p) => p.setTextSize('larger'))");
    await page.getByRole('button', { name: 'Hablar con Gorm' }).click();
    await gorm(page).getByRole('button', { name: 'Busco pelea.' }).click();
    for (const choice of ['Dos', 'Una sola partida']) await gorm(page).getByRole('button', { name: choice, exact: true }).click();
    await gorm(page).locator('.igor-choice').first().click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: testInfo.outputPath('small.png') });
    const faults = await page.evaluate(`(() => {
      const box = document.querySelector('.igor-window').getBoundingClientRect();
      const out = [...document.querySelectorAll('.igor-window > *, .igor-choice, .igor-log')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1;
      });
      const log = document.querySelector('.igor-log').getBoundingClientRect();
      return [...out.map((e) => e.className), ...(box.right > innerWidth + 1 || box.bottom > innerHeight + 1 ? ['window'] : []), ...(log.height < 60 ? ['log ' + log.height] : [])];
    })()`);
    expect(faults).toEqual([]);
  });
}

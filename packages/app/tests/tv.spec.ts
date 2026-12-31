// The game on a second screen (src/tv/): the window opened from the game's menu shows the board, the event's text and
// what comes after, follows the camera, can be closed and opened again in the middle of a game, and never gets the
// player's own menus. With WebGL, and with the page's own 3D for the receivers without it. Its own scenario, so it needs
// no download; Google Cast itself needs a television.
import { expect, test, type Page } from '@playwright/test';
import { menu, redPixels, start } from './fixtures/tvGame.ts';

test.use({ locale: 'es-ES' });
test.beforeEach(async ({ page }) => {
  await page.context().route('https://raw.githubusercontent.com/**', (route) => route.abort());
});

/** Opens the second screen from the window that sends the game. */
async function openTv(page: Page): Promise<Page> {
  const [tv] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Abrir en otra ventana' }).click()]);
  await tv.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('.tv-connected')).toContainText('fps', { timeout: 20_000 });
  await page.getByRole('dialog', { name: 'Enviar a la tele' }).getByRole('button', { name: 'Cerrar' }).click();
  return tv;
}

/** From Options, before a game. */
async function openTvBefore(page: Page): Promise<Page> {
  await page.getByRole('button', { name: 'Opciones' }).click();
  await page.getByRole('button', { name: 'Buscar la tele' }).click();
  const tv = await openTv(page);
  await expect(tv.locator('#waiting-text')).toHaveText('Esperando la partida');
  await page.locator('.button.back').click();
  return tv;
}

test('shows the game in another window, and goes on when it is opened again', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'A phone has no second window');
  await menu(page);
  const tv = await openTvBefore(page);
  await start(page);
  await expect(tv.locator('.event-window')).toContainText('La lluvia golpea el callejón.');
  await expect(tv.locator('.event-buttons')).toContainText('Continuar');
  await tv.screenshot({ path: testInfo.outputPath('01-start.png') });

  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tv.locator('.event-window')).toContainText('una ficha de Búsqueda');
  await expect(tv.locator('.event-window i, .event-window em')).toHaveText('Callejón');
  await expect(tv.locator('.quest-ui')).toContainText('Un rótulo del autor');
  // The scenario's own picture is drawn, which the television did not have
  await expect.poll(() => redPixels(tv)).toBeGreaterThan(500);
  await tv.waitForTimeout(1500);
  await tv.screenshot({ path: testInfo.outputPath('02-placed.png') });
  await page.screenshot({ path: testInfo.outputPath('02-device.png') });

  // The board without windows; the player's menu stays on the device
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tv.locator('.event-window')).toContainText('Nada más que hacer.');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tv.locator('.event-window')).toHaveCount(0);
  await expect(tv.locator('.phase-name')).toBeVisible();
  await page.getByRole('button', { name: 'Menú', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Enviar a la tele' })).toBeVisible();
  await tv.waitForTimeout(400);
  await expect(tv.locator('.event-window')).toHaveCount(0);
  await expect(tv.locator('.menu-button')).toHaveCount(0);

  // Closed and opened again in the middle of the game, it shows how the game is now
  await tv.close();
  await page.getByRole('button', { name: 'Enviar a la tele' }).click();
  await expect(page.locator('.tv-connected')).toHaveCount(0);
  const again = await openTv(page);
  await expect.poll(() => redPixels(again)).toBeGreaterThan(500);
  await expect(again.locator('.phase-name')).toBeVisible();
  await expect(again.locator('.quest-ui')).toContainText('Un rótulo del autor');
  await again.waitForTimeout(1200);
  await again.screenshot({ path: testInfo.outputPath('03-board.png') });
});

test('draws the board without WebGL', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'A phone has no second window');
  await menu(page);
  const tv = await openTvBefore(page);
  // Loaded again, it also shows that the television asks for the game by itself
  await tv.addInitScript('HTMLCanvasElement.prototype.getContext = () => null');
  await tv.reload();
  await start(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tv.locator('.event-window')).toContainText('una ficha de Búsqueda');
  await expect(tv.locator('.tv-plane img')).toHaveCount(5);
  await expect.poll(() => redPixels(tv)).toBeGreaterThan(500);
  await tv.waitForTimeout(1500);
  await tv.screenshot({ path: testInfo.outputPath('plain.png') });
});

/** How long each of the sounds the television has played by itself is, and where its music goes. */
const WATCH = `{
  window.effects = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.effects.push(this.buffer.duration);
    start.apply(this, args);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    window.music = this;
    return play.call(this);
  };
}`;

/** Whether this device sounds. */
function loud(page: Page): Promise<number> {
  return page.evaluate<number>(`import('/src/audio/webAudio.ts').then(async (audio) => (await import('/src/audio/speakers.ts')).speakers(audio.audioContext()).gain.value)`);
}

test('sounds on the television and not on the device', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'A phone has no second window');
  await menu(page);
  const tv = await openTvBefore(page);
  await tv.addInitScript(WATCH);
  await tv.reload();
  await tv.locator('body').click();
  await expect(tv.locator('body')).toHaveAttribute('data-sound', 'on', { timeout: 10_000 });
  await expect.poll(() => loud(page)).toBe(0);
  await start(page);
  // The effect comes before its event, so that it plays with it
  await tv.waitForTimeout(2000);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => tv.evaluate<number[]>('window.effects')).toEqual([expect.closeTo(0.4, 1)]);
  await expect.poll(() => tv.evaluate<number>('window.music?.currentTime ?? 0'), { timeout: 15_000 }).toBeGreaterThan(1);
  const [here, there] = await Promise.all([
    page.evaluate<number>(`import('/src/audio/webAudio.ts').then((audio) => audio.musicNow().at)`),
    tv.evaluate<number>('window.music.currentTime'),
  ]);
  expect(Math.abs(here - there)).toBeLessThan(1);

  // Chosen on the device, it sounds there; and also when the television goes
  await page.evaluate(`import('/src/tv/TvWindow.tsx').then((tv) => tv.openTv())`);
  await page.getByRole('switch', { name: 'Sonido en la tele' }).click();
  await expect.poll(() => loud(page)).toBe(1);
  await expect.poll(() => tv.evaluate<boolean>('window.music.paused')).toBe(true);
  await page.getByRole('switch', { name: 'Sonido en la tele' }).click();
  await expect.poll(() => loud(page)).toBe(0);
  await expect.poll(() => tv.evaluate<boolean>('window.music.paused')).toBe(false);
  await tv.close();
  await expect.poll(() => loud(page)).toBe(1);
});

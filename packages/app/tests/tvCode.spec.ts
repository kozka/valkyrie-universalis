// The game on a television by the code it shows (src/tv/codeLink.ts): the television's page in a browser of its own, with
// the browser's real WebRTC between the two and PeerJS's server inside the test (fixtures/peerServer.ts).
import { expect, test as base, type Browser, type Page } from '@playwright/test';
import { menu, redPixels, start } from './fixtures/tvGame.ts';
import { PeerServer } from './fixtures/peerServer.ts';

const path = process.env.PW_CHROMIUM_PATH;
const test = base.extend<{ server: PeerServer }>({
  server: async ({ context }, use) => {
    const server = new PeerServer();
    await server.serve(context);
    await use(server);
  },
});
// The names that hide a computer's address need the network's multicast, which a test machine may not have
test.use({ locale: 'es-ES', launchOptions: { ...(path ? { executablePath: path } : {}), args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] } });
test.beforeEach(async ({ page }) => {
  await page.context().route('https://raw.githubusercontent.com/**', (route) => route.abort());
});

/** A television: another browser, with nothing of the first. */
async function television(browser: Browser, server: PeerServer, locale = 'es-ES'): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale });
  await server.serve(context);
  const tv = await context.newPage();
  await tv.goto('/tv.html');
  return tv;
}

/** A picture of the television can take three seconds while two browsers draw without a graphics card. */
const SLOW = { timeout: 25_000 };

async function codeOf(tv: Page): Promise<string> {
  await expect(tv.locator('#pairing-code')).toHaveText(/^[2-9A-Z]{3} [2-9A-Z]{3}$/, { timeout: 40_000 });
  return tv.locator('#pairing-code').innerText();
}

async function openWindow(page: Page): Promise<void> {
  await page.evaluate(`import('/src/tv/TvWindow.tsx').then((tv) => tv.openTv())`);
}

async function join(page: Page, code: string): Promise<void> {
  await page.locator('#tv-code').fill(code);
  await page.getByRole('button', { name: 'Conectar', exact: true }).click();
}

async function connected(page: Page): Promise<void> {
  await expect(page.locator('.tv-connected')).toContainText('fps', { timeout: 30_000 });
}

async function closeWindow(page: Page): Promise<void> {
  await page.getByRole('dialog', { name: 'Enviar a la tele' }).getByRole('button', { name: 'Cerrar' }).click();
}

test('shows the game on a television by its code, and comes back when either is cut', async ({ page, browser, server }, testInfo) => {
  test.setTimeout(150_000);
  const tv = await television(browser, server);
  const code = await codeOf(tv);
  await expect(tv.locator('#pairing-hint')).toContainText('escribe este código');
  await tv.screenshot({ path: testInfo.outputPath('01-code.png') });

  await menu(page);
  await openWindow(page);
  // As a person types it
  await join(page, code.toLowerCase().replace(' ', '-'));
  await connected(page);
  await expect(page.locator('.tv-connected')).toContainText(`Enviando a la tele ${code}`);
  await page.screenshot({ path: testInfo.outputPath('02-window.png') });
  await expect(tv.locator('#pairing')).toBeHidden();
  await expect(tv.locator('#waiting-text')).toHaveText('Esperando la partida');
  await closeWindow(page);

  await start(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tv.locator('.event-window')).toContainText('una ficha de Búsqueda');
  await expect.poll(() => redPixels(tv), SLOW).toBeGreaterThan(500);
  await tv.screenshot({ path: testInfo.outputPath('03-game.png') });

  // PeerJS's server is not needed for the game to go on
  await server.fall();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tv.locator('.event-window')).toContainText('Nada más que hacer.');
  server.silent = false;

  // The television's page loaded again keeps its code, and the game comes back by itself
  await tv.reload();
  await expect(tv.locator('.event-window')).toContainText('Nada más que hacer.', { timeout: 60_000 });
  await expect.poll(() => redPixels(tv), SLOW).toBeGreaterThan(500);

  // The device goes: the code again, and the same one
  await page.reload();
  await expect(tv.locator('#pairing')).toBeVisible();
  expect(await codeOf(tv)).toBe(code);
  await expect(tv.locator('.tv-waiting')).toHaveCSS('opacity', '1');

  // It remembers the code, and stops when it is told to
  await openWindow(page);
  await expect(page.locator('#tv-code')).toHaveValue(code);
  await page.getByRole('button', { name: 'Conectar', exact: true }).click();
  await connected(page);
  await page.getByRole('button', { name: 'Dejar de enviar' }).click();
  await expect(page.locator('.tv-connected')).toHaveCount(0);
  expect(await codeOf(tv)).toBe(code);
});

test('says what is wrong: the code, the server, and a television that is taken', async ({ page, browser, server }) => {
  test.setTimeout(120_000);
  const tv = await television(browser, server, 'fr-FR');
  const code = await codeOf(tv);
  await expect(tv.locator('#pairing-hint')).toContainText('saisissez ce code');
  await menu(page);
  await openWindow(page);
  const problem = page.locator('.tv-window .problem');
  await join(page, 'ABC');
  await expect(problem).toContainText('Ninguna tele muestra ese código');
  await join(page, 'ZZZZZZ');
  await expect(problem).toContainText('Ninguna tele muestra ese código', { timeout: 15_000 });

  await join(page, code);
  await connected(page);
  const context = await browser.newContext({ locale: 'es-ES', storageState: await page.context().storageState() });
  await server.serve(context);
  const second = await context.newPage();
  await menu(second);
  await openWindow(second);
  await join(second, code);
  await expect(second.locator('.tv-window .problem')).toContainText('otro aparato', { timeout: 15_000 });
  await expect(page.locator('.tv-connected')).toContainText('fps');

  server.silent = true;
  await join(second, code);
  await expect(second.locator('.tv-window .problem')).toContainText('no responde', { timeout: 20_000 });
});

test('a television whose code is taken shows another', async ({ browser, server }) => {
  const tv = await television(browser, server);
  const code = await codeOf(tv);
  const context = await browser.newContext({ locale: 'es-ES' });
  await context.addInitScript(`if (localStorage.getItem('universalis.tvPairing') === null) localStorage.setItem('universalis.tvPairing', '${JSON.stringify({ code: code.replace(' ', ''), token: 'other' })}')`);
  await server.serve(context);
  const second = await context.newPage();
  await second.goto('/tv.html');
  expect(await codeOf(second)).not.toBe(code);
});

/** A browser with a Spanish voice that says when it begins and ends, or with none; what it reads is in window.said. */
const voices = (some: boolean) => `{
  window.said = [];
  const list = ${some} ? [{ name: 'Voz', lang: 'es-ES', default: true, localService: true, voiceURI: 'voz' }] : [];
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  Object.defineProperty(window, 'speechSynthesis', { value: {
    speaking: false, pending: false, paused: false, getVoices: () => list, addEventListener() {}, removeEventListener() {}, resume() {},
    cancel() { window.cancelled = true; },
    speak(u) { window.said.push(u.text); setTimeout(() => { u.onstart?.({}); setTimeout(() => u.onend?.({}), window.long ? 60000 : 300); }, 50); },
  } });
}`;
const said = (page: Page) => page.evaluate<string[]>('window.said');

test('a text is read aloud on the television when it has voices, and on the device when it has not', async ({ page, browser, server }, testInfo) => {
  test.setTimeout(150_000);
  await page.addInitScript(voices(true));
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'es-ES' });
  await context.addInitScript(voices(true));
  await server.serve(context);
  const tv = await context.newPage();
  await tv.goto('/tv.html');
  const code = await codeOf(tv);
  await tv.locator('body').click();
  await menu(page);
  await openWindow(page);
  await join(page, code);
  await connected(page);
  await expect(page.locator('.tv-window')).not.toContainText('Deepgram');
  await closeWindow(page);
  await start(page);
  const read = page.locator('.event-window .read-aloud');
  // It may have read the window by itself; pressed, it does again
  await tv.evaluate('window.said = []; window.long = true');
  if ((await read.getAttribute('aria-pressed')) === 'true') await read.click();
  await read.click();
  await expect.poll(() => said(tv)).not.toEqual([]);
  expect(await said(page)).toEqual([]);
  await tv.evaluate('window.cancelled = false');
  await read.click();
  await expect.poll(() => tv.evaluate<boolean>('window.cancelled')).toBe(true);

  // It goes while it reads: the device takes over
  await read.click();
  await expect.poll(async () => (await said(tv)).length).toBeGreaterThan(1);
  await context.close();
  await expect.poll(() => said(page), { timeout: 40_000 }).not.toEqual([]);

  // One without voices: it is said, and the device reads
  const mute = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'es-ES' });
  await mute.addInitScript(voices(false));
  await server.serve(mute);
  const second = await mute.newPage();
  await second.goto('/tv.html');
  const other = await codeOf(second);
  await second.locator('body').click();
  await openWindow(page);
  await join(page, other);
  await expect(page.locator('.tv-window')).toContainText('Deepgram', { timeout: 30_000 });
  await closeWindow(page);

  // Told also where it happens, and not again once understood
  const tip = page.locator('.voice-tip');
  if ((await read.getAttribute('aria-pressed')) === 'true') await read.click();
  await read.click();
  await expect(tip).toContainText('Esta voz suena aquí y no en la tele');
  await expect(second.locator('.voice-tip')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('tip.png') });
  await tip.getByRole('button', { name: 'Cambiar la voz' }).click();
  await expect(tip).toHaveCount(0);
  await expect(page.locator('#voice')).toBeInViewport();
  await expect(page.locator('.voice-options')).toContainText('¿No suena');
});

test('an online voice is heard on the television', async ({ page, browser, server }) => {
  const tv = await television(browser, server);
  const code = await codeOf(tv);
  await tv.locator('body').click();
  await tv.evaluate(`{
    window.played = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { window.played += this.buffer.duration; start.apply(this, args); };
  }`);
  await menu(page);
  await openWindow(page);
  await join(page, code);
  await connected(page);
  await page.evaluate(`import('/src/ui/pcmPlayer.ts').then(({ PcmPlayer }) => new PcmPlayer(24000).push(new Uint8Array(24000 * 2 * 3)))`);
  await expect.poll(() => tv.evaluate<number>('window.played')).toBeCloseTo(3, 1);
});

test('a browser that cannot read says so when it is asked to', async ({ page }, testInfo) => {
  await page.addInitScript('delete window.speechSynthesis; delete Window.prototype.speechSynthesis');
  await menu(page);
  await start(page);
  await expect(page.locator('.voice-tip')).toHaveCount(0);
  await page.locator('.event-window .read-aloud').click();
  await expect(page.locator('.voice-tip')).toContainText('El navegador no ha podido leerlo');
  await page.screenshot({ path: testInfo.outputPath('silent.png') });
  await page.getByRole('button', { name: 'Entendido' }).click();
  await expect(page.locator('.voice-tip')).toHaveCount(0);
});

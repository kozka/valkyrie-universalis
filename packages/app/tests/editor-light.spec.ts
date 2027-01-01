// How the editor's map is lit (editor/mapLight.ts): everything as a game shows it with nothing chosen; the chosen piece
// with an outline and the rest a little darker, what an event adds and removes with outlines of their own, and a thin
// one under the pointer. In development or while the editor is open to try, and on a computer only (editor.spec.ts).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import type { BoardProbe } from '../src/board/probe.ts';
import { EDITOR_PREVIEW } from '../editorPreview.ts';
import { pressEditor } from './fixtures/editor.ts';

type Probed = { universalisBoard: BoardProbe };

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const engineUrl = `/@fs/${join(root, 'packages/engine/src/index.ts').replaceAll('\\', '/').replace(/^\//, '')}`;

test.use({ locale: 'es-ES' });

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone' && EDITOR_PREVIEW, 'While it is open to try, the editor opens on a computer only');
  await page.route('https://raw.githubusercontent.com/**', (route) => route.abort());
});

const files = {
  'quest.ini': '[Quest]\r\nformat=21\r\ntype=MoM\r\ndefaultlanguage=English\r\n\r\n[QuestText]\r\nLocalization.English.txt\r\n\r\n[QuestData]\r\nevents.ini\r\ntiles.ini\r\ntokens.ini\r\n',
  'events.ini':
    '[EventStart]\r\ntrigger=EventStart\r\nbuttons=1\r\nadd=TileA TokenA\r\noperations=$end,=,1\r\n\r\n[EventDoor]\r\nbuttons=1\r\nadd=TileB TokenB\r\nremove=TokenA\r\n\r\n[EventTalk]\r\nbuttons=1\r\n',
  'tiles.ini': '[TileA]\r\nxposition=0\r\nyposition=0\r\nside=TileSideHall1\r\n\r\n[TileB]\r\nxposition=7\r\nyposition=0\r\nside=TileSideDiningRoom\r\n',
  'tokens.ini':
    '[TokenA]\r\nxposition=1.75\r\nyposition=-1.75\r\ntype=TokenSearch\r\nbuttons=1\r\n\r\n[TokenB]\r\nxposition=8.75\r\nyposition=-1.75\r\ntype=TokenExplore\r\nbuttons=1\r\n',
  'Localization.English.txt': '.,English\r\nquest.name,Lights\r\nEventStart.text,The end\r\nEventStart.button1,Close\r\nEventDoor.button1,Go\r\nEventTalk.button1,Go\r\n',
};

async function openLights(page: Page): Promise<void> {
  await page.goto('/?schematic');
  await page.getByRole('button', { name: /Las Mansiones de la Locura/ }).click();
  await pressEditor(page);
  const buffer = Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))));
  await page.locator('input[type=file][accept=".valkyrie,.zip"]').setInputFiles({ name: 'Lights.valkyrie', mimeType: 'application/zip', buffer });
  await page.getByRole('button', { name: /Lights/ }).click();
  await expect(page.locator('#editor-props-title')).toHaveText('Lights');
}

test('lights the map for what is chosen, and outlines it, what it adds and removes and what is under the pointer', async ({ page }) => {
  // A shader the browser does not take only says so there
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && message.text().includes('ERROR: 0:') && errors.push(message.text()));
  await openLights(page);
  const list = page.locator('.editor-components');
  const choose = (name: string) => list.getByRole('button', { name }).click();
  const outlined = () => page.evaluate(() => (globalThis as unknown as Probed).universalisBoard.outlined!());
  /** The opacity of TileA, TileB, TokenA and TokenB as drawn, once they have faded. */
  const light = () =>
    page.evaluate(async (url) => {
      const { Game } = (await import(url)) as typeof import('@universalis/engine');
      const { boardItems } = Game.get().currentQuest!;
      return ['TileA', 'TileB', 'TokenA', 'TokenB'].map((name) => Number(boardItems.get(name)!.getColor().a.toFixed(2)));
    }, engineUrl);

  // Nothing chosen, or something with no place on the map: all of it lit
  await expect.poll(light).toEqual([1, 1, 1, 1]);
  expect(await outlined()).toEqual({});
  await choose('EventTalk');
  await expect.poll(light).toEqual([1, 1, 1, 1]);

  // A tile with what lies on it; a token, whose tile darkens less
  await choose('TileA');
  await expect.poll(light).toEqual([1, 0.62, 1, 0.62]);
  await expect.poll(outlined).toEqual({ TileA: 'chosen' });
  await choose('TokenB');
  await expect.poll(light).toEqual([0.62, 0.85, 0.62, 1]);

  // What an event puts on the board and takes away, though it has no place itself
  await choose('EventDoor');
  await expect.poll(light).toEqual([0.85, 1, 1, 1]);
  await expect.poll(outlined).toEqual({ TokenA: 'removed', TileB: 'added', TokenB: 'added' });

  // The focus, from its button or with L, and kept
  await choose('TokenA');
  const focus = page.getByRole('toolbar', { name: 'Herramientas del mapa' }).getByRole('button', { name: /^Foco/ });
  await expect(focus).toHaveAccessibleName('Foco: suave');
  await focus.click();
  await expect(focus).toHaveAccessibleName('Foco: fuerte');
  await expect.poll(light).toEqual([0.65, 0.3, 1, 0.3]);
  await page.keyboard.press('l');
  await expect(focus).toHaveAccessibleName('Foco: sin apagar');
  await expect.poll(light).toEqual([1, 1, 1, 1]);
  await expect.poll(outlined).toEqual({ TokenA: 'chosen' });
  await page.keyboard.press('l');
  await expect(focus).toHaveAccessibleName('Foco: suave');

  // Under the pointer, what a click would choose; it goes when the pointer leaves
  await page.keyboard.press('f');
  const at = await page.evaluate(() => (globalThis as unknown as Probed).universalisBoard.pointOnPage(8.75, -1.75));
  await page.mouse.move(at.x, at.y);
  await expect.poll(outlined).toEqual({ TokenA: 'chosen', TokenB: 'hover' });
  await page.mouse.click(at.x, at.y);
  await page.mouse.move(at.x + 2, at.y);
  await expect.poll(outlined).toEqual({ TokenB: 'chosen' });
  const under = await page.evaluate(() => (globalThis as unknown as Probed).universalisBoard.pointOnPage(12, -5));
  await page.mouse.move(under.x, under.y);
  await expect.poll(outlined).toEqual({ TokenB: 'chosen', TileB: 'hover' });
  await page.locator('#editor-props-title').hover();
  await expect.poll(outlined).toEqual({ TokenB: 'chosen' });

  // Turned, it stays lit and outlined, and the rest as it was
  await page.keyboard.press('r');
  await expect.poll(light).toEqual([0.62, 0.85, 0.62, 1]);
  await expect.poll(outlined).toEqual({ TokenB: 'chosen' });
  expect(errors).toEqual([]);
});

test("chooses a tile by what is seen of it, not by its picture's rectangle, turned too", async ({ page }) => {
  await page.goto('/?schematic');
  // Two pictures of 4 × 4 squares in the same place: an L along the left and the bottom, and the corner it leaves, with a gap between
  const [ell, corner] = await page.evaluate(() => {
    // The tests are checked without the browser's types
    const { document } = globalThis as unknown as { document: { createElement(name: string): any } };
    return [
      [[0, 0, 105, 420], [0, 315, 420, 105]],
      [[210, 0, 210, 210]],
    ].map((parts) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 420;
      const context = canvas.getContext('2d');
      context.fillStyle = '#886644';
      for (const [x, y, w, h] of parts) context.fillRect(x, y, w, h);
      return canvas.toDataURL('image/png').split(',')[1] as string;
    });
  });
  await page.getByRole('button', { name: /Descent/ }).click();
  await pressEditor(page, 'Editar Aventura');
  const tile = (name: string, picture: string) => `[${name}]\r\ncustomImage=${picture}\r\nxposition=0\r\nyposition=0\r\n\r\n`;
  const buffer = Buffer.from(
    zipSync({
      'quest.ini': strToU8('[Quest]\r\nformat=21\r\ntype=D2E\r\ndefaultlanguage=English\r\n\r\n[QuestText]\r\nLocalization.English.txt\r\n\r\n[QuestData]\r\ntiles.ini\r\n'),
      'tiles.ini': strToU8(tile('TileEll', 'ell.png') + tile('TileCorner', 'corner.png')),
      'ell.png': Buffer.from(ell!, 'base64'),
      'corner.png': Buffer.from(corner!, 'base64'),
      'Localization.English.txt': strToU8('.,English\r\nquest.name,Shapes\r\n'),
    }),
  );
  await page.locator('input[type=file][accept=".valkyrie,.zip"]').setInputFiles({ name: 'Shapes.valkyrie', mimeType: 'application/zip', buffer });
  await page.getByRole('button', { name: /Shapes/ }).click();
  const title = page.locator('#editor-props-title');
  await expect(title).toHaveText('Shapes');
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Probed).universalisBoard.pictured().length)).toBe(2);
  // Until the pictures, and where they go when they turn, are on the map
  const width = () =>
    page.evaluate(() => {
      const { pointOnPage } = (globalThis as unknown as Probed).universalisBoard;
      return pointOnPage(1, 0).x - pointOnPage(0, 0).x;
    });
  while ((await width()) > 45) {
    const before = await width();
    await page.getByRole('toolbar', { name: 'Herramientas del mapa' }).getByRole('button', { name: 'Alejar' }).click();
    await expect.poll(width).toBeLessThan(before);
    await page.waitForTimeout(300);
  }

  /** Clicks a point of a tile's picture, from -1 to 1 from its middle, right and up before its turn. */
  const click = async (name: string, right: number, up: number) => {
    const at = await page.evaluate(
      async ([url, n, r, u]) => {
        const { Game } = (await import(url as string)) as typeof import('@universalis/engine');
        const object = Game.get().currentQuest!.boardItems.get(n as string)!.unityObject!;
        const { position, rotation } = object.transform;
        const [x, y] = [(Number(r) * object.image!.sizeDelta.x) / 2, (Number(u) * object.image!.sizeDelta.y) / 2];
        const [cos, sin] = [Math.cos((rotation * Math.PI) / 180), Math.sin((rotation * Math.PI) / 180)];
        return (globalThis as unknown as Probed).universalisBoard.pointOnPage(position.x + x * cos - y * sin, position.y + x * sin + y * cos);
      },
      [engineUrl, name, right, up] as const,
    );
    await page.mouse.click(at.x, at.y);
  };

  await click('TileEll', -0.75, 0.5);
  await expect(title).toHaveText('TileEll');
  await click('TileEll', 0.5, 0.5);
  await expect(title).toHaveText('TileCorner');
  await click('TileEll', 0.5, -0.75);
  await expect(title).toHaveText('TileEll');
  // Between the two, inside both rectangles: the table, which is the scenario
  await click('TileEll', -0.25, -0.25);
  await expect(title).toHaveText('Shapes');

  // A quarter turn: what is empty of it turns with it
  await click('TileEll', -0.75, 0.5);
  await expect(title).toHaveText('TileEll');
  await page.keyboard.press('r');
  await click('TileEll', 0.5, 0.5);
  await expect(title).toHaveText('Shapes');
  await click('TileEll', 0.5, -0.75);
  await expect(title).toHaveText('TileEll');
});

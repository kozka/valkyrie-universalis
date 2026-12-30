// The editor's templates in a real browser (Templates.tsx, templates.ts), in development builds only, or while it is
// open to try: some added, by their button or dropped on the map, with what they were asked; what they wrote, which the
// checks find nothing wrong in and one Undo takes back; a screen played in a test; and every template of each game, one
// after another, in a scenario with nothing but two tiles. In the tests' schematic mode (?schematic). DooM's need the
// downloads (node referencias/descargar-escenarios.mjs).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { BoardProbe } from '../src/board/probe.ts';
import { EDITOR_PREVIEW } from '../editorPreview.ts';
import { pickFrom, pressEditor } from './fixtures/editor.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const doomPack = join(root, 'referencias/descargas/D2E/packs/DooM.valkyrieContentPack');
const packList = join(root, 'referencias/valkyrie-store/D2E/contentPacksManifestDownload.ini');

type Probed = { universalisBoard?: BoardProbe };

test.use({ locale: 'es-ES' });

test.beforeEach(async ({ page }, testInfo) => {
  // While the editor is open to try, a phone does not open it (editor-preview.spec.ts)
  test.skip(testInfo.project.name === 'phone' && EDITOR_PREVIEW, 'While it is open to try, the editor opens on a computer only');
  await page.route('https://raw.githubusercontent.com/**', (route) => route.abort());
});

/** A scenario with its start, a tile the start shows and another that nothing shows yet. */
function scenario(type: 'MoM' | 'D2E', sides: [string, string]): Buffer {
  const events = [
    '[EventStart]', 'trigger=EventStart', 'buttons=1', 'event1=', 'add=TileFirst', '',
    '[TileFirst]', `side=${sides[0]}`, 'xposition=0', 'yposition=0', '',
    '[TileBehind]', `side=${sides[1]}`, 'xposition=7', 'yposition=0', '',
  ];
  return Buffer.from(
    zipSync({
      'quest.ini': strToU8(`[Quest]\r\nformat=21\r\ntype=${type}\r\ndefaultlanguage=English\r\nminhero=1\r\nmaxhero=4\r\n\r\n[QuestText]\r\nLocalization.English.txt\r\n\r\n[QuestData]\r\nevents.ini\r\n`),
      'events.ini': strToU8(events.join('\r\n')),
      'Localization.English.txt': strToU8('.,English\r\nquest.name,Templated\r\nquest.synopsys,A test\r\nEventStart.text,Welcome\r\nEventStart.button1,Go\r\n'),
    }),
  );
}

async function open(page: Page, game: RegExp, entry: string, file: Buffer): Promise<void> {
  await page.goto('/?schematic');
  await page.getByRole('button', { name: game }).click();
  await pressEditor(page, entry);
  await page.locator('input[type=file][accept=".valkyrie,.zip"]').setInputFiles({ name: 'Templated.valkyrie', mimeType: 'application/zip', buffer: file });
  await page.getByRole('button', { name: /Templated/ }).first().click();
  await page.getByRole('tab', { name: 'Plantillas' }).click();
}

const card = (page: Page, name: string) => page.locator('.editor-templates li').filter({ has: page.getByText(name, { exact: true }) });

/** Opens a template's questions, answers them and adds it. */
async function add(page: Page, name: string, answer?: (form: ReturnType<typeof card>) => Promise<unknown>): Promise<void> {
  const item = card(page, name);
  await item.locator('.editor-template').click();
  await answer?.(item);
  await item.getByRole('button', { name: 'Añadir' }).click();
  await expect(page.getByRole('status')).toContainText(`${name}: `);
}

/** What Export writes: its files' texts, by name. */
async function exported(page: Page): Promise<Record<string, string>> {
  await page.getByRole('button', { name: 'Archivo', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Exportar' }).click()]);
  return Object.fromEntries(Object.entries(unzipSync(new Uint8Array(readFileSync((await download.path())!)))).map(([n, b]) => [n.substring(n.lastIndexOf('/') + 1), strFromU8(b)]));
}

async function save(page: Page): Promise<void> {
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Sin guardar')).toHaveCount(0);
}

/** The checks say nothing breaks or goes wrong but, of what the author has to lead to, that nothing starts it yet. */
async function nothingWrong(page: Page, toLink: RegExp): Promise<void> {
  const bottom = page.locator('.editor-bottom');
  await expect(bottom).toContainText('Sugerencias');
  await expect(bottom).not.toContainText('Rompen Valkyrie');
  const wrong = bottom.locator('li').filter({ hasText: /Nada lo lanza|Ningún evento lo pone/ });
  for (const text of await wrong.allInnerTexts()) expect(text).toMatch(toLink);
  const count = await wrong.count();
  if (count === 0) await expect(bottom).not.toContainText('No harán lo que quería el autor');
  else await expect(bottom).toContainText(`No harán lo que quería el autor (${count})`);
}

test('adds the templates of Mansions, wired and with nothing wrong, and plays them', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, /Las Mansiones de la Locura/, 'Editar Escenario', scenario('MoM', ['TileSideAlley1', 'TileSideAlley2']));

  // A name of the author's, with the room behind the door and a key that the search then can give
  await add(page, 'Explorar una sala', async (form) => {
    await form.getByLabel('Nombre').fill('Sala secreta');
    await expect(form.getByText('En los nombres: SalaSecreta')).toBeVisible();
    await form.getByLabel('Cómo se abre').selectOption('both');
    await form.getByLabel('TileBehind').check();
    await expect(form.getByLabel('TileFirst')).toHaveCount(0);
    await pickFrom(form.getByRole('combobox', { name: 'Monstruos detrás' }), 'MonsterCultist');
  });
  // Its component is the one chosen; and one Undo takes all of it back
  await expect(page.locator('.editor-props')).toContainText('TokenSalaSecreta');
  await page.getByRole('tab', { name: 'Componentes' }).click();
  const list = page.locator('.editor-components');
  await expect(list).toContainText('EventSalaSecreta_abrir');
  await page.keyboard.press('Control+z');
  await expect(list).not.toContainText('SalaSecreta');
  await page.keyboard.press('Control+y');
  await expect(list).toContainText('EventSalaSecreta_abrir');
  await page.getByRole('tab', { name: 'Plantillas' }).click();

  await add(page, 'Registrar algo', async (form) => {
    await form.getByLabel('Prueba').selectOption('observation');
    await form.getByLabel('Qué se encuentra').selectOption({ label: 'La llave de SalaSecreta' });
  });
  // Another takes other names
  await add(page, 'Registrar algo', (form) => form.getByLabel('Qué se encuentra').selectOption('item'));
  await add(page, 'Hablar con alguien', (form) => form.getByLabel('Preguntas').selectOption('3'));
  await add(page, 'Finales');
  await add(page, 'Prólogo');
  await add(page, 'Escena o final');

  // Dropped on the map, it asks there and goes where it was dropped
  const at = await page.evaluate(() => (globalThis as unknown as Probed).universalisBoard!.pointOnPage(3, 2));
  await page.evaluate(`(({ x, y }) => {
    const data = new DataTransfer();
    const cards = [...document.querySelectorAll('.editor-template')];
    const card = cards.find((c) => c.textContent.includes('Carta o documento'));
    card.dispatchEvent(new DragEvent('dragstart', { dataTransfer: data, bubbles: true }));
    const target = document.elementFromPoint(x, y);
    for (const type of ['dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true, clientX: x, clientY: y }));
    card.dispatchEvent(new DragEvent('dragend', { dataTransfer: data, bubbles: true }));
  })(${JSON.stringify(at)})`);
  await card(page, 'Carta o documento').getByRole('button', { name: 'Añadir' }).click();

  await save(page);
  await nothingWrong(page, /^Event(Final|Escena)_?/);
  const files = await exported(page);
  const ini = Object.values(files).join('\n').replaceAll('\r', '');
  expect(ini).toMatch(/\[TokenSalaSecreta\][^[]*event1=EventSalaSecreta_abrir\n[^[]*event2=EventSalaSecreta_forzar/);
  expect(ini).toMatch(/\[EventSalaSecreta_abrir\][^[]*add=TileBehind/);
  expect(ini).toMatch(/\[EventEscritorio_exito\][^[]*operations=llave_SalaSecreta,=,1/);
  expect(ini).toContain('[QItemEscritorio2]');
  expect(ini).toMatch(/\[TokenCarta\][^[]*xposition=3\.5\n[^[]*yposition=1\.75/);
  expect(files['Localization.Spanish.txt']).toContain('UIPrologo_texto.uitext');
  expect(files['Localization.English.txt']).toContain('Write here how the story begins');

  // Played: the prologue first, and what the scenario began with after it
  await page.getByRole('button', { name: 'Guardar y Probar' }).click();
  await page.getByRole('group', { name: 'Número de Investigadores' }).getByRole('button', { name: 'Iniciar' }).click();
  await page.getByRole('button', { name: 'Terminado' }).click();
  await expect(page.locator('[data-quest-ui="UIPrologo_texto"]')).toContainText('Escribe aquí cómo empieza la historia');
  await expect(page.getByText('Welcome')).toHaveCount(0);
  await page.locator('[data-quest-ui="UIPrologo_seguir"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Welcome')).toBeVisible();
  await expect(page.locator('[data-quest-ui]')).toHaveCount(0);
});

test('adds the templates of Descent, a locked door that a chest opens and a boss', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, /Descent/, 'Editar Aventura', scenario('D2E', ['TileSide1A', 'TileSide2A']));
  await add(page, 'Puerta cerrada', async (form) => {
    await form.getByLabel('Prueba').selectOption('awareness');
    await form.getByLabel('Girada 90°').check();
    await form.getByLabel('TileBehind').check();
  });
  await add(page, 'Puerta normal');
  await add(page, 'Buscar', (form) => form.getByLabel('Qué se encuentra').selectOption({ label: 'La llave de Cripta' }));
  await add(page, 'Jefe', async (form) => {
    await form.getByLabel('Nombre').fill('Gran Garrok');
    await pickFrom(form.getByRole('combobox', { name: 'Monstruo' }), 'MonsterGoblinArcher');
  });
  await save(page);
  await nothingWrong(page, /^SpawnGranGarrok/);
  const ini = Object.values(await exported(page)).join('\n').replaceAll('\r', '');
  expect(ini).toMatch(/\[DoorCripta_cerrada\][^[]*color=red/);
  expect(ini).toMatch(/\[EventCripta_cede\][^[]*add=DoorCripta\nremove=DoorCripta_cerrada/);
  expect(ini).toMatch(/\[EventBusqueda_abrir\][^[]*operations=llave_Cripta,=,1/);
  expect(ini).toMatch(/\[EventGranGarrok_victoria\][^[]*trigger=DefeatedUniqueSpawnGranGarrok/);
});

for (const [game, type, sides] of [
  ['Las Mansiones de la Locura', 'MoM', ['TileSideAlley1', 'TileSideAlley2']],
  ['Descent', 'D2E', ['TileSide1A', 'TileSide2A']],
  ['DooM', 'D2E', ['TileSideDooM_01_A', 'TileSideDooM_02_A']],
] as const) {
  test(`adds every template of ${game}, linked to each other, with nothing wrong`, async ({ page }) => {
    test.setTimeout(180_000);
    test.skip(game === 'DooM' && !(existsSync(doomPack) && existsSync(packList)), "Missing DooM's pack: run node referencias/descargar-escenarios.mjs");
    const CORS = { 'access-control-allow-origin': '*' };
    await page.route('https://raw.githubusercontent.com/**', (route) => {
      const url = route.request().url();
      if (game === 'DooM' && url.endsWith('D2E/contentPacksManifestDownload.ini')) return route.fulfill({ path: packList, headers: CORS });
      if (game === 'DooM' && url.endsWith('DooM.valkyrieContentPack')) return route.fulfill({ path: doomPack, headers: CORS });
      return route.abort();
    });
    await page.goto('/?schematic');
    await page.getByRole('button', { name: game === 'DooM' ? 'DooM' : new RegExp(game), exact: game === 'DooM' }).click();
    if (game === 'DooM') {
      await page.getByRole('button', { name: 'Descargar DooM' }).click();
      const download = page.locator('.pack-download', { hasText: 'DooM' });
      await download.getByRole('button', { name: 'Descargar' }).click();
      await expect(download.getByRole('button', { name: 'Eliminar' })).toBeVisible();
      await page.getByRole('button', { name: 'Volver' }).click();
      await page.getByRole('button', { name: 'Volver' }).click();
    }
    await pressEditor(page, type === 'MoM' ? 'Editar Escenario' : 'Editar Aventura');
    const file = zipSync({
      'quest.ini': strToU8(`[Quest]\nformat=21\ntype=${type}\n${game === 'DooM' ? 'packs=DooM\n' : ''}defaultlanguage=Spanish\n\n[QuestText]\nLocalization.Spanish.txt\n\n[QuestData]\ntiles.ini\n`),
      'tiles.ini': strToU8(`[TileA]\nside=${sides[0]}\nxposition=0\nyposition=0\n\n[TileB]\nside=${sides[1]}\nxposition=14\nyposition=0\n`),
      'Localization.Spanish.txt': strToU8('.,Spanish\nquest.name,Todas\n'),
    });
    await page.locator('input[type=file][accept=".valkyrie,.zip"]').setInputFiles({ name: 'Todas.valkyrie', mimeType: 'application/zip', buffer: Buffer.from(file) });
    await page.getByRole('button', { name: /Todas/ }).first().click();
    await page.getByRole('tab', { name: 'Plantillas' }).click();

    const cards = page.locator('.editor-template');
    const count = await cards.count();
    for (let i = 0; i < count; i++) {
      const name = await cards.nth(i).locator('b').innerText();
      await add(page, name, async (form) => {
        // The first is the start: it takes the first tile, and a door the other
        if (i === 0) await form.getByLabel('TileA').check();
        else if ((await form.getByLabel('TileB').count()) > 0) await form.getByLabel('TileB').check();
        // After the first event that has a button free
        const follows = form.getByRole('combobox', { name: 'Va después de' });
        if ((await follows.count()) > 0) {
          await follows.click();
          await page.locator('.editor-pick-list [data-value^="Event"]').first().click();
        }
        // Every question has its words
        expect(await form.innerText()).not.toContain('EDITOR_');
      });
    }
    await save(page);
    await nothingWrong(page, /^EventFinal_(victoria|derrota)/);
    const files = await exported(page);
    expect(files['Localization.Spanish.txt']).toContain('UIDiario_objetivo.uitext');
    expect(files['Localization.English.txt']).toBeUndefined();
  });
}

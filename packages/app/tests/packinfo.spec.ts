// The (i) of each expansion in the collection (packInfo/PackInfo.tsx), not in Valkyrie: its page with the components,
// who comes in it and the publisher's rulebooks; choosing the pack from it; closing it; and a community pack, which
// shows its own description and what its files hold. With a made-up import, on the computer and on the phone.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { layoutFaults } from './fixtures/layoutFaults.ts';
import { dds, importZip, zip } from './fixtures/madeUpImport.ts';

test.use({ locale: 'es-ES' });

const valkyrie = join(import.meta.dirname, '..', '..', '..', 'referencias', 'valkyrie');
const CORS = { 'access-control-allow-origin': '*' };

const PACK = zipSync({
  'content_pack.ini': strToU8(
    '[ContentPack]\nname={pck:TITLE}\nid=TST\ntype=D2ECustom\ndescription=Caves for the tests\n[ContentPackData]\nall.ini\n[LanguageData]\npck Localization.English.txt\n',
  ),
  'all.ini': strToU8('[HeroTester]\nname={pck:HERO}\n[MonsterMole]\nname={pck:MOLE}\ntraits=small\n[TileSideOneA]\nname=A\n[TileSideOneB]\nname=B\n[ItemSpade]\nname=Spade\n'),
  'Localization.English.txt': strToU8('.,English\nTITLE,Test caves\nHERO,Ann the Tester\nMOLE,Giant mole\n'),
});
const LIST = '[TST]\ntype=D2ECustom\ndefaultlanguage=English\nversion=1\nname.English=Test caves\ndescription.English=Caves\nurl=https://raw.githubusercontent.com/someone/caves/main/\n';

async function offline(page: Page): Promise<void> {
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = decodeURIComponent(route.request().url());
    const own = /\/NPBruce\/valkyrie\/[0-9a-f]{40}\/(.+)$/.exec(url);
    if (own !== null && existsSync(join(valkyrie, own[1]!))) return route.fulfill({ body: readFileSync(join(valkyrie, own[1]!)), headers: CORS });
    if (/D2E\/contentPacksManifestDownload\.ini$/.test(url)) return route.fulfill({ body: LIST, headers: CORS });
    if (/TST\.valkyrieContentPack$/.test(url)) return route.fulfill({ body: Buffer.from(PACK), headers: CORS });
    return route.abort();
  });
}

const IMPORT = {
  'import.ini': '[Import]\r\nValkyrie=2\r\nFFG=1.5.5\r\n',
  'text/Localization_es.txt': 'KEY,Spanish\r\nPRODUCT_DJ03_TITLE,La Guarida de la Sierpe\r\nFIRE_IMP,Diablillo de fuego\r\nVALYNDRA,Valyndra\r\n',
  'img/DJ03_LairOfTheWyrm.dds': dds(64),
  'img/Monster_FireImps.dds': dds(64),
};

test("tells what an expansion of Descent brings, and chooses it from its page", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await offline(page);
  await page.goto('/');
  await importZip(page, 'd2e', 'import.zip', zip(IMPORT));
  await page.getByRole('button', { name: /Descent/ }).click();
  await page.getByRole('button', { name: 'Mi Colección' }).click();
  await page.locator('.pack-type', { hasText: 'Boxed Expansions' }).click();
  await page.screenshot({ path: testInfo.outputPath('01-list.png') });

  const row = page.locator('.pack-row', { hasText: 'La Guarida de la Sierpe' });
  const info = page.getByRole('button', { name: 'Qué trae La Guarida de la Sierpe' });
  await info.click();
  // Reading about it does not choose it
  await expect(row).not.toHaveClass(/chosen/);
  const told = page.getByRole('dialog', { name: 'La Guarida de la Sierpe' });
  await expect(told.locator('.pack-info-box img')).toBeVisible();
  await expect(told.locator('.pack-info-facts')).toHaveText('DJ03 · 2012');
  await expect(told.locator('.pack-parts li', { hasText: 'cartas de clase' })).toContainText('22');
  await expect(told.locator('.pack-parts li', { hasText: 'carta de búsqueda' })).toContainText('1');
  await expect(told.locator('.pack-portraits li', { hasText: 'Diablillo de fuego' }).locator('img')).toHaveCount(1);
  // Without its picture in the import, its initials
  await expect(told.locator('.pack-portraits li', { hasText: 'Valyndra' }).locator('.placeholder')).toBeVisible();
  await expect(told.locator('.pack-classes li')).toHaveText(['Champion', 'Geomancer']);
  await expect(told.getByRole('link', { name: /Reglamento/ })).toHaveAttribute('href', /dj03_rulebook/);
  await page.screenshot({ path: testInfo.outputPath('02-lair.png') });
  expect(await layoutFaults(page)).toEqual([]);

  await told.getByRole('button', { name: 'Añadir a mi colección' }).click();
  await expect(row).toHaveClass(/chosen/);
  await expect(told.getByRole('button', { name: 'En mi colección' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(told).toHaveCount(0);
  await expect(info).toBeFocused();

  // The base game cannot be taken out
  await page.locator('.pack-info-button').first().click();
  await expect(page.locator('.pack-info-required')).toBeVisible();
  await expect(page.locator('.pack-info-choose')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.locator('.pack-info')).toHaveCount(0);

  // Every page of the boxes opens without a fault, named also where the import lacks its title
  await page.getByRole('button', { name: /Qué trae/ }).nth(1).click();
  await expect(page.getByRole('dialog', { name: 'Leyendas Perdidas' })).toBeVisible();
  await page.keyboard.press('Escape');
  for (let i = 0; i < (await page.locator('.pack-info-button').count()); i++) {
    await page.locator('.pack-info-button').nth(i).click();
    expect(await layoutFaults(page), String(i)).toEqual([]);
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

test('tells a community pack by its own description and files', async ({ page }, testInfo) => {
  await offline(page);
  await page.goto('/?schematic');
  await page.getByRole('button', { name: /Descent/ }).click();
  await page.getByRole('button', { name: 'Mi Colección' }).click();
  await page.getByRole('button', { name: 'Descarga de contenidos' }).click();
  await page.locator('.pack-download').getByRole('button', { name: 'Descargar' }).click();
  await expect(page.locator('.pack-download').getByRole('button', { name: 'Eliminar' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.locator('.pack-type', { hasText: 'Paquetes de contenidos comunitarios' }).click();
  await page.locator('.pack-info-button').click();
  const told = page.getByRole('dialog', { name: 'Test caves' });
  await expect(told).toContainText('Hecho por fans');
  await expect(told).toContainText('Caves for the tests');
  await expect(told.locator('.pack-portraits li')).toHaveText([/Ann the Tester/, /Giant mole/]);
  await expect(told.locator('.pack-parts li')).toHaveText([/2\s*caras de loseta/, /1\s*objeto/]);
  await expect(told.getByRole('link')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('01-community.png') });
});

test("names Mansions' expansions without the import", async ({ page }, testInfo) => {
  await offline(page);
  await page.goto('/?schematic');
  await page.getByRole('button', { name: /Las Mansiones de la Locura/ }).click();
  await page.getByRole('button', { name: 'Mi Colección' }).click();
  await page.locator('.pack-type').first().click();
  await page.locator('.pack-row').filter({ has: page.locator('.pack-note', { hasText: /^\(HJ\b/ }) }).locator('.pack-info-button').click();
  const told = page.getByRole('dialog', { name: 'Viajes Escalofriantes' });
  await expect(told.locator('.pack-portraits.round li')).toHaveCount(4);
  await expect(told.locator('.pack-tales li')).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath('01-journeys.png') });
  expect(await layoutFaults(page)).toEqual([]);
});

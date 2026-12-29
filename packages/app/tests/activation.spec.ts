// The monsters' activations in Mansions (28 December 2026): a double click on a step's button does not close the next
// step, or the next monster's activation, unread. Its own scenario, so it needs no download.
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const engineUrl = `/@fs/${join(root, 'packages/engine/src/index.ts').replaceAll('\\', '/').replace(/^\//, '')}`;

const ini = `[Quest]
format=21
type=MoM
defaultlanguage=Spanish
minhero=1
maxhero=5

[QuestText]
Localization.Spanish.txt

[EventStart]
trigger=EventStart
add=TileA
buttons=1
event1=Spawn1

[TileA]
side=TileSideAlley1
xposition=0
yposition=0

[Spawn1]
display=false
monster=MonsterCultist
buttons=1
event1=Spawn2

[Spawn2]
display=false
monster=MonsterCultist
buttons=1
event1=Spawn3

[Spawn3]
display=false
monster=MonsterCultist
buttons=1
event1=
`;
const loc = `.,Spanish
quest.name,Prueba de activaciones
quest.description,Prueba
EventStart.text,Empieza.
EventStart.button1,Continuar
`;
test.use({ locale: 'es-ES' });

test('a double click does not skip a monster or its attack', async ({ page }) => {
  await page.route('https://raw.githubusercontent.com/**', (route) => route.abort());
  await page.goto('/?schematic');
  await page.getByRole('button', { name: /Las Mansiones de la Locura/ }).click();
  await page.getByRole('button', { name: 'Partida nueva' }).click();
  const file = zipSync({ 'quest.ini': strToU8(ini), 'Localization.Spanish.txt': strToU8(loc) });
  await page.locator('input[type=file]').setInputFiles({ name: 'activaciones.valkyrie', mimeType: 'application/zip', buffer: Buffer.from(file) });
  await page.getByRole('button', { name: /Prueba de activaciones/ }).click();
  await page.getByRole('button', { name: 'Iniciar' }).click();
  await page.locator('.hero-choice').first().click();
  await page.getByRole('button', { name: 'Terminado' }).click();
  if (await page.getByRole('heading', { name: 'Objetos' }).isVisible()) await page.getByRole('button', { name: 'Terminado' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.monster-icon')).toHaveCount(3);

  // The monsters step, each cultist with an activation that has no text for its move: its button goes to the next monster
  await page.evaluate(async (url) => {
    const e = (await import(url)) as typeof import('@universalis/engine');
    const game = e.Game.get();
    const quest = game.currentQuest!;
    for (const m of quest.monsters) m.newActivation(game.cd.get(e.ActivationData, 'MonsterActivationCultist01'));
    quest.phase = e.Quest.MoMPhase.monsters;
    game.roundControl.activateMonster();
  }, engineUrl);
  const finished = () =>
    page.evaluate(async (url) => {
      const e = (await import(url)) as typeof import('@universalis/engine');
      return e.Game.get().currentQuest!.monsters.filter((m) => m.activated).length;
    }, engineUrl);
  const buttons = page.locator('.dialog-layer .event-window .event-button');

  await expect(buttons).toHaveCount(2);
  await page.waitForTimeout(600);
  await buttons.nth(1).dblclick();
  expect(await finished()).toBe(1);

  // The second monster's attack stays open after a double click, and its button closes it later
  await page.waitForTimeout(600);
  await buttons.first().dblclick();
  await expect(buttons).toHaveCount(1);
  expect(await finished()).toBe(1);
  await page.waitForTimeout(600);
  await buttons.first().click();
  await expect(buttons).toHaveCount(2);
  expect(await finished()).toBe(2);
});

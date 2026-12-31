// The scenario the tests of the television play (tv.spec.ts, tvCode.spec.ts), and how much of its red token a screen shows.
import { expect, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const ini = `[Quest]
format=21
type=MoM
defaultlanguage=Spanish
minhero=1
maxhero=5

[QuestText]
Localization.Spanish.txt

[EventStart]
display=true
trigger=EventStart
add=TileA
buttons=1
event1=EventPlace

[TileA]
side=TileSideAlley1
xposition=0
yposition=0

[TileB]
side=TileSideAlley2
xposition=4
yposition=-2
rotation=90

[TokenS]
type=TokenSearch
xposition=6.5
yposition=-2.5

[TokenC]
customImage=rojo.png
xposition=1
yposition=-1

[UINote]
size=0.2
aspect=5
halign=left
valign=top
xposition=0.02
yposition=0.02
textsize=1
border=true

[EventPlace]
display=true
xposition=6.5
yposition=-2.5
highlight=true
audio=golpe.wav
music=lluvia.wav
add=TileB TokenS TokenC UINote
buttons=1
event1=EventEnd

[EventEnd]
display=true
buttons=1
event1=
`;
const loc = `.,Spanish
quest.name,Prueba de la tele
quest.description,Prueba
EventStart.text,La lluvia golpea el callejón.
EventStart.button1,Continuar
EventPlace.text,Coloca el <i>Callejón</i> junto al anterior y una ficha de Búsqueda en el lugar señalado.
EventPlace.button1,Continuar
UINote.uitext,Un rótulo del autor
EventEnd.text,<b>Nada</b> más que hacer.
EventEnd.button1,Continuar
`;

/** A red picture as big as a token. */
const RED = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGkAAABpCAIAAAC24JptAAAAl0lEQVR42u3QQQkAAAgAsetfWjsI/gZLsKa4UeDOnTt3uHPnzh3u3Llz5w537ty5w507d+7c4c6dO3e4c+fOnTvcuXPnDnfu3Llzhzt37tzhzp07d7hz586dO9y5c+cOd+7cuXOHO3fu3OHOnTt37nDnzp073Llz584d7ty5c4c7d+7c4c6dO3fucOfOnTvcuXPnzh3u/i0d/uhmaeRvDwAAAABJRU5ErkJggg==', 'base64');

/** A tone this long, as a .wav of 8 kHz. */
function tone(seconds: number, hertz: number): Uint8Array {
  const samples = seconds * 8000;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(8000 * Math.sin((i * 2 * Math.PI * hertz) / 8000)), 44 + i * 2);
  return new Uint8Array(wav);
}

/** To Mansions' menu. */
export async function menu(page: Page): Promise<void> {
  await page.goto('/?schematic');
  await page.getByRole('button', { name: /Las Mansiones de la Locura/ }).click();
}

/** From there to the first event of the scenario, with one investigator. */
export async function start(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Partida nueva' }).click();
  const file = zipSync({ 'quest.ini': strToU8(ini), 'Localization.Spanish.txt': strToU8(loc), 'rojo.png': new Uint8Array(RED), 'golpe.wav': tone(0.4, 440), 'lluvia.wav': tone(60, 220) });
  await page.locator('input[type=file]').setInputFiles({ name: 'tele.valkyrie', mimeType: 'application/zip', buffer: Buffer.from(file) });
  await page.getByRole('button', { name: /Prueba de la tele/ }).click();
  await page.getByRole('button', { name: 'Iniciar' }).click();
  await page.locator('.hero-choice').first().click();
  await page.getByRole('button', { name: 'Terminado' }).click();
  if (await page.getByRole('heading', { name: 'Objetos' }).isVisible()) await page.getByRole('button', { name: 'Terminado' }).click();
  await expect(page.locator('.event-window')).toContainText('La lluvia');
}

/** The colour of the television's screen at a point, from a picture of it. */
export async function redPixels(tv: Page): Promise<number> {
  const png = (await tv.screenshot()).toString('base64');
  return tv.evaluate<number>(
    `(async () => {
      const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,${png}')).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      let red = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 230 && data[i + 1] < 25 && data[i + 2] < 25) red++;
      return red;
    })()`,
  );
}

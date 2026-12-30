// The pictures and sounds of the game, for a screen that does not have them: a television has neither the player's import
// nor the scenario. Each gets a short name, and goes only when the screen asks for it, made as big as that screen can show.
// Not in Valkyrie.
import { Resources, type GameObject, type Texture2D } from '@universalis/engine';
import { shownBoard } from '../board/Board.ts';
import { pictureBitmap, resourceBitmap } from '../host/pictureFiles.ts';

/** Makes the picture for a screen this many pixels high; null when there is none. */
type Make = (screenHeight: number) => Promise<Blob | null>;

/** What goes first when several wait: the pictures, the short sounds, the music. */
export type Kind = 'picture' | 'effect' | 'music';

const ids = new Map<string, string>();
const kinds = new Map<string, Kind>();
const makers = new Map<string, Make>();

function idOf(key: string, make: Make, kind: Kind = 'picture'): string {
  let id = ids.get(key);
  if (id === undefined) {
    id = `a${ids.size}`;
    ids.set(key, id);
  }
  makers.set(id, make);
  kinds.set(id, kind);
  return id;
}

/** A picture of the page, by its address. */
export function pageAsset(url: string): string {
  return idOf(url, async (screenHeight) => {
    const blob = await (await fetch(url)).blob();
    // Small, or drawn by lines: as it is
    if (blob.size < SMALL || blob.type.includes('svg')) return blob;
    const bitmap = await createImageBitmap(blob);
    return smaller(bitmap, 0, 0, bitmap.width, bitmap.height, screenHeight);
  });
}

const SMALL = 40_000;

/** The board shows about five units of its height at the usual closest: a piece this many of the screen's pixels a unit. */
const UNIT = 0.2;

/** The picture of a piece of the board, or its schematic. */
export function pieceAsset(piece: GameObject, id: number): string {
  const { sprite, resource, sizeDelta } = piece.image!;
  const cut = sprite?.cutFrom ?? null;
  const key = sprite !== null ? `piece|${(cut?.texture ?? sprite).name}|${cut === null ? '' : [cut.x, cut.y, cut.width, cut.height].join()}` : resource !== null ? `resource|${resource}` : `schematic|${id}`;
  return idOf(`${key}|${sizeDelta.x}|${sizeDelta.y}`, async (screenHeight) => {
    const side = Math.min(1024, Math.ceil(Math.max(sizeDelta.x, sizeDelta.y) * UNIT * screenHeight));
    const whole = sprite !== null ? await wholeOf(sprite) : resource !== null ? await resourceOf(resource) : null;
    if (whole === null) {
      const schematic = shownBoard()?.schematicOf(piece) ?? null;
      return schematic === null ? null : smaller(schematic, 0, 0, schematic.width, schematic.height, side);
    }
    if (cut === null) return smaller(whole, 0, 0, whole.width, whole.height, side);
    // As board/pictures.ts boardTexture: Unity counts the rows from the bottom, and the picture may be decoded smaller
    const sx = whole.width / cut.texture.width;
    const sy = whole.height / cut.texture.height;
    return smaller(whole, cut.x * sx, whole.height - (cut.y + cut.height) * sy, cut.width * sx, cut.height * sy, side);
  });
}

function wholeOf(sprite: Texture2D): Promise<ImageBitmap | null> {
  const { name } = sprite.cutFrom?.texture ?? sprite;
  return name === '' ? Promise.resolve(null) : pictureBitmap(name);
}

async function resourceOf(name: string): Promise<ImageBitmap | null> {
  const path = Resources.load(name);
  return path === null ? null : resourceBitmap(path);
}

/** A sound of the game, by its file. */
export function soundAsset(file: string, make: () => Promise<Blob | null>, kind: 'effect' | 'music'): string {
  return idOf(`sound|${file}`, make, kind);
}

export function kindOf(id: string): Kind {
  return kinds.get(id) ?? 'picture';
}

/** Part of a picture, no bigger than this on its longest side. */
function smaller(from: ImageBitmap | HTMLCanvasElement, x: number, y: number, width: number, height: number, side: number): Promise<Blob | null> {
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(from, x, y, width, height, 0, 0, canvas.width, canvas.height);
  if ('close' in from) from.close();
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
}

/** An asset as a data: address, or null when it cannot be made. */
export async function assetData(id: string, screenHeight: number): Promise<string | null> {
  try {
    const blob = (await makers.get(id)?.(screenHeight)) ?? null;
    if (blob === null) return null;
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error ?? new Error('not read'));
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    console.warn(`Not sent to the television: ${String(e)}`);
    return null;
  }
}

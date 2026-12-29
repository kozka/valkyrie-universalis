// Pictures and sounds the author gives the scenario, chosen or dropped, a whole folder too: read, given a name every
// system finds, and put in the scenario's folder. Valkyrie lists only PNG, JPG and Ogg: another picture the browser
// reads is made a PNG, and any other sound is named, not added. Not in Valkyrie, whose author copies them by hand.
import { create } from 'zustand';
import { File as ScenarioFile, Game, Path, QuestData, QuestEditorMedia, mediaKind, type MediaKind } from '@universalis/engine';
import { forgetBoardPicture } from '../board/pictures.ts';
import { folderFiles, isMacMetadata, type SourceFile } from '../host/importSource.ts';
import { forgetPicture } from '../ui/Picture.tsx';
import { redrawOnBoard } from './EditorMap.tsx';
import { say, showTab } from './editorState.ts';
import { scenarioRoot } from './files.ts';
import { mediaChanged } from './session.ts';
import { edi } from './text.ts';

export type SameName = 'replace' | 'both' | 'cancel';

interface MediaState {
  /** The files chosen in the gallery, by name. */
  chosen: string[];
  /** Files given with a name the scenario has: what to do with them is asked in the gallery. */
  asking: { names: string[]; answer: (how: SameName) => void } | null;
}

export const useMedia = create<MediaState>(() => ({ chosen: [], asking: null }));

/** What the gallery drags, to one of its folders or to the map. */
export const MEDIA_DRAG = 'application/x-universalis-media';
let dragged: string[] = [];

export function dragMedia(names: string[]): void {
  dragged = names;
}

export function draggedMedia(): string[] {
  return dragged;
}

/** The open scenario's folder. */
export function scenarioFolder(): string {
  return Path.getDirectoryName(Game.get().currentQuest!.qd.questPath)!.replace(/\\/g, '/');
}

/** The folder a file of that kind goes in when none is said: the one with the most of them, or img and audio. */
function usualFolder(kind: MediaKind): string {
  const count = new Map<string, number>();
  for (const f of QuestEditorMedia.files(scenarioFolder())) {
    if (f.kind !== kind) continue;
    const dir = folderOf(f.name);
    count.set(dir, (count.get(dir) ?? 0) + 1);
  }
  const most = [...count].sort((a, b) => b[1] - a[1])[0];
  return most?.[0] ?? (kind === 'picture' ? 'img' : 'audio');
}

export function folderOf(name: string): string {
  return name.includes('/') ? name.substring(0, name.lastIndexOf('/')) : '';
}

export function inFolder(folder: string, name: string): string {
  return folder === '' ? name : folder + '/' + name;
}

const PICTURES = /\.(png|jpe?g|jfif|webp|gif|bmp|avif)$/i;
const MEDIA = /\.(png|jpe?g|jfif|webp|gif|bmp|avif|tiff?|psd|svg|heic|tga|dds|ogg|oga|opus|mp3|wav|m4a|aac|flac|wma|aiff?|mid)$/i;

/** The picture as a PNG, or null when the browser does not read it. */
async function asPng(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const bitmap = await createImageBitmap(new Blob([bytes.slice()]));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob === null ? null : new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

/** The file as Valkyrie reads it, or null: by what it holds, as a WebP saved from a page is often named .jpg. */
async function readable(name: string, bytes: Uint8Array): Promise<{ name: string; bytes: Uint8Array } | null> {
  if (PICTURES.test(name)) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return { name: /\.(png|jpe?g)$/i.test(name) ? name : name.replace(/\.[^.]+$/, '.jpg'), bytes };
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { name: /\.(png|jpe?g)$/i.test(name) ? name : name.replace(/\.[^.]+$/, '.png'), bytes };
    const png = await asPng(bytes);
    return png === null ? null : { name: name.replace(/\.[^.]+$/, '.png'), bytes: png };
  }
  if (!/\.(ogg|oga)$/i.test(name)) return null;
  // Ogg Vorbis, which Unity plays; a voice message is Ogg too, but Opus
  const start = String.fromCharCode(...bytes.subarray(0, 64));
  return start.startsWith('OggS') && !start.includes('OpusHead') ? { name: name.replace(/\.oga$/i, '.ogg'), bytes } : null;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** Puts a file in the scenario and, when it takes the place of another, shows it wherever that one is seen. */
export function putMedia(name: string, bytes: Uint8Array): void {
  const folder = scenarioFolder();
  const path = folder + '/' + name;
  const there = ScenarioFile.exists(path);
  QuestEditorMedia.write(folder, name, bytes);
  if (there) redrawPicture(path);
}

/** A picture's file is another now: what shows it reads it again, the open scenario's pieces on the map too if asked. */
export function redrawPicture(path: string, pieces = true): void {
  forgetPicture(path);
  forgetBoardPicture(path);
  if (!pieces || Game.get().currentQuest === null || !path.toLowerCase().startsWith(scenarioFolder().toLowerCase() + '/')) return;
  const name = path.substring(scenarioFolder().length + 1);
  const quest = Game.get().currentQuest!;
  for (const user of QuestEditorMedia.usesOf(name)) {
    const c = quest.qd.components.get(user);
    if ((c instanceof QuestData.Tile || c instanceof QuestData.Token) && quest.boardItems.has(user)) redrawOnBoard(user);
  }
}

/** The bytes of a file the author gave, as Valkyrie reads them, or null. */
export async function readMedia(file: SourceFile): Promise<{ name: string; bytes: Uint8Array } | null> {
  return readable(file.name, new Uint8Array(await new Response(await file.stream()).arrayBuffer()));
}

/**
 * Adds what the author gave to a folder of the scenario, or, with none said, a folder as it is and loose files where
 * their kind goes. Says what was done and what could not be, and returns the names they have in the scenario.
 */
export async function addMedia(files: readonly SourceFile[], to: string | null): Promise<string[]> {
  const scenario = scenarioFolder();
  // A whole scenario's folder: from where its quest.ini is
  const root = scenarioRoot(files.map((f) => f.name)) ?? '';
  const refused: string[] = [];
  const ready: { name: string; bytes: Uint8Array }[] = [];
  const added: string[] = [];
  for (const file of files) {
    if (isMacMetadata(file.name) || !MEDIA.test(file.name)) {
      // What else a folder holds is not for here; a file given alone is spoken of
      if (!file.name.includes('/')) refused.push(file.name);
      continue;
    }
    const read = await readMedia(file).catch(() => null);
    if (read === null) {
      refused.push(Path.getFileName(file.name));
      continue;
    }
    const inside = read.name.startsWith(root) ? read.name.substring(root.length) : read.name;
    const name = QuestEditorMedia.inFolders(scenario, QuestEditorMedia.cleanName(inside.includes('/') || (root !== '' && to === null) ? inFolder(to ?? '', inside) : inFolder(to ?? usualFolder(mediaKind(read.name)!), inside)));
    const path = scenario + '/' + name;
    if (ready.some((r) => r.name.toLowerCase() === name.toLowerCase())) ready.push({ name: freeAmong(ready, name), bytes: read.bytes });
    else if (ScenarioFile.exists(path) && !QuestEditorMedia.isLeft(name) && sameBytes(ScenarioFile.readAllBytes(path), read.bytes)) added.push(name);
    else ready.push({ name, bytes: read.bytes });
  }
  const taken = ready.filter((r) => ScenarioFile.exists(scenario + '/' + r.name));
  const visible = taken.filter((r) => !QuestEditorMedia.isLeft(r.name));
  let how: SameName = 'both';
  if (visible.length > 0) {
    showTab('files');
    how = await new Promise<SameName>((answer) => useMedia.setState({ asking: { names: visible.map((r) => r.name), answer } }));
    useMedia.setState({ asking: null });
    // Left, or another scenario opened, while it was asked
    if (Game.get().currentQuest === null || scenarioFolder() !== scenario || how === 'cancel') return [];
  }
  for (const { name, bytes } of ready) {
    const final = how === 'replace' && !QuestEditorMedia.isLeft(name) ? name : QuestEditorMedia.freeName(scenario, name);
    putMedia(final, bytes);
    added.push(final);
  }
  mediaChanged();
  useMedia.setState({ chosen: added });
  const done = added.length === 0 ? '' : added.length === 1 ? edi('EDITOR_MEDIA_ADDED_ONE', added[0]!) : edi('EDITOR_MEDIA_ADDED', added.length);
  const not = refused.length === 0 ? '' : edi('EDITOR_MEDIA_REFUSED', refused.slice(0, 5).join(', ') + (refused.length > 5 ? '…' : ''));
  say([done, not].filter((s) => s !== '').join(' ') || edi('EDITOR_MEDIA_NONE'));
  return added;
}

function freeAmong(ready: readonly { name: string }[], name: string): string {
  const dot = name.lastIndexOf('.');
  let free = name;
  for (let n = 2; ready.some((r) => r.name.toLowerCase() === free.toLowerCase()); n++) free = name.substring(0, dot) + '_' + n + name.substring(dot);
  return free;
}

/** Whether something being dragged brings files of the computer. */
export function bringsFiles(e: { dataTransfer: DataTransfer | null }): boolean {
  return e.dataTransfer?.types.includes('Files') === true;
}

/** The files dropped, and those in the folders dropped, named from the folder. Called at once: the drop's data goes with its event. */
export function droppedFiles(data: DataTransfer): Promise<SourceFile[]> {
  const entries = [...data.items].map((item) => (item.kind === 'file' ? item.webkitGetAsEntry?.() : null)).filter((entry) => entry != null);
  if (entries.length === 0) return Promise.resolve(folderFiles([...data.files]));
  const files: SourceFile[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      files.push({ name: entry.fullPath.replace(/^\//, ''), size: file.size, stream: async () => file.stream() });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // A hundred at a time, until there are none
    for (;;) {
      const some = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (some.length === 0) return;
      for (const inside of some) await walk(inside);
    }
  };
  return (async () => {
    for (const entry of entries) await walk(entry);
    return files;
  })();
}

/** Adds what was dropped, saying so when it cannot be read. */
export function addDropped(data: DataTransfer, to: string | null): Promise<string[]> {
  return droppedFiles(data)
    .then((files) => addMedia(files, to))
    .catch((e: unknown) => {
      console.warn('Files not added', e);
      say(edi('EDITOR_MEDIA_FAILED'));
      return [];
    });
}

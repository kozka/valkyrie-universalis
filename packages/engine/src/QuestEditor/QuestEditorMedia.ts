// The scenario's own pictures and sounds, as the editor lists, adds, moves and deletes them. Not in Valkyrie, whose
// author puts them in the scenario's folder by hand. A move changes every place that names the file, and the file under
// its old name goes only when the scenario is saved: until then the .ini files name it, and Undo may again.
import { ContentData } from '../Content/ContentData.ts';
import { QuestData } from '../Content/QuestData.ts';
import { Game } from '../Game.ts';
import { Directory, File, Path, SearchOption } from '../platform/SystemIO.ts';
import { pathKey } from '../platform/VirtualFileSystem.ts';

export type MediaKind = 'picture' | 'sound';

export interface MediaFile {
  /** Its path from the scenario's folder, with /. */
  name: string;
  kind: MediaKind;
  size: number;
}

/** The languages a folder of the scenario can be of (Quest.FindLocalisedMultimediaFile). */
const LANGUAGES = new Set(['English', 'Spanish', 'German', 'French', 'Italian', 'Polish', 'Portuguese', 'Russian', 'Chinese', 'Czech', 'Japanese', 'Korean', 'Ukrainian']);

function slashed(path: string): string {
  return path.replace(/\\/g, '/');
}

function fileName(name: string): string {
  return name.substring(name.lastIndexOf('/') + 1);
}

/** What Valkyrie's windows list: PNG and JPG pictures, and Ogg sounds; null for any other file. */
export function mediaKind(name: string): MediaKind | null {
  if (/\.(png|jpg)$/i.test(name)) return 'picture';
  return /\.ogg$/i.test(name) ? 'sound' : null;
}

interface Moved {
  folder: string;
  /** The moves whose old file is still there, from the old name to the new one, in the order made. */
  moves: [string, string][];
  /** The names those moves made, which go if the scenario is left without saving. */
  made: Set<string>;
  /** Every move since the scenario opened: an Undo past a save needs the file under the name it had. */
  done: [string, string][];
}

let moved: Moved = { folder: '', moves: [], made: new Set(), done: [] };

function movedIn(folder: string): Moved {
  if (moved.folder !== folder) moved = { folder, moves: [], made: new Set(), done: [] };
  return moved;
}

/** Deletes a file, and its folder when nothing is left in it. */
function remove(folder: string, name: string): void {
  const path = folder + '/' + name;
  if (!File.exists(path)) return;
  ContentData.textureCache?.delete(path);
  File.delete(path);
  for (let dir = name; dir.includes('/'); ) {
    dir = dir.substring(0, dir.lastIndexOf('/'));
    const at = folder + '/' + dir;
    if (Directory.getFiles(at).length > 0 || Directory.getDirectories(at).length > 0) return;
    Directory.delete(at);
  }
}

/** The file a translated one stands in for: Spanish/img/a.png and img/Spanish/a.png for img/a.png. */
function original(name: string): string {
  const parts = name.split('/');
  if (parts.length > 1 && LANGUAGES.has(parts[0]!)) return parts.slice(1).join('/');
  if (parts.length > 2 && LANGUAGES.has(parts.at(-2)!)) return [...parts.slice(0, -2), parts.at(-1)!].join('/');
  return name;
}

/** Every place of the open quest that names a picture or a sound: whose it is, the name, and how it is changed. */
function* references(): Generator<{ where: string; name: string; set: (name: string) => void }> {
  const qd = Game.get().currentQuest!.qd;
  if (qd.quest.image) yield { where: 'Quest', name: qd.quest.image, set: (n) => (qd.quest.image = n) };
  for (const c of qd.components.values()) {
    const where = c.sectionName;
    if (c instanceof QuestData.Tile || c instanceof QuestData.Token) {
      if (c.customImage) yield { where, name: c.customImage, set: (n) => (c.customImage = n) };
    } else if (c instanceof QuestData.UI) {
      if (c.imageName) yield { where, name: c.imageName, set: (n) => (c.imageName = n) };
    } else if (c instanceof QuestData.Puzzle) {
      if (c.imageType) yield { where, name: c.imageType, set: (n) => (c.imageType = n) };
    } else if (c instanceof QuestData.CustomMonster) {
      if (c.imagePath) yield { where, name: c.imagePath, set: (n) => (c.imagePath = n) };
      if (c.imagePlace) yield { where, name: c.imagePlace, set: (n) => (c.imagePlace = n) };
    }
    if (c instanceof QuestData.Event) {
      if (c.audio) yield { where, name: c.audio, set: (n) => (c.audio = n) };
      for (let i = 0; i < c.music.length; i++) yield { where, name: c.music[i]!, set: (n) => (c.music[i] = n) };
    }
  }
}

/** Whether an .ini file of a quest, as it is on disk, names a file. */
function namedOnDisk(questFolder: string, name: string): boolean {
  return Directory.getFiles(questFolder, '*.ini').some((ini) => File.readAllText(ini).includes(fileName(original(name))));
}

export const QuestEditorMedia = {
  /** The components that name each file (Quest for its cover), each once, by the file's name. */
  uses(): Map<string, string[]> {
    const uses = new Map<string, string[]>();
    for (const { where, name } of references()) {
      const names = uses.get(slashed(name)) ?? [];
      if (!names.includes(where)) names.push(where);
      uses.set(slashed(name), names);
    }
    return uses;
  },

  /** Who names a file, or the one it is a translation of. */
  usesOf(name: string, uses: Map<string, string[]> = QuestEditorMedia.uses()): string[] {
    return uses.get(name) ?? uses.get(original(name)) ?? [];
  },

  /** Whether a move has left this name behind, or Undo has the new one: it is not listed, and goes when saved. */
  isLeft(name: string, uses?: Map<string, string[]>): boolean {
    if (moved.moves.length === 0) return false;
    const used = (n: string) => QuestEditorMedia.usesOf(n, uses).length > 0;
    if (used(name)) return false;
    return moved.moves.some(([from, to]) => from === name || (to === name && used(from)));
  },

  /** The scenario's pictures and sounds, by name; not those of a campaign's adventures, which are theirs. */
  files(folder: string): MediaFile[] {
    const quests = Directory.getFiles(folder, 'quest.ini', SearchOption.AllDirectories)
      .map((path) => slashed(Path.getDirectoryName(path)!) + '/')
      .filter((path) => path.length > folder.length + 1);
    const uses = QuestEditorMedia.uses();
    const files: MediaFile[] = [];
    for (const path of Directory.getFiles(folder, '*', SearchOption.AllDirectories).map(slashed)) {
      const kind = mediaKind(path);
      if (kind === null || quests.some((quest) => path.startsWith(quest))) continue;
      const name = path.substring(folder.length + 1);
      if (!QuestEditorMedia.isLeft(name, uses)) files.push({ name, kind, size: File.readAllBytes(path).length });
    }
    return files.sort((a, b) => a.name.localeCompare(b.name));
  },

  /**
   * A name every system finds and every list of the .ini files can hold (a space parts two pieces of music): letters
   * without accents, digits, _ - and ., the extension in lower case, and .jpg for .jpeg, which Valkyrie does not list.
   */
  cleanName(name: string): string {
    return slashed(name)
      .split('/')
      .map((part) =>
        part
          .normalize('NFD')
          .replace(/\p{M}/gu, '')
          .replace(/[^A-Za-z0-9._-]+/g, '_')
          .replace(/^\.+/, ''),
      )
      .filter((part) => part !== '')
      .join('/')
      .replace(/\.[^./]+$/, (extension) => extension.toLowerCase().replace(/^\.jpeg$/, '.jpg'));
  },

  /** The same name, or with a number after it when a file has it. */
  freeName(folder: string, name: string): string {
    const dot = name.lastIndexOf('.');
    let free = name;
    for (let n = 2; File.exists(folder + '/' + free); n++) free = name.substring(0, dot) + '_' + n + name.substring(dot);
    return free;
  },

  /** Puts a file in the scenario, over the one of that name if there is one. */
  write(folder: string, name: string, bytes: Uint8Array): void {
    ContentData.textureCache?.delete(folder + '/' + name);
    File.writeAllBytes(folder + '/' + name, bytes);
  },

  /** The name with its folders in the letter case they have, as only Windows finds them in any other. */
  inFolders(folder: string, name: string): string {
    const parts = name.split('/');
    let at = folder;
    for (let i = 0; i < parts.length - 1; i++) {
      const there = Directory.exists(at) ? Directory.getDirectories(at).map(fileName).find((dir) => pathKey(dir) === pathKey(parts[i]!)) : undefined;
      if (there !== undefined) parts[i] = there;
      at += '/' + parts[i];
    }
    return parts.join('/');
  },

  /**
   * Moves or renames files, with their translations, and changes every place that names them. Returns the names that
   * could not be, because another file has the new one.
   */
  move(folder: string, moves: readonly (readonly [string, string])[]): string[] {
    const { moves: pending, made, done } = movedIn(folder);
    const taken: string[] = [];
    const names = new Map<string, string>();
    const one = (from: string, to: string) => {
      const bytes = File.readAllBytes(folder + '/' + from);
      // Only its letter case: the same file for a system that does not tell them apart
      const same = pathKey(from) === pathKey(to);
      const wait = !same && (QuestEditorMedia.usesOf(from).length > 0 || namedOnDisk(folder, from));
      if (same) File.delete(folder + '/' + from);
      if (wait && !File.exists(folder + '/' + to)) made.add(to);
      QuestEditorMedia.write(folder, to, bytes);
      if (!wait && !same) remove(folder, from);
      // Back to a name it had: that one is not left behind any more
      for (let i = pending.length - 1; i >= 0; i--) if (pending[i]![0] === to) pending.splice(i, 1);
      if (wait) pending.push([from, to]);
      done.push([from, to]);
    };
    /** Whether a file left behind is this one, under a name it had. */
    const had = (from: string, name: string) => {
      let at = name;
      for (const [old, next] of pending) if (old === at) at = next;
      return at === from && at !== name;
    };
    for (const [from, asked] of moves) {
      const to = QuestEditorMedia.inFolders(folder, asked);
      if (from === to) continue;
      if (pathKey(from) !== pathKey(to) && File.exists(folder + '/' + to) && !had(from, to)) {
        taken.push(from);
        continue;
      }
      one(from, to);
      names.set(from, to);
      const [dir, toDir] = [from, to].map((n) => n.substring(0, n.length - fileName(n).length)) as [string, string];
      for (const language of LANGUAGES) {
        for (const [variant, toVariant] of [
          [language + '/' + from, language + '/' + to],
          [dir + language + '/' + fileName(from), toDir + language + '/' + fileName(to)],
        ] as const) {
          if (variant !== from && File.exists(folder + '/' + variant) && (!File.exists(folder + '/' + toVariant) || had(variant, toVariant))) one(variant, toVariant);
        }
      }
    }
    for (const reference of references()) {
      const to = names.get(slashed(reference.name));
      if (to !== undefined) reference.set(to);
    }
    return taken;
  },

  delete(folder: string, name: string): void {
    remove(folder, name);
  },

  /** After Undo or Redo: a file moved and saved is again under the name that is used now. */
  follow(folder: string): void {
    const { moves, made, done } = movedIn(folder);
    if (done.length === 0) return;
    const uses = QuestEditorMedia.uses();
    const there = (name: string) => File.exists(folder + '/' + name);
    for (const [now, other] of [...done].reverse().concat(done.map(([from, to]) => [to, from]))) {
      if (there(now) || !there(other) || QuestEditorMedia.usesOf(now, uses).length === 0) continue;
      QuestEditorMedia.write(folder, now, File.readAllBytes(folder + '/' + other));
      made.add(now);
      moves.push([other, now]);
    }
  },

  /** The scenario was saved: the names no longer used go, or the new ones where Undo went back. */
  settle(): void {
    const { folder, moves } = moved;
    moved = { ...moved, moves: [], made: new Set() };
    const uses = QuestEditorMedia.uses();
    for (const [from, to] of moves) {
      const used = QuestEditorMedia.usesOf(from, uses).length > 0;
      const there = File.exists(folder + '/' + from);
      if (!used && there) remove(folder, from);
      else if (QuestEditorMedia.usesOf(to, uses).length === 0) remove(folder, to);
    }
  },

  /** What was not saved is left behind: the files stay under their old names. */
  discard(): void {
    for (const name of moved.made) remove(moved.folder, name);
    moved = { ...moved, moves: [], made: new Set() };
  },
};

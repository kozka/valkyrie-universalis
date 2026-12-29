// A scenario linked to a folder of the computer, in the browsers that open one to write (Chrome and Edge): what is
// saved in the editor is written there too, and what changes there, with any other program, comes in when the editor's
// window is looked at again. The scenario stays in the browser as always (host/storage.ts), so it opens without the
// folder. The links are kept in IndexedDB, the only place that holds a folder's handle, with what both sides held the
// last time (linkPlan.ts says what each needs). Not in Valkyrie, whose editor works on the folder itself.
import { create } from 'zustand';
import { ContentData, Directory, File as ScenarioFile, Game, IniRead, Path, QuestEditSelection, QuestEditor, QuestEditorVersions, fileSystem } from '@universalis/engine';
import { redrawPicture } from './addMedia.ts';
import { samePath } from './campaign.ts';
import { say, useEditor } from './editorState.ts';
import { freeFolder } from './files.ts';
import { isText, planLink, type Gone, type Keep, type LinkPlan, type Sides } from './linkPlan.ts';
import { currentSession, leaveUnsaved, mediaChanged, select } from './session.ts';
import { edi } from './text.ts';

interface Known {
  hash: string;
  /** The file on the computer: unchanged, it is not read again. */
  size: number;
  time: number;
}

interface Link {
  /** The scenario's folder in the Editor folder (a campaign's, for its adventures). */
  root: string;
  handle: Folder;
  /** What both sides held the last time they were the same, by name in lower case. */
  base: Record<string, Known>;
  /** Files deleted in the editor, not yet in the folder. */
  deleted: string[];
  /** The same as the note beside the scenario's versions: without it, the scenario is another (a backup restored). */
  stamp: string;
}

type Permission = 'granted' | 'denied' | 'prompt';
interface Folder extends FileSystemDirectoryHandle {
  entries(): AsyncIterableIterator<[string, FileSystemDirectoryHandle | FileSystemFileHandle]>;
  queryPermission?(how: { mode: 'readwrite' }): Promise<Permission>;
  requestPermission?(how: { mode: 'readwrite' }): Promise<Permission>;
}
type Picker = (options: { id: string; mode: 'readwrite' }) => Promise<Folder>;

export type LinkState =
  /** Both sides the same, or being made the same. */
  | 'linked'
  | 'working'
  /** The browser asks again for the folder, with a press. */
  | 'asleep'
  /** Something to ask, put off. */
  | 'waiting'
  | 'failed';

interface Links {
  /** The name of the folder each scenario is linked to, by the scenario's path in lower case. */
  names: Map<string, string>;
  /** The open scenario's. */
  state: LinkState;
  problem: string;
  asking: { both: string[]; gone: string[]; canRemove: boolean; answer: (how: { keep?: Keep; gone?: Gone } | null) => void } | null;
}

export const useLinks = create<Links>(() => ({ names: new Map(), state: 'linked', problem: '', asking: null }));

const links = new Map<string, Link>();

function keyOf(root: string): string {
  return root.replace(/\\/g, '/').toLowerCase();
}

function namesChanged(): void {
  useLinks.setState({ names: new Map([...links].map(([key, link]) => [key, link.handle.name])) });
}

/** Whether this browser opens folders of the computer to write in them. */
export function canLink(): boolean {
  return typeof (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker === 'function';
}

/** The folder a scenario is linked to, or null. */
export function linkedTo(root: string): string | null {
  return links.get(keyOf(root))?.handle.name ?? null;
}

/* The links kept in IndexedDB */

function store<T>(mode: IDBTransactionMode, action: (links: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('universalis-links', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('links');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction('links', mode);
      const request = action(transaction.objectStore('links'));
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

function keep(link: Link): Promise<unknown> {
  return store('readwrite', (all) => all.put(link, keyOf(link.root))).catch((e: unknown) => console.warn('Link not kept', e));
}

let loading: Promise<void> | null = null;

/** Reads the links, once; those of scenarios that are gone go too. */
export function loadLinks(): Promise<void> {
  loading ??= (async () => {
    if (!canLink()) return;
    const kept = await store<Link[]>('readonly', (all) => all.getAll()).catch(() => []);
    for (const link of kept) {
      if (Directory.exists(link.root)) links.set(keyOf(link.root), link);
      else await forget(link.root);
    }
    namesChanged();
  })();
  return loading;
}

async function forget(root: string): Promise<void> {
  links.delete(keyOf(root));
  await store('readwrite', (all) => all.delete(keyOf(root))).catch(() => undefined);
}

/** Moves a scenario to another folder of the Editor, between one comparison and the next, and its link with it. */
export function moveLink(root: string, move: () => string | null): Promise<void> {
  const next = queue.then(async () => {
    const to = move();
    const link = links.get(keyOf(root));
    if (to === null || link === undefined) return;
    await forget(root);
    link.root = to;
    links.set(keyOf(to), link);
    await keep(link);
    namesChanged();
    syncSoon(to);
  });
  queue = next.catch(() => undefined);
  return next;
}

/** Leaves the scenario and the folder as they are, each on its own. */
export async function unlink(root: string): Promise<void> {
  const note = noteOf(root);
  if (ScenarioFile.exists(note)) ScenarioFile.delete(note);
  await forget(root);
  useLinks.getState().asking?.answer(null);
  namesChanged();
}

function noteOf(root: string): string {
  return QuestEditorVersions.folderOf(root) + '/linked.txt';
}

/** Notes beside the scenario that it is the one this link knows. */
function stampLink(link: Link): void {
  link.stamp = String(Date.now()) + Math.random();
  Directory.createDirectory(QuestEditorVersions.folderOf(link.root));
  ScenarioFile.writeAllText(noteOf(link.root), link.stamp);
}

/* The two sides */

const hashes = new WeakMap<Uint8Array, string>();

/** A hash of a file's content, worked out once while the virtual file system holds the same bytes. */
async function hashOf(bytes: Uint8Array): Promise<string> {
  let hash = hashes.get(bytes);
  if (hash === undefined) {
    hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))].map((b) => b.toString(16).padStart(2, '0')).join('');
    hashes.set(bytes, hash);
  }
  return hash;
}

/** What a scenario is made of; anything else in the folder (drawings to work on, notes, a repository) is left alone. */
const SCENARIO_FILE = /\.(ini|txt|png|jpe?g|dds|pvr|ogg|wav|mp3)$/i;

/**
 * Chrome and Edge neither write nor list .ini files in a folder on Windows (Safe Browsing takes them as dangerous), so
 * there they are kept as quest.ini.txt; a folder from another system, with its .ini, is read as it is.
 */
const INI_AS_TEXT = /\.ini\.txt$/i;

/** Whether this browser refuses .ini files in the folder: the name itself is an error, there or not. */
async function refusesIni(folder: Folder): Promise<boolean> {
  return folder.getFileHandle('quest.ini').then(
    () => false,
    (e: unknown) => e instanceof TypeError,
  );
}

interface There {
  /** Its name in the scenario, and where it is in the folder, which differ in an .ini kept as text. */
  name: string;
  path: string;
  handle: FileSystemFileHandle;
  size: number;
  time: number;
  /** The other one, where both quest.ini and quest.ini.txt are seen: kept the same (settleTwins). */
  twin?: There;
}

async function filesThere(folder: Folder, known: Record<string, unknown>): Promise<Map<string, There>> {
  const found = new Map<string, There>();
  const walk = async (dir: Folder, below: string): Promise<void> => {
    for await (const [entry, handle] of dir.entries()) {
      if (entry.startsWith('.') || entry === 'node_modules' || entry === '__MACOSX') continue;
      const path = below + entry;
      const name = INI_AS_TEXT.test(path) ? path.slice(0, -'.txt'.length) : path;
      if (handle.kind === 'directory') await walk(handle as Folder, path + '/');
      else if (SCENARIO_FILE.test(entry) || Object.hasOwn(known, name.toLowerCase())) {
        const file = await handle.getFile();
        const twin = found.get(name.toLowerCase());
        found.set(name.toLowerCase(), { name, path, handle, size: file.size, time: file.lastModified, ...(twin && { twin }) });
      }
    }
  };
  await walk(folder, '');
  return found;
}

function filesHere(root: string): Map<string, string> {
  const files = fileSystem().listFiles(root, true);
  return new Map(files.map((path) => path.substring(root.length + 1)).map((name) => [name.toLowerCase(), name]));
}

async function bytesOf(there: There): Promise<Uint8Array> {
  return new Uint8Array(await (await there.handle.getFile()).arrayBuffer());
}

async function folderIn(folder: Folder, name: string, create: boolean): Promise<Folder> {
  let dir: FileSystemDirectoryHandle = folder;
  for (const part of name.split('/').slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create });
  return dir as Folder;
}

/** Changed on the computer while the two sides were compared: they are compared again. */
class Changed extends Error {}

/** Files whose names the browser does not take: all the others were written. */
class Refused extends Error {}

/** Files that are there both as .ini and as .ini.txt, with nothing to say which is the good one. */
class Twins extends Error {}

/**
 * A folder used on two systems can hold both quest.ini and quest.ini.txt: the one that changed since the last time is
 * the file, and the other is written after it. When neither is what it was, nothing is chosen for the author.
 */
async function settleTwins(there: Map<string, There>, base: Record<string, Known>): Promise<void> {
  const unsure: string[] = [];
  for (const [key, file] of there) {
    const { twin, ...one } = file;
    if (twin === undefined) continue;
    const [mine, other] = [await hashOf(await bytesOf(one)), await hashOf(await bytesOf(twin))];
    if (mine === other || other === base[key]?.hash) continue;
    if (mine === base[key]?.hash) there.set(key, { ...twin, twin: one });
    else unsure.push(one.name);
  }
  if (unsure.length > 0) throw new Twins(unsure.slice(0, 5).join(', '));
}

/* Making them the same */

interface Watch {
  root: string;
  /** Opens the scenario again, after its files changed. */
  reopen: () => void;
}

let watching: Watch | null = null;
let queue: Promise<unknown> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | null = null;
/** What was asked and put off: not asked again until it is other files, or the author presses it. */
let putOff = '';
/** How many changes the scenario's files have had, and whether something was written in the folder since the last word on it. */
let changes = 0;
let wrote = false;

/** The open scenario, if it is the one of this root and its files can change under it. */
function openIn(root: string): boolean {
  return watching !== null && samePath(watching.root, root);
}

function unsaved(root: string): boolean {
  return openIn(root) && Game.get().currentQuest !== null && samePath(currentSession().root, root) && currentSession().dirty;
}

function syncSoon(root: string, ms = 300): void {
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void sync(root);
  }, ms);
}

/** Makes the scenario and its folder the same, after what is already being done. */
export function sync(root: string): Promise<void> {
  const next = queue.then(() => syncNow(root));
  queue = next;
  return next;
}

async function syncNow(root: string): Promise<void> {
  const link = links.get(keyOf(root));
  if (link === undefined || !Directory.exists(root)) return;
  const show = (state: LinkState, problem = '') => openIn(root) && useLinks.setState({ state, problem });
  try {
    if ((await link.handle.queryPermission?.({ mode: 'readwrite' })) !== undefined && (await link.handle.queryPermission!({ mode: 'readwrite' })) !== 'granted') {
      show('asleep');
      return;
    }
    show('working');
    for (let attempt = 0; ; attempt++) {
      try {
        show(await compare(link));
        return;
      } catch (e) {
        // Another program is writing in the folder: again in a moment
        const busy = e instanceof Changed || (e instanceof DOMException && ['NotReadableError', 'NoModificationAllowedError', 'NotFoundError'].includes(e.name));
        if (!busy || attempt >= 3) throw e;
        await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
      }
    }
  } catch (e) {
    console.warn('Linked folder', e);
    const name = e instanceof DOMException ? e.name : '';
    // Said beside the save, which did go through in the browser
    const saved = useEditor.getState().message === edi('EDITOR_SAVED');
    if (name === 'NotAllowedError') show('asleep');
    else show('failed', name === 'NotFoundError' ? edi('EDITOR_LINK_LOST', link.handle.name) : name === 'NoModificationAllowedError' ? edi('EDITOR_LINK_BUSY') : e instanceof Refused ? edi('EDITOR_LINK_NAMES', e.message) : e instanceof Twins ? edi('EDITOR_LINK_TWINS', link.handle.name, e.message) : edi('EDITOR_LINK_FAILED', e instanceof Error ? e.message : String(e)));
    if (saved && useLinks.getState().state === 'failed') say(edi('EDITOR_LINK_NOT_SAVED', useLinks.getState().problem));
  }
}

async function compare(link: Link): Promise<LinkState> {
  const { root, handle } = link;
  const seen = changes;
  const note = noteOf(root);
  // Not the scenario it was the last time: nothing is taken for granted
  if (!ScenarioFile.exists(note) || ScenarioFile.readAllText(note) !== link.stamp) link.base = {};
  const there = await filesThere(handle, link.base);
  await settleTwins(there, link.base);
  const here = filesHere(root);
  /** What each file held when it was compared: the virtual file system gives the same bytes until it is written. */
  const held = new Map([...here].map(([key, name]) => [key, ScenarioFile.readAllBytes(root + '/' + name)]));
  const sides: Sides[] = [];
  for (const key of new Set([...here.keys(), ...there.keys(), ...Object.keys(link.base)])) {
    const known = link.base[key];
    const file = there.get(key);
    const side: Sides = { name: key };
    if (here.has(key)) side.here = await hashOf(held.get(key)!);
    if (file !== undefined) side.there = known !== undefined && file.twin === undefined && known.size === file.size && known.time === file.time ? known.hash : await hashOf(await bytesOf(file));
    if (known !== undefined) side.base = known.hash;
    sides.push(side);
  }
  const how = { unsaved: unsaved(root), deleted: new Set(link.deleted) };
  let plan = planLink(sides, how);
  /** Whether a file is still as it was compared, and the editor with something unsaved, or nothing, as it was. */
  const steady = (key: string) => {
    const path = root + '/' + (here.get(key) ?? key);
    return (ScenarioFile.exists(path) ? ScenarioFile.readAllBytes(path) : undefined) === held.get(key) && openIn(root) && (!isText(key) || unsaved(root) === how.unsaved);
  };
  // With the scenario not on the editor's screen (a test of it runs), only what it holds goes out
  const quiet = !openIn(root);
  if (!quiet && (plan.both.length > 0 || plan.gone.length > 0)) {
    const about = JSON.stringify([plan.both, plan.gone]);
    if (putOff === about) return finish(link, { ...plan, both: [], gone: [] }, sides, here, there, 'waiting', steady);
    const answer = await ask(plan, here, there, await refusesIni(handle));
    if (answer === null || !links.has(keyOf(root))) {
      putOff = about;
      return 'waiting';
    }
    putOff = '';
    // It may have changed meanwhile: as it is now, with the answer
    if (!openIn(root) || unsaved(root) !== how.unsaved || [...here.values()].some((name) => !ScenarioFile.exists(root + '/' + name))) throw new Changed();
    plan = planLink(sides, { ...how, ...answer });
  }
  if (quiet) plan = { ...plan, pull: [], removeHere: [] };
  const state = await finish(link, plan, sides, here, there, plan.both.length + plan.gone.length > 0 ? 'waiting' : 'linked', steady);
  // Only once nothing saved meanwhile is left to write
  if (seen === changes) {
    if (wrote && state === 'linked' && useEditor.getState().message === edi('EDITOR_SAVED')) say(edi('EDITOR_LINK_SAVED', handle.name));
    wrote = false;
  }
  return state;
}

function ask(plan: LinkPlan, here: Map<string, string>, there: Map<string, There>, asText: boolean): Promise<{ keep?: Keep; gone?: Gone } | null> {
  const names = (keys: string[]) => keys.map((key) => here.get(key) ?? there.get(key)?.name ?? key);
  // As they are called in the folder: a quest.ini may be there, which this browser does not show
  const gone = names(plan.gone).map((name) => (asText && /\.ini$/i.test(name) ? name + '.txt' : name));
  return new Promise<{ keep?: Keep; gone?: Gone } | null>((answer) =>
    useLinks.setState({ asking: { both: names(plan.both), gone, canRemove: !plan.gone.some((key) => /(^|\/)quest\.ini$/.test(key)), answer } }),
  ).finally(() => useLinks.setState({ asking: null }));
}

/** Keeps texts about to be replaced as a version of their quest, to go back to. */
function keepVersions(root: string, files: Map<string, Uint8Array>): void {
  const quests = fileSystem()
    .listFiles(root, true)
    .filter((path) => /\/quest\.ini$/i.test(path))
    .map((path) => path.substring(0, path.lastIndexOf('/')))
    .sort((a, b) => b.length - a.length);
  const byQuest = new Map<string, Map<string, Uint8Array>>();
  for (const [name, bytes] of files) {
    if (!isText(name)) continue;
    const path = root + '/' + name;
    const quest = quests.find((q) => path.toLowerCase().startsWith(q.toLowerCase() + '/')) ?? root;
    const of = byQuest.get(quest) ?? new Map<string, Uint8Array>();
    of.set(path.substring(quest.length + 1), bytes);
    byQuest.set(quest, of);
  }
  for (const [quest, of] of byQuest) QuestEditorVersions.keepFiles(quest, of);
}

async function finish(link: Link, plan: LinkPlan, sides: Sides[], here: Map<string, string>, there: Map<string, There>, state: LinkState, steady: (key: string) => boolean): Promise<LinkState> {
  const { root, handle } = link;
  const by = new Map(sides.map((s) => [s.name, s]));
  const know = (key: string, hash: string, file: File) => (link.base[key] = { hash, size: file.size, time: file.lastModified });
  let changed = false;
  try {
    for (const key of plan.same) {
      const hash = by.get(key)!.here;
      const file = there.get(key);
      if (hash === undefined || file === undefined) {
        if (link.base[key] !== undefined) changed = true;
        delete link.base[key];
      } else if (link.base[key]?.hash !== hash || link.base[key].time !== file.time) {
        link.base[key] = { hash, size: file.size, time: file.time };
        changed = true;
      }
    }

    // To the scenario first, all read before any is written
    const incoming = new Map<string, Uint8Array>();
    for (const key of plan.pull) incoming.set(key, await bytesOf(there.get(key)!));
    const removed = plan.removeHere;
    if (incoming.size > 0 || removed.length > 0) {
      // Saved or changed in the editor while the folder was read: not under it
      if (![...incoming.keys(), ...removed].every(steady)) throw new Changed();
      const replaced = new Map<string, Uint8Array>();
      for (const key of [...incoming.keys(), ...removed]) if (here.has(key)) replaced.set(here.get(key)!, ScenarioFile.readAllBytes(root + '/' + here.get(key)!));
      keepVersions(root, replaced);
      const texts = [...incoming.keys(), ...removed].some(isText);
      const open = openIn(root);
      if (open && texts && unsaved(root)) {
        // The folder's were chosen: what was not saved stays as a version too
        const { localization, data } = QuestEditor.filesToSave();
        const encoder = new TextEncoder();
        QuestEditorVersions.keepFiles(currentSession().folder, new Map([...localization, ...data].map(([name, text]) => [name, encoder.encode(text)])));
        leaveUnsaved();
      }
      for (const [key, bytes] of incoming) {
        const path = root + '/' + (here.get(key) ?? there.get(key)!.name);
        ContentData.textureCache?.delete(path);
        ScenarioFile.writeAllBytes(path, bytes);
        const file = there.get(key)!;
        link.base[key] = { hash: await hashOf(bytes), size: file.size, time: file.time };
      }
      for (const key of removed) {
        ScenarioFile.delete(root + '/' + here.get(key)!);
        delete link.base[key];
      }
      changed = true;
      if (open) {
        for (const key of incoming.keys()) if (!isText(key)) redrawPicture(root + '/' + (here.get(key) ?? there.get(key)!.name), !texts);
        if (texts && openIn(root)) {
          const selection = Game.get().qed?.selection ?? null;
          watching!.reopen();
          if (selection !== null && Game.get().currentQuest?.qd.components.has(selection)) select(selection, true);
        } else mediaChanged();
        const count = incoming.size + removed.length;
        say(count === 1 ? edi('EDITOR_LINK_CAME_ONE', [...incoming.keys(), ...removed].map((key) => there.get(key)?.name ?? here.get(key))[0]!) : edi('EDITOR_LINK_CAME', count));
      }
    }

    // Then to the folder
    const outgoing = new Map<string, Uint8Array>();
    for (const key of plan.push) {
      const file = there.get(key);
      // Its version there changed too, and the editor's was chosen
      if (file !== undefined && isText(key) && by.get(key)!.there !== by.get(key)!.base) outgoing.set(file.name, await bytesOf(file));
    }
    keepVersions(root, outgoing);
    const asText = plan.push.length > 0 && (await refusesIni(handle));
    const refused: string[] = [];
    for (const key of plan.push) {
      const file = there.get(key);
      const name = file?.path ?? here.get(key)! + (asText && /\.ini$/i.test(key) ? '.txt' : '');
      const path = root + '/' + here.get(key)!;
      // Gone meanwhile: the next comparison sees it
      if (!ScenarioFile.exists(path)) throw new Changed();
      const bytes = ScenarioFile.readAllBytes(path);
      let target = file?.handle;
      if (target === undefined) {
        try {
          target = await (await folderIn(handle, name, true)).getFileHandle(Path.getFileName(name), { create: true });
        } catch (e) {
          if (!(e instanceof TypeError)) throw e;
          refused.push(here.get(key)!);
          continue;
        }
      }
      const before = await target.getFile();
      if (file === undefined ? before.size > 0 : before.lastModified !== file.time || before.size !== file.size) throw new Changed();
      const writer = await target.createWritable();
      try {
        await writer.write(bytes as Uint8Array<ArrayBuffer>);
        await writer.close();
      } catch (e) {
        await writer.abort().catch(() => undefined);
        throw e;
      }
      know(key, await hashOf(bytes), await target.getFile());
      changed = true;
      wrote = true;
    }
    const both = [...there].flatMap(([key, { twin }]) => (twin === undefined ? [] : [{ key, twin }]));
    for (const { key, twin } of both) {
      const known = link.base[key];
      const path = root + '/' + (here.get(key) ?? twin.name);
      if (known === undefined || plan.removeThere.includes(key) || !ScenarioFile.exists(path)) continue;
      const bytes = ScenarioFile.readAllBytes(path);
      if ((await hashOf(bytes)) !== known.hash || (await hashOf(await bytesOf(twin))) === known.hash) continue;
      // Changed since it was compared: it is not written over
      const now = await twin.handle.getFile();
      if (now.lastModified !== twin.time || now.size !== twin.size) throw new Changed();
      const writer = await twin.handle.createWritable();
      await writer.write(bytes as Uint8Array<ArrayBuffer>);
      await writer.close();
    }
    const removing = plan.removeThere.flatMap((key) => {
      const { twin, ...file } = there.get(key)!;
      return twin === undefined ? [{ key, file }] : [{ key, file: twin }, { key, file }];
    });
    for (const { key, file } of removing) {
      const now = await file.handle.getFile();
      if (now.lastModified !== file.time || now.size !== file.size) throw new Changed();
      await (await folderIn(handle, file.path, false)).removeEntry(Path.getFileName(file.path));
      delete link.base[key];
      changed = true;
      wrote = true;
      // The folders left empty; one with anything in it is not taken away
      for (let dir = file.path; dir.includes('/'); ) {
        dir = dir.substring(0, dir.lastIndexOf('/'));
        const gone = await (await folderIn(handle, dir, false)).removeEntry(Path.getFileName(dir)).then(() => true, () => false);
        if (!gone) break;
      }
    }
    // A file deleted that is there again, or gone already
    link.deleted = link.deleted.filter((key) => !here.has(key) && link.base[key] !== undefined);
    if (refused.length > 0) throw new Refused(refused.slice(0, 5).join(', '));
  } finally {
    if (changed) {
      stampLink(link);
      if (links.has(keyOf(root))) await keep(link);
    }
  }
  return state;
}

/** Files the author deleted in the editor, after saying they go from the computer too: names from the open quest's folder. */
export function deletedHere(folder: string, names: readonly string[]): void {
  const { root } = currentSession();
  const link = links.get(keyOf(root));
  if (link === undefined) return;
  link.deleted.push(...names.map((name) => (folder + '/' + name).substring(root.length + 1).toLowerCase()));
  void keep(link);
}

/** While a scenario is on the editor's screen: what is saved goes to its folder, and what changes there comes in. */
export function watchLink(root: string, reopen: () => void): () => void {
  const watch: Watch = { root, reopen };
  watching = watch;
  useLinks.setState({ state: 'linked', problem: '' });
  putOff = '';
  void loadLinks().then(() => (watching === watch ? sync(root) : undefined));
  const below = root.toLowerCase() + '/';
  const stop = fileSystem().onChange((change) => {
    if (!links.has(keyOf(root)) || !change.path.toLowerCase().startsWith(below)) return;
    changes++;
    syncSoon(root);
  });
  const back = () => {
    if (document.visibilityState === 'visible' && links.has(keyOf(root))) syncSoon(root, 100);
  };
  window.addEventListener('focus', back);
  document.addEventListener('visibilitychange', back);
  return () => {
    stop();
    window.removeEventListener('focus', back);
    document.removeEventListener('visibilitychange', back);
    if (watching === watch) watching = null;
    useLinks.getState().asking?.answer(null);
  };
}

/** The author pressed the link's sign: asks the browser for the folder again, and what was put off. */
export async function wake(root: string): Promise<void> {
  putOff = '';
  await links.get(keyOf(root))?.handle.requestPermission?.({ mode: 'readwrite' });
  await sync(root);
  sayProblem();
}

function sayProblem(): void {
  const { state, problem } = useLinks.getState();
  if (state === 'failed') say(problem);
}

/** A press that opens a linked scenario asks the browser for its folder, if it does not have it. */
export async function askForFolder(root: string): Promise<void> {
  const handle = links.get(keyOf(root))?.handle;
  if (handle?.queryPermission === undefined || (await handle.queryPermission({ mode: 'readwrite' })) !== 'prompt') return;
  await handle.requestPermission?.({ mode: 'readwrite' }).catch(() => undefined);
}

/* Linking */

async function pick(): Promise<Folder | null> {
  try {
    return await (window as unknown as { showDirectoryPicker: Picker }).showDirectoryPicker({ id: 'scenario', mode: 'readwrite' });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null;
    throw e;
  }
}

async function has(folder: Folder, name: string): Promise<File | null> {
  for await (const [entry, handle] of folder.entries()) if (handle.kind === 'file' && entry.toLowerCase() === name) return handle.getFile();
  return null;
}

/** The scenario's quest.ini in a folder, as it is or as text. */
async function questIniOf(folder: Folder): Promise<File | null> {
  return (await has(folder, 'quest.ini')) ?? (await has(folder, 'quest.ini.txt'));
}

/** What a folder holds, but for what the system or a repository puts in one. */
async function inside(folder: Folder): Promise<string[]> {
  const names: string[] = [];
  for await (const [entry] of folder.entries()) if (!/^(\.|desktop\.ini$|thumbs\.db$)/i.test(entry)) names.push(entry.toLowerCase());
  return names;
}

/** A scenario whose .ini files are there and this browser does not show: its texts are seen, and no quest.ini. */
async function hidesScenario(folder: Folder): Promise<boolean> {
  return (await inside(folder)).some((name) => /^localization\..*\.txt$/.test(name)) && (await refusesIni(folder));
}

async function linkedWith(folder: Folder): Promise<Link | null> {
  for (const link of links.values()) if (await link.handle.isSameEntry(folder)) return link;
  return null;
}

async function add(root: string, handle: Folder, base: Record<string, Known> = {}): Promise<void> {
  const link: Link = { root, handle, base, deleted: [], stamp: '' };
  stampLink(link);
  links.set(keyOf(root), link);
  await keep(link);
  namesChanged();
}

/** Links the open scenario to a folder the author chooses: an empty one, or a new one in it with the scenario's name. */
export async function linkToFolder(root: string): Promise<void> {
  await loadLinks();
  let folder = await pick();
  if (folder === null) return;
  if ((await questIniOf(folder)) !== null) {
    say(edi('EDITOR_LINK_TAKEN', folder.name));
    return;
  }
  // Opening it from the list would not see it either
  if (await hidesScenario(folder)) {
    say(edi('EDITOR_LINK_HIDDEN', folder.name));
    return;
  }
  const held = await inside(folder);
  if (held.length > 0) {
    const base = Path.getFileName(root);
    let name = base;
    for (let n = 2; held.includes(name.toLowerCase()); n++) name = base + n;
    folder = (await folder.getDirectoryHandle(name, { create: true })) as Folder;
  }
  await add(root, folder);
  await sync(root);
  sayProblem();
  if (useLinks.getState().state === 'linked') say(edi((await refusesIni(folder)) ? 'EDITOR_LINK_MADE_TEXT' : 'EDITOR_LINK_MADE', folder.name));
}

/**
 * Brings a scenario of the computer in, linked to its folder; the one already linked to it opens instead, and an empty
 * folder starts a new one. Returns its path and whether it is new, or null.
 */
export async function openFolder(): Promise<{ root: string; made: boolean } | null> {
  await loadLinks();
  let folder = await pick();
  if (folder === null) return null;
  let questIni = await questIniOf(folder);
  if (questIni === null && (await inside(folder)).length === 0) {
    const linked = await linkedWith(folder);
    if (linked !== null) return { root: linked.root, made: false };
    const root = new QuestEditSelection().tryCreateQuest(freeFolder(folder.name), folder.name);
    if (root === null) return null;
    await add(root, folder);
    return { root, made: true };
  }
  if (questIni === null) {
    // The folder it is in was chosen
    const below: Folder[] = [];
    for await (const [, handle] of folder.entries()) if (handle.kind === 'directory' && (await questIniOf(handle as Folder)) !== null) below.push(handle as Folder);
    if (below.length !== 1) {
      say(edi(below.length > 0 ? 'EDITOR_LINK_SEVERAL' : (await refusesIni(folder)) ? 'EDITOR_LINK_HIDDEN' : 'EDITOR_IMPORT_NO_QUEST', folder.name));
      return null;
    }
    folder = below[0]!;
    questIni = (await questIniOf(folder))!;
  }
  const linked = await linkedWith(folder);
  if (linked !== null) return { root: linked.root, made: false };
  const type = IniRead.readFromString(await questIni.text()).get('Quest', 'type');
  if (type !== '' && type !== Game.get().gameType.typeName()) {
    say(edi('EDITOR_LINK_OTHER_GAME', folder.name));
    return null;
  }
  // All read before any is written: a scenario comes in whole or not at all
  const files = await filesThere(folder, {});
  try {
    await settleTwins(files, {});
  } catch (e) {
    if (!(e instanceof Twins)) throw e;
    say(edi('EDITOR_LINK_TWINS', folder.name, e.message));
    return null;
  }
  const bytes = new Map<string, Uint8Array>();
  for (const file of files.values()) bytes.set(file.name, await bytesOf(file));
  const root = QuestEditSelection.editorLocation() + '/' + freeFolder(folder.name);
  for (const [name, content] of bytes) ScenarioFile.writeAllBytes(root + '/' + name, content);
  // Both the same from the start, so that a save before they are first compared is not taken for a change on both sides
  const base: Record<string, Known> = {};
  for (const [key, file] of files) base[key] = { hash: await hashOf(bytes.get(file.name)!), size: file.size, time: file.time };
  await add(root, folder, base);
  return { root, made: false };
}

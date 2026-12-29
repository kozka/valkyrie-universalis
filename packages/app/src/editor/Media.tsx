// The scenario's pictures and sounds, as a gallery by folder: to add (chosen or dropped, a whole folder too), look at,
// listen to, move by dragging, rename, replace and delete, with who uses each. A move changes every place that names
// the file (QuestEditorMedia). Not in Valkyrie, whose author puts them in the scenario's folder by hand.
import { useEffect, useRef, useState, type DragEvent as ReactDragEvent } from 'react';
import {
  CommonStringKeys,
  Directory,
  EditorComponentEvent,
  EditorComponentQuest,
  EditorComponentTile,
  EditorComponentToken,
  EditorComponentUI,
  File as ScenarioFile,
  Game,
  Mathf,
  QUEST_SELECTION,
  QuestData,
  QuestEditorMedia,
  mediaKind,
  type MediaFile,
} from '@universalis/engine';
import { folderFiles } from '../host/importSource.ts';
import { run } from '../ui/run.ts';
import { val } from '../ui/text.ts';
import { MEDIA_DRAG, addDropped, addMedia, bringsFiles, dragMedia, draggedMedia, folderOf, inFolder, putMedia, readMedia, scenarioFolder, useMedia } from './addMedia.ts';
import { deletedHere, useLinks } from './linked.ts';
import { LazyPicture } from './Chooser.tsx';
import { Tool } from './chrome.tsx';
import { redrawOnBoard } from './EditorMap.tsx';
import { say, useEditor } from './editorState.ts';
import { Icon, typeIcon, type IconName } from './Icon.tsx';
import { Item, type MapPress } from './MapMenu.tsx';
import { change, currentSession, mediaChanged, select } from './session.ts';
import { ListenButton } from './sounds.tsx';
import { edi } from './text.ts';

/** A file this big makes the scenario slow to download and to show. */
const HEAVY = { picture: 3 << 20, sound: 6 << 20 };

function sizeText(bytes: number): string {
  return bytes >= 1 << 20 ? edi('EDITOR_FILE_SIZE_MB', (bytes / (1 << 20)).toFixed(1)) : edi('EDITOR_FILE_SIZE', Math.max(1, Math.round(bytes / 1024)));
}

function lastName(name: string): string {
  return name.substring(name.lastIndexOf('/') + 1);
}

/** Moves files, as a change Undo takes back when something names them, and says which could not be. */
function moveFiles(moves: [string, string][]): void {
  const real = moves.filter(([from, to]) => from !== to);
  if (real.length === 0) return;
  run(() => {
    const folder = scenarioFolder();
    let taken: string[] = [];
    const move = () => {
      taken = QuestEditorMedia.move(folder, real);
    };
    const uses = QuestEditorMedia.uses();
    if (real.some(([from]) => QuestEditorMedia.usesOf(from, uses).length > 0)) change(edi('EDITOR_MEDIA_MOVE_STEP', real.length === 1 ? lastName(real[0]![0]) : real.length), move);
    else move();
    mediaChanged();
    useMedia.setState({ chosen: real.filter(([from]) => !taken.includes(from)).map(([, to]) => QuestEditorMedia.inFolders(folder, to)) });
    if (taken.length > 0) say(edi('EDITOR_MEDIA_TAKEN', taken.map(lastName).join(', ')));
  });
}

/** What a picture or a sound can be put on: a piece on the map, a UI element, an event, or the scenario's cover. */
function use(name: string, on: string): void {
  const game = Game.get();
  if (on === QUEST_SELECTION) {
    run(() => change(edi('EDITOR_EDIT_STEP', val('QUEST')), () => EditorComponentQuest.selectImage(name)));
    return;
  }
  const c = game.currentQuest!.qd.components.get(on);
  run(() =>
    change(edi('EDITOR_EDIT_STEP', on), () => {
      if (mediaKind(name) === 'sound') {
        if (c instanceof QuestData.Event) EditorComponentEvent.selectEventAudio(c, name);
        return;
      }
      if (c instanceof QuestData.Tile) EditorComponentTile.selectCustomImage(c, name);
      else if (c instanceof QuestData.Token) EditorComponentToken.selectCustomImage(c, name);
      else if (c instanceof QuestData.UI) EditorComponentUI.selectImage(c, name);
      if (c instanceof QuestData.Tile || c instanceof QuestData.Token) redrawOnBoard(on);
    }),
  );
}

function canUse(name: string, on: string): boolean {
  const c = Game.get().currentQuest!.qd.components.get(on);
  if (mediaKind(name) === 'sound') return c instanceof QuestData.Event;
  return on === QUEST_SELECTION || c instanceof QuestData.Tile || c instanceof QuestData.Token || c instanceof QuestData.UI;
}

/** What a dropped file can be used for there: the pieces under it, or a new one with the picture. */
export function MediaDropMenu({ press, name, onClose }: { press: MapPress; name: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: press.x, top: press.y });
  useEffect(() => {
    const menu = box.current!;
    const map = menu.offsetParent;
    if (map instanceof HTMLElement) {
      setPlace({ left: Math.max(0, Math.min(press.x, map.clientWidth - menu.offsetWidth - 4)), top: Math.max(0, Math.min(press.y, map.clientHeight - menu.offsetHeight - 4)) });
    }
    menu.querySelector<HTMLElement>('button')?.focus();
    const away = (e: PointerEvent) => {
      if (!menu.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key);
    };
  }, [press, onClose]);
  const game = Game.get();
  const sound = mediaKind(name) === 'sound';
  const pieces = press.names.filter((piece) => canUse(name, piece));
  const make = (type: 'Token' | 'Tile') =>
    run(() =>
      change(edi('EDITOR_NEW_COMPONENT', edi(type === 'Token' ? 'EDITOR_MEDIA_NEW_TOKEN' : 'EDITOR_MEDIA_NEW_TILE')), () => {
        const made = game.qed!.newComponent(type)!;
        const c = game.currentQuest!.qd.components.get(made)!;
        const round = type === 'Tile' ? game.gameType.tileRound() : game.gameType.selectionRound();
        c.location.x = Math.fround(round * Mathf.round(press.at.x / round));
        c.location.y = Math.fround(round * Mathf.round(press.at.y / round));
        if (c instanceof QuestData.Token) EditorComponentToken.selectCustomImage(c, name);
        else EditorComponentTile.selectCustomImage(c as QuestData.Tile, name);
        redrawOnBoard(made);
      }),
    );
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <div className="editor-menu-list editor-map-menu" role="menu" aria-label={edi('EDITOR_MEDIA_USE', lastName(name))} ref={box} style={place}>
      <p className="editor-map-menu-title">
        <Icon name={sound ? 'sound' : 'picture'} />
        {lastName(name)}
      </p>
      {pieces.map((piece) => (
        <Item key={piece} icon={typeIcon(game.currentQuest!.qd.components.get(piece)!.typeDynamic)} label={edi(sound ? 'EDITOR_MEDIA_SOUND_OF' : 'EDITOR_MEDIA_PICTURE_OF', piece)} onClick={then(() => use(name, piece))} />
      ))}
      {sound && pieces.length === 0 && <p className="quiet">{edi('EDITOR_MEDIA_SOUND_NOWHERE')}</p>}
      {!sound && pieces.length > 0 && <hr />}
      {!sound && <Item icon="token" label={edi('EDITOR_MEDIA_NEW_TOKEN')} onClick={then(() => make('Token'))} />}
      {!sound && <Item icon="tile" label={edi('EDITOR_MEDIA_NEW_TILE')} onClick={then(() => make('Tile'))} />}
    </div>
  );
}

/** A button that opens the computer's window to choose files, or a folder. */
function Choose({ icon, label, accept, folder = false, multiple = true, onFiles }: { icon: IconName; label: string; accept?: string; folder?: boolean; multiple?: boolean; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Tool icon={icon} label={label} text={label} onClick={() => input.current?.click()} />
      <input
        type="file"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        multiple={multiple}
        accept={accept}
        ref={(element) => {
          input.current = element;
          if (folder) element?.setAttribute('webkitdirectory', '');
        }}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
  );
}

/** A name to write: kept with Enter or on leaving the field, left with Escape. */
function NameField({ label, value, after = '', onName, onLeave }: { label: string; value: string; after?: string; onName: (name: string) => void; onLeave?: () => void }) {
  const [text, setText] = useState(value);
  const left = useRef(false);
  const keep = () => {
    if (left.current) return;
    if (text.trim() !== '' && text !== value) onName(text.trim());
    onLeave?.();
  };
  return (
    <span className="editor-media-name">
      <input
        type="text"
        aria-label={label}
        autoFocus={onLeave !== undefined}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={keep}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          setText(value);
          left.current = true;
          e.currentTarget.blur();
          left.current = false;
          onLeave?.();
        }}
      />
      {after !== '' && <span className="quiet">{after}</span>}
    </span>
  );
}

/** What is chosen: who uses it, its name and its folder, and what can be done with it. */
function Chosen({ files, folders, uses }: { files: MediaFile[]; folders: string[]; uses: Map<string, string[]> }) {
  const [deleting, setDeleting] = useState(false);
  const [newFolder, setNewFolder] = useState(false);
  const linked = useLinks((s) => s.names.get(currentSession().root.toLowerCase()));
  const only = files.length === 1 ? files[0]! : null;
  const users = [...new Set(files.flatMap((f) => QuestEditorMedia.usesOf(f.name, uses)))];
  const selection = Game.get().qed?.selection ?? QUEST_SELECTION;
  const all = files.map((f) => f.name).join('\n');
  useEffect(() => {
    setDeleting(false);
    setNewFolder(false);
  }, [all]);
  const extension = only === null ? '' : only.name.substring(only.name.lastIndexOf('.'));
  const moveTo = (folder: string) => moveFiles(files.map((f) => [f.name, inFolder(folder, lastName(f.name))]));
  const where = new Set(files.map((f) => folderOf(f.name)));
  const userName = (user: string) => (user === 'Quest' ? edi('EDITOR_MEDIA_COVER') : user);
  const replace = (file: File) =>
    void readMedia({ name: file.name, size: file.size, stream: async () => file.stream() })
      .catch(() => null)
      .then((read) =>
        run(() => {
          if (read === null || mediaKind(read.name) !== only!.kind) {
            say(edi('EDITOR_MEDIA_REFUSED', file.name));
            return;
          }
          putMedia(only!.name, read.bytes);
          mediaChanged();
          say(edi('EDITOR_MEDIA_REPLACED', only!.name));
        }),
      );
  const remove = () =>
    run(() => {
      deletedHere(scenarioFolder(), files.map((f) => f.name));
      for (const f of files) QuestEditorMedia.delete(scenarioFolder(), f.name);
      useMedia.setState({ chosen: [] });
      mediaChanged();
      say(only !== null ? edi('EDITOR_DELETED', only.name) : edi('EDITOR_MEDIA_DELETED', files.length));
    });
  return (
    <aside className="editor-media-chosen" aria-label={edi('EDITOR_MEDIA_CHOSEN')}>
      {only === null ? (
        <p>{edi('EDITOR_MEDIA_MANY', files.length)}</p>
      ) : (
        <>
          <NameField key={only.name} label={edi('EDITOR_MEDIA_NAME')} value={lastName(only.name).slice(0, -extension.length)} after={extension} onName={(name) => moveFiles([[only.name, inFolder(folderOf(only.name), QuestEditorMedia.cleanName(name.replace(/[/\\]/g, '_') + extension))]])} />
          <p className="quiet">{sizeText(only.size)}{only.size > HEAVY[only.kind] && ' · ' + edi('EDITOR_MEDIA_HEAVY_NOTE')}</p>
        </>
      )}
      <p className="editor-media-users">
        {users.length > 0 && <span className="quiet">{edi('EDITOR_MEDIA_USED_BY')}</span>}
        {users.length === 0
          ? edi('EDITOR_MEDIA_NOBODY')
          : users.map((user) => (
              <button key={user} type="button" className="editor-link" onClick={() => run(() => select(user === 'Quest' ? QUEST_SELECTION : user))}>
                {userName(user)}
              </button>
            ))}
      </p>
      {newFolder ? (
        <NameField label={edi('EDITOR_MEDIA_NEW_FOLDER')} value="" onName={(name) => moveTo(QuestEditorMedia.cleanName(name))} onLeave={() => setNewFolder(false)} />
      ) : (
        <label className="editor-media-folder-pick">
          <span>{edi('EDITOR_MEDIA_FOLDER')}</span>
          <select value={where.size === 1 ? [...where][0] : '?'} onChange={(e) => (e.target.value === '+' ? setNewFolder(true) : moveTo(e.target.value))}>
            {where.size > 1 && <option value="?" disabled />}
            {folders.map((folder) => (
              <option key={folder} value={folder}>
                {folder === '' ? edi('EDITOR_MEDIA_TOP') : folder}
              </option>
            ))}
            <option value="+">{edi('EDITOR_MEDIA_NEW_FOLDER')}…</option>
          </select>
        </label>
      )}
      <div className="editor-media-actions">
        {only !== null && canUse(only.name, selection) && (
          <Tool icon="link" label={selection === QUEST_SELECTION ? edi('EDITOR_MEDIA_AS_COVER') : edi('EDITOR_MEDIA_PUT_ON', selection)} text={selection === QUEST_SELECTION ? edi('EDITOR_MEDIA_AS_COVER') : edi('EDITOR_MEDIA_PUT_ON', selection)} onClick={() => use(only.name, selection)} />
        )}
        {only !== null && <Choose icon="reload" label={edi('EDITOR_MEDIA_REPLACE')} multiple={false} accept={only.kind === 'picture' ? 'image/*' : '.ogg'} onFiles={([file]) => replace(file!)} />}
        {!deleting && <Tool icon="trash" label={CommonStringKeys.DELETE.translate()} text={CommonStringKeys.DELETE.translate()} onClick={() => setDeleting(true)} />}
      </div>
      {deleting && (
        <span className="editor-confirm" role="alert">
          <span>
            {only !== null ? edi('EDITOR_MEDIA_DELETE_CONFIRM', only.name) : edi('EDITOR_MEDIA_DELETE_MANY', files.length)} {users.length > 0 && edi('EDITOR_MEDIA_DELETE_USED', users.map(userName).join(', '))}{' '}
            {linked !== undefined && edi('EDITOR_MEDIA_DELETE_LINKED', linked)}
          </span>
          <button type="button" className="button back" onClick={remove}>
            {CommonStringKeys.DELETE.translate()}
          </button>
          <button type="button" className="button" onClick={() => setDeleting(false)}>
            {CommonStringKeys.CANCEL.translate()}
          </button>
        </span>
      )}
    </aside>
  );
}

function Card({ file, folder, users, chosen, onChoose }: { file: MediaFile; folder: string; users: number; chosen: boolean; onChoose: (more: boolean) => void }) {
  const drag = (e: ReactDragEvent) => {
    // The one held first: on the map, only that one is used
    const names = chosen ? [file.name, ...useMedia.getState().chosen.filter((name) => name !== file.name)] : [file.name];
    dragMedia(names);
    e.dataTransfer.setData(MEDIA_DRAG, names.join('\n'));
    e.dataTransfer.effectAllowed = 'copyMove';
  };
  const heavy = file.size > HEAVY[file.kind];
  return (
    <li className={'editor-media-card' + (chosen ? ' editor-media-card-chosen' : '')} draggable onDragStart={drag} onDragEnd={() => dragMedia([])}>
      <button type="button" aria-pressed={chosen} title={file.name} onClick={(e) => onChoose(e.ctrlKey || e.metaKey || e.shiftKey)}>
        {file.kind === 'picture' ? <LazyPicture file={folder + '/' + file.name} name={lastName(file.name)} /> : <Icon name="sound" className="editor-media-sound" />}
        <span className="editor-media-label">{lastName(file.name)}</span>
        <span className={'editor-media-note' + (users === 0 || heavy ? ' editor-media-warn' : '')}>
          {heavy ? sizeText(file.size) + ' · ' : ''}
          {users === 0 ? edi('EDITOR_MEDIA_UNUSED') : users === 1 ? edi('EDITOR_MEDIA_USED_ONE') : edi('EDITOR_MEDIA_USED', users)}
        </span>
      </button>
      {file.kind === 'sound' && <ListenButton name={file.name} />}
    </li>
  );
}

type Show = 'all' | 'picture' | 'sound' | 'unused' | 'heavy';

export function Media({ folder }: { folder: string }) {
  useEditor((s) => s.revision);
  const chosen = useMedia((s) => s.chosen);
  const asking = useMedia((s) => s.asking);
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [over, setOver] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);

  // What was just added or moved, in sight
  const main = useRef<HTMLDivElement>(null);
  useEffect(() => {
    main.current?.querySelector('.editor-media-card-chosen')?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);

  const files = QuestEditorMedia.files(folder);
  const uses = QuestEditorMedia.uses();
  const usersOf = (f: MediaFile) => QuestEditorMedia.usesOf(f.name, uses).length;
  const words = search.trim().toLowerCase();
  const matches = (f: MediaFile, what: Show) => what === 'all' || (what === 'unused' ? usersOf(f) === 0 : what === 'heavy' ? f.size > HEAVY[f.kind] : f.kind === what);
  const shown = files.filter((f) => matches(f, show) && f.name.toLowerCase().includes(words));
  // The folders with something of these in them, and the empty ones made here
  const folders = [...new Set(['', ...files.map((f) => folderOf(f.name)), ...emptyFolders(folder)])].sort((a, b) => a.localeCompare(b));
  const picked = files.filter((f) => chosen.includes(f.name));
  const filtering = words !== '' || show !== 'all';

  const drop = (to: string | null) => ({
    onDragOver: (e: ReactDragEvent) => {
      if (!bringsFiles(e) && !(to !== null && e.dataTransfer.types.includes(MEDIA_DRAG))) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(to ?? '*');
    },
    onDragLeave: (e: ReactDragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
    },
    onDrop: (e: ReactDragEvent) => {
      setOver(null);
      if (bringsFiles(e)) {
        e.preventDefault();
        e.stopPropagation();
        void addDropped(e.dataTransfer, to);
      } else if (to !== null && e.dataTransfer.types.includes(MEDIA_DRAG)) {
        e.preventDefault();
        e.stopPropagation();
        moveFiles(draggedMedia().map((name) => [name, inFolder(to, lastName(name))]));
      }
    },
  });
  const add = (given: File[]) => void addMedia(folderFiles(given), null).catch(() => say(edi('EDITOR_MEDIA_FAILED')));
  const makeFolder = (name: string) =>
    run(() => {
      const clean = QuestEditorMedia.cleanName(name);
      if (clean === '') return;
      Directory.createDirectory(folder + '/' + clean);
      mediaChanged();
    });
  const renameFolder = (from: string, name: string) => {
    const to = QuestEditorMedia.cleanName(name);
    // Only its letter case: the same folder on Windows
    if (to === '' || to.toLowerCase() === from.toLowerCase()) return;
    const inside = files.filter((f) => folderOf(f.name) === from || f.name.startsWith(from + '/'));
    if (inside.length > 0) return moveFiles(inside.map((f) => [f.name, to + f.name.substring(from.length)]));
    run(() => Directory.delete(folder + '/' + from));
    makeFolder(to);
  };

  return (
    <div className={'editor-media' + (over === '*' ? ' editor-media-over' : '')} {...drop(null)}>
      <div className="editor-media-main" ref={main}>
        <div className="editor-media-bar">
          <Choose icon="plus" label={edi('EDITOR_MEDIA_ADD')} accept="image/*,.ogg,.oga,audio/*" onFiles={add} />
          <Choose icon="folder" label={edi('EDITOR_MEDIA_ADD_FOLDER')} folder onFiles={add} />
          <Tool icon="folderPlus" label={edi('EDITOR_MEDIA_NEW_FOLDER')} text={edi('EDITOR_MEDIA_NEW_FOLDER')} onClick={() => setNaming('')} />
          <input type="search" placeholder={edi('EDITOR_MEDIA_SEARCH')} aria-label={edi('EDITOR_MEDIA_SEARCH')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label={edi('EDITOR_MEDIA_SHOW')} value={show} onChange={(e) => setShow(e.target.value as Show)}>
            {(['all', 'picture', 'sound', 'unused', 'heavy'] as const).map((what) => (
              <option key={what} value={what}>
                {edi('EDITOR_MEDIA_SHOW_' + what.toUpperCase(), files.filter((f) => matches(f, what)).length)}
              </option>
            ))}
          </select>
          <span className="quiet">{sizeText(files.reduce((sum, f) => sum + f.size, 0))}</span>
        </div>
        {asking !== null && (
          <span className="editor-confirm" role="alert">
            <span>{asking.names.length === 1 ? edi('EDITOR_MEDIA_SAME_ONE', asking.names[0]!) : edi('EDITOR_MEDIA_SAME', asking.names.length, asking.names.slice(0, 4).map(lastName).join(', '))}</span>
            <button type="button" className="button primary" onClick={() => asking.answer('replace')}>
              {edi('EDITOR_MEDIA_REPLACE_THEM')}
            </button>
            <button type="button" className="button" onClick={() => asking.answer('both')}>
              {edi('EDITOR_MEDIA_KEEP_BOTH')}
            </button>
            <button type="button" className="button" onClick={() => asking.answer('cancel')}>
              {CommonStringKeys.CANCEL.translate()}
            </button>
          </span>
        )}
        {naming === '' && <NameField label={edi('EDITOR_MEDIA_NEW_FOLDER')} value="" onName={makeFolder} onLeave={() => setNaming(null)} />}
        {files.length === 0 && <p className="editor-media-empty quiet">{edi('EDITOR_MEDIA_EMPTY')}</p>}
        {folders.map((dir) => {
          const inside = shown.filter((f) => folderOf(f.name) === dir);
          if (inside.length === 0 && (filtering || dir === '')) return null;
          return (
            <section key={dir} className={'editor-media-folder' + (over === dir ? ' editor-media-over' : '')} aria-label={dir === '' ? edi('EDITOR_MEDIA_TOP') : dir} {...drop(dir)}>
              <h3>
                <Icon name="folder" />
                {naming === dir && dir !== '' ? (
                  <NameField label={edi('EDITOR_MEDIA_RENAME_FOLDER')} value={dir} onName={(name) => renameFolder(dir, name)} onLeave={() => setNaming(null)} />
                ) : (
                  <span>{dir === '' ? edi('EDITOR_MEDIA_TOP') : dir}</span>
                )}
                <span className="quiet">{inside.length}</span>
                {dir !== '' && naming !== dir && <Tool icon="pencil" label={edi('EDITOR_MEDIA_RENAME_FOLDER')} onClick={() => setNaming(dir)} />}
                {dir !== '' && emptyFolders(folder).includes(dir) && (
                  <Tool
                    icon="trash"
                    label={edi('EDITOR_MEDIA_DELETE_FOLDER')}
                    onClick={() =>
                      run(() => {
                        Directory.delete(folder + '/' + dir);
                        mediaChanged();
                      })
                    }
                  />
                )}
              </h3>
              <ul>
                {inside.map((f) => (
                  <Card
                    key={f.name}
                    file={f}
                    folder={folder}
                    users={usersOf(f)}
                    chosen={chosen.includes(f.name)}
                    onChoose={(more) =>
                      useMedia.setState(({ chosen: now }) => ({
                        chosen: !more ? (now.length === 1 && now[0] === f.name ? [] : [f.name]) : now.includes(f.name) ? now.filter((name) => name !== f.name) : [...now, f.name],
                      }))
                    }
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {picked.length > 0 && <Chosen files={picked} folders={folders} uses={uses} />}
    </div>
  );
}

/** The folders of the scenario with nothing in them, made here to fill. */
function emptyFolders(folder: string): string[] {
  const empty: string[] = [];
  const look = (at: string) => {
    for (const dir of Directory.getDirectories(at)) {
      if (ScenarioFile.exists(dir + '/quest.ini')) continue;
      if (Directory.getFiles(dir).length === 0 && Directory.getDirectories(dir).length === 0) empty.push(dir.substring(folder.length + 1));
      else look(dir);
    }
  };
  look(folder);
  return empty;
}

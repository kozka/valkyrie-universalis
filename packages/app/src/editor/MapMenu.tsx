// What a right click on the map offers: what is done most with the piece there (turn it, change it for another, its
// colour or size, another as it, the event it appears with, rename it, lock it, delete it), the finer things being the
// panel's; what else lies under the pointer, to go on to it; and to make a component there, which is all there is on the
// empty table, with the lock of every tile. Not in Valkyrie, whose editor has no menu on the map.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import {
  CommonStringKeys,
  EditorComponentDoor,
  EditorComponentEvent,
  EditorComponentMPlace,
  EditorComponentToken,
  Game,
  Mathf,
  QuestData,
  QuestEditorData,
  type EditorChoice,
} from '@universalis/engine';
import { run } from '../ui/run.ts';
import { val } from '../ui/text.ts';
import { Palette } from './Colours.tsx';
import { inOrder, makes, typeName } from './ComponentList.tsx';
import { duplicatePiece, redrawOnBoard, turnSelected } from './EditorMap.tsx';
import { useEditor } from './editorState.ts';
import { Icon, typeIcon, type IconName } from './Icon.tsx';
import { setLayout } from './layout.ts';
import { PickList, choiceLabel } from './Pick.tsx';
import { PieceChooser, edit, sizeLabel, tileWindow, tokenWindow, type Open } from './PiecePanel.tsx';
import { change, isLocked, lock, select } from './session.ts';
import { edi } from './text.ts';

/** A right click: where on the map's box, on which point of the board, and the pieces there, the topmost first. */
export interface MapPress {
  x: number;
  y: number;
  at: { x: number; y: number };
  names: string[];
}

/** An entry; `more` opens something else in the menu's place or beside it. */
function Item({ icon, label, keys, more = false, checked, danger = false, disabled = false, onClick }: { icon?: IconName; label: string; keys?: string; more?: boolean; checked?: boolean; danger?: boolean; disabled?: boolean; onClick: (button: HTMLButtonElement) => void }) {
  return (
    <button
      type="button"
      role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={checked}
      aria-haspopup={more || undefined}
      className={danger ? 'editor-menu-danger' : undefined}
      disabled={disabled}
      onClick={(e) => onClick(e.currentTarget)}
    >
      {checked === true ? <Icon name="check" /> : icon !== undefined ? <Icon name={icon} /> : <span className="editor-icon" />}
      <span>{label}</span>
      {keys !== undefined && <kbd aria-hidden="true">{keys}</kbd>}
      {more && <Icon name="chevron" className="editor-menu-more" />}
    </button>
  );
}

/** The types to make where the press was: what lies on the board goes there. */
function Create({ press, onClose }: { press: MapPress; onClose: () => void }) {
  const game = Game.get();
  const placed = ['Tile', 'Token', 'Door', 'MPlace'];
  const make = (type: string) => {
    onClose();
    run(() =>
      change(edi('EDITOR_NEW_COMPONENT', typeName(type)), () => {
        game.qed!.newComponent(type);
        const name = game.qed!.selection;
        const component = name === null ? undefined : game.currentQuest!.qd.components.get(name);
        if (component === undefined || !placed.includes(type)) return;
        const round = type === 'Tile' ? game.gameType.tileRound() : game.gameType.selectionRound();
        component.location.x = Math.fround(round * Mathf.round(press.at.x / round));
        component.location.y = Math.fround(round * Mathf.round(press.at.y / round));
        redrawOnBoard(name!);
      }),
    );
  };
  return inOrder([...placed, 'Event', 'Spawn', 'UI', 'QItem', 'Puzzle'].filter(makes)).map(({ type, apart }) => (
    <Fragment key={type}>
      {apart && <hr />}
      <Item icon={typeIcon(type)} label={typeName(type)} onClick={() => make(type)} />
    </Fragment>
  ));
}

/** Locks every tile where it is, so that what goes on them is placed without moving them, or lets them all move again. */
function LockTiles({ onClose }: { onClose: () => void }) {
  const tiles = [...Game.get().currentQuest!.qd.components.values()].filter((c) => c instanceof QuestData.Tile).map((c) => c.sectionName);
  if (tiles.length === 0) return null;
  const all = tiles.every(isLocked);
  return (
    <>
      <hr />
      <Item
        icon={all ? 'unlock' : 'lock'}
        label={edi(all ? 'EDITOR_UNLOCK_TILES' : 'EDITOR_LOCK_TILES')}
        onClick={() => {
          onClose();
          lock(tiles, !all);
        }}
      />
    </>
  );
}

/** The events that put a piece on the board, and the others, to add it to one or take it away; or a new one, which does. */
function AppearsWith({ name, anchor, onClose }: { name: string; anchor: HTMLElement; onClose: () => void }) {
  const game = Game.get();
  const choices: EditorChoice[] = [];
  const showing = new Set<string>();
  for (const c of game.currentQuest!.qd.components.values()) {
    if (!(c instanceof QuestData.Event) || c.sectionName === name) continue;
    if (c.addComponents.includes(name)) showing.add(c.sectionName);
    choices.push({ value: c.sectionName, group: showing.has(c.sectionName) ? 'APPEARS' : c.typeDynamic });
  }
  choices.sort((a, b) => Number(b.group === 'APPEARS') - Number(a.group === 'APPEARS'));
  choices.splice(showing.size, 0, { value: '{NEW:Event}', group: 'NEW' });
  const pick = (value: string) =>
    run(() =>
      change(edi('EDITOR_EDIT_STEP', value === '{NEW:Event}' ? name : value), () => {
        // A new event is chosen, for its trigger and its text
        const event = game.currentQuest!.qd.components.get(value === '{NEW:Event}' ? game.qed!.newComponent('Event')! : value) as QuestData.Event;
        if (!showing.has(value)) EditorComponentEvent.selectAddVisibility(event, true, -1, name);
        else for (let i = event.addComponents.length - 1; i >= 0; i--) if (event.addComponents[i] === name) EditorComponentEvent.removeVisibility(event, i, true);
      }),
    );
  return (
    <PickList
      label={edi('EDITOR_APPEARS_WITH')}
      value={null}
      choices={choices}
      labelOf={(value) => (showing.has(value) ? '✓ ' : '') + choiceLabel(value)}
      typed=""
      anchor={anchor}
      onPick={(value) => {
        onClose();
        pick(value);
      }}
      onClose={onClose}
    />
  );
}

type View = 'piece' | 'create' | 'size' | 'delete';

export function MapMenu({ press, onClose }: { press: MapPress; onClose: () => void }) {
  useEditor((s) => s.revision);
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>('piece');
  const [name, setName] = useState(press.names[0] ?? null);
  const [opened, setOpened] = useState<Open | null>(null);
  const [beside, setBeside] = useState<{ what: 'colour' | 'appears'; anchor: HTMLElement } | null>(null);
  const [place, setPlace] = useState({ left: press.x, top: press.y });

  // All of it in the map's box, whatever it shows
  useLayoutEffect(() => {
    const menu = box.current;
    const map = menu?.offsetParent;
    if (menu === null || !(map instanceof HTMLElement)) return;
    setPlace({
      left: Math.max(0, Math.min(press.x, map.clientWidth - menu.offsetWidth - 4)),
      top: Math.max(0, Math.min(press.y, map.clientHeight - menu.offsetHeight - 4)),
    });
    menu.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [view, name, press]);
  useEffect(() => {
    if (opened !== null) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) onClose();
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
  }, [onClose, opened]);

  const component = name === null ? undefined : Game.get().currentQuest!.qd.components.get(name);
  if (opened !== null) return <PieceChooser opened={opened} onClose={onClose} />;

  const arrows = (e: ReactKeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    e.stopPropagation();
    const items = [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
  };
  const menu = (label: string, children: ReactNode) => (
    <div className="editor-menu-list editor-map-menu" role="menu" aria-label={label} ref={box} style={place} onKeyDown={arrows}>
      {children}
    </div>
  );
  if (component === undefined || name === null) {
    return menu(
      edi('EDITOR_MAP_CREATE'),
      <>
        <Create press={press} onClose={onClose} />
        <LockTiles onClose={onClose} />
      </>,
    );
  }

  const locked = isLocked(name);
  /** Does it and closes the menu. */
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  const title = (
    <p className="editor-map-menu-title">
      <Icon name={typeIcon(component.typeDynamic)} />
      {name}
    </p>
  );
  const goBack = <Item icon="back" label={name} onClick={() => setView('piece')} />;
  if (view === 'create') return menu(edi('EDITOR_MAP_CREATE'), <>{goBack}<hr /><Create press={press} onClose={onClose} /></>);
  if (view === 'size' && (component instanceof QuestData.Token || component instanceof QuestData.MPlace)) {
    const token = component instanceof QuestData.Token;
    const sizes = token ? EditorComponentToken.sizeChoices() : EditorComponentMPlace.sizeChoices();
    return menu(
      val('SIZE'),
      <>
        {goBack}
        <hr />
        {sizes.map((size) => (
          <Item
            key={size}
            label={!token && size === '' ? CommonStringKeys.DEFAULT.translate() : sizeLabel(size)}
            checked={component.tokenSize === size}
            onClick={then(() => edit(component, () => (component instanceof QuestData.Token ? EditorComponentToken.selectSize(component, size) : EditorComponentMPlace.selectSize(component, size))))}
          />
        ))}
      </>,
    );
  }
  if (view === 'delete') {
    return menu(
      CommonStringKeys.DELETE.translate(),
      <>
        {title}
        <p className="quiet">{edi('EDITOR_DELETE_COMPONENT_CONFIRM', name)}</p>
        <Item
          icon="trash"
          label={CommonStringKeys.DELETE.translate()}
          danger
          onClick={then(() =>
            run(() => {
              if (Game.get().qed!.selection !== name) select(name, true);
              change(edi('EDITOR_DELETE_STEP', name), () => QuestEditorData.deleteCurrentComponent());
            }),
          )}
        />
        <Item icon="back" label={CommonStringKeys.CANCEL.translate()} onClick={() => setView('piece')} />
      </>,
    );
  }

  const rename = () => {
    setLayout({ left: true });
    setTimeout(() => document.querySelector<HTMLInputElement>('[data-editor-rename]')?.select());
  };
  return menu(
    name,
    <>
      {title}
      {press.names
        .filter((other) => other !== name)
        .slice(0, 6)
        .map((other) => (
          <Item
            key={other}
            icon={typeIcon(Game.get().currentQuest!.qd.components.get(other)?.typeDynamic ?? '')}
            label={edi('EDITOR_MENU_UNDER', other)}
            onClick={() => {
              run(() => select(other, true));
              setName(other);
            }}
          />
        ))}
      <hr />
      <Item icon="rotate" label={edi('EDITOR_TURN')} keys="R" disabled={locked} onClick={() => (component instanceof QuestData.MPlace ? edit(component, () => EditorComponentMPlace.rotate(component)) : run(() => turnSelected()))} />
      {component instanceof QuestData.Tile && <Item icon="tile" label={edi('EDITOR_MENU_CHANGE')} onClick={() => setOpened(tileWindow(component))} />}
      {component instanceof QuestData.Token && <Item icon="token" label={edi('EDITOR_MENU_CHANGE')} onClick={() => setOpened(tokenWindow(component))} />}
      {component instanceof QuestData.Door && <Item icon="palette" label={val('COLOR')} more onClick={(anchor) => setBeside({ what: 'colour', anchor })} />}
      {(component instanceof QuestData.Token || component instanceof QuestData.MPlace) && <Item icon="maximize" label={val('SIZE')} more onClick={() => setView('size')} />}
      {component instanceof QuestData.MPlace && <Item icon="monster" label={val('MONSTER_MASTER')} checked={component.master} onClick={() => edit(component, () => EditorComponentMPlace.masterToggle(component))} />}
      <hr />
      <Item icon="copy" label={edi('EDITOR_DUPLICATE')} keys="Ctrl+D" onClick={then(() => run(() => duplicatePiece(name)))} />
      {!(component instanceof QuestData.MPlace) && <Item icon="event" label={edi('EDITOR_APPEARS_WITH')} more onClick={(anchor) => setBeside({ what: 'appears', anchor })} />}
      <Item icon="plus" label={edi('EDITOR_MAP_CREATE')} more onClick={() => setView('create')} />
      <hr />
      <Item icon="code" label={CommonStringKeys.RENAME.translate()} keys="F2" onClick={then(rename)} />
      <Item icon={locked ? 'unlock' : 'lock'} label={edi(locked ? 'EDITOR_UNLOCK' : 'EDITOR_LOCK')} onClick={then(() => lock([name], !locked))} />
      <Item icon="trash" label={CommonStringKeys.DELETE.translate()} danger disabled={locked} onClick={() => setView('delete')} />
      {beside?.what === 'appears' && <AppearsWith name={name} anchor={beside.anchor} onClose={onClose} />}
      {beside?.what === 'colour' && component instanceof QuestData.Door && (
        <Palette label={val('COLOR')} anchor={beside.anchor} value={component.colourName} onPick={(colour) => then(() => edit(component, () => EditorComponentDoor.selectColour(component, colour)))()} onClose={() => setBeside(null)} />
      )}
    </>,
  );
}

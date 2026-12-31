// How lit each piece of the editor's map is, and which ones have an outline (EditorBoard.ts draws it): with nothing of
// the map chosen, everything as a game shows it; with something chosen, it and what goes with it lit and the rest a
// little darker, or as dark as in Valkyrie, or not at all, as the map's button says (layout.ts, focus). Valkyrie's
// editor dims every piece but the chosen one, always (EditorComponent.clean).
import { EditorComponent, Quest, QuestData, type Game } from '@universalis/engine';
import type { MapFocus } from './layout.ts';

/** Why a piece has an outline: it is the chosen one, or the chosen component puts it on the board or takes it away. */
export type MapMark = 'chosen' | 'added' | 'removed';

/** A tile, door or token as it lies on the board. */
export interface LitPiece {
  name: string;
  tile: boolean;
  x: number;
  y: number;
  /** In degrees, counter-clockwise. */
  rotation: number;
  width: number;
  height: number;
}

export interface Chosen {
  name: string;
  /** Its place on the map, when it has one: a monster place and some events are not pieces. */
  at: { x: number; y: number } | null;
  adds: readonly string[];
  removes: readonly string[];
}

export interface MapLight {
  /** The opacity of each piece, from 0 to 1. */
  alpha: Map<string, number>;
  marks: Map<string, MapMark>;
}

/** The opacity of what is not chosen, and of the tile the chosen thing is on. */
const SOFT = { rest: 0.62, under: 0.85 };

function lies(on: LitPiece, at: { x: number; y: number }): boolean {
  const radians = (on.rotation * Math.PI) / 180;
  const dx = at.x - on.x;
  const dy = at.y - on.y;
  const x = dx * Math.cos(radians) + dy * Math.sin(radians);
  const y = -dx * Math.sin(radians) + dy * Math.cos(radians);
  return Math.abs(x) <= on.width / 2 + 0.01 && Math.abs(y) <= on.height / 2 + 0.01;
}

/** The light of each piece; valkyrie is the opacity of Valkyrie's editor (Game.editorTransparency). */
export function lightOf(pieces: readonly LitPiece[], chosen: Chosen, focus: MapFocus, valkyrie: number): MapLight {
  const byName = new Map(pieces.map((p) => [p.name, p]));
  const marks = new Map<string, MapMark>();
  for (const name of chosen.removes) if (byName.has(name)) marks.set(name, 'removed');
  for (const name of chosen.adds) if (byName.has(name)) marks.set(name, 'added');
  const piece = byName.get(chosen.name);
  if (piece !== undefined) marks.set(chosen.name, 'chosen');
  if (focus === 'off' || (marks.size === 0 && chosen.at === null)) return { alpha: new Map(pieces.map((p) => [p.name, 1])), marks };
  const { rest, under } = focus === 'soft' ? SOFT : { rest: valkyrie, under: (1 + valkyrie) / 2 };
  const places: { x: number; y: number }[] = [...marks.keys()].map((name) => byName.get(name)!).filter((p) => !p.tile);
  if (piece === undefined && chosen.at !== null) places.push(chosen.at);
  const alpha = new Map<string, number>();
  for (const p of pieces) {
    const lit = marks.has(p.name) || (piece?.tile === true && !p.tile && lies(piece, p));
    alpha.set(p.name, lit ? 1 : p.tile && places.some((at) => lies(p, at)) ? under : rest);
  }
  return { alpha, marks };
}

/** Lights the open scenario's map for what is chosen, over what the engine's editor left, and says what to outline. */
export function lightQuest(game: Game, focus: MapFocus): Map<string, MapMark> {
  const quest = game.currentQuest;
  if (quest === null) return new Map();
  const pieces: LitPiece[] = [];
  for (const [name, item] of quest.boardItems) {
    // The UI elements are the screen's, not the map's
    if (item instanceof Quest.UI || item.unityObject === null || item.image === null) continue;
    const { position, rotation } = item.unityObject.transform;
    pieces.push({ name, tile: item instanceof Quest.Tile, x: position.x, y: position.y, rotation, width: item.image.sizeDelta.x, height: item.image.sizeDelta.y });
  }
  const name = game.qed?.selection ?? '';
  const component = quest.qd.components.get(name);
  const event = component instanceof QuestData.Event ? component : null;
  const { alpha, marks } = lightOf(
    pieces,
    {
      name,
      at: component === undefined ? null : (EditorComponent.highlightOf(component)?.location ?? null),
      adds: event?.addComponents ?? [],
      removes: event?.removeComponents ?? [],
    },
    focus,
    game.editorTransparency,
  );
  for (const [piece, value] of alpha) quest.changeAlpha(piece, value);
  return marks;
}

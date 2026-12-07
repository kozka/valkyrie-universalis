// The minis of a test from the editor (TestMinis.tsx): figures of the heroes and of the monsters in play, put on the
// board and moved by hand, as the players move theirs on the table, to try how a scenario plays. The game knows nothing
// of them. A monster's mini leaves with its monster (defeated or taken away), and a change of quest clears them.
// Not ported from Valkyrie, whose test has no figures.
import { create } from 'zustand';
import { Game, Quest, ValkyrieConstants } from '@universalis/engine';
import { nameOf } from '../ui/text.ts';

/** How wide a mini is, in board units: a square of Descent, the place of a monster in Mansions (TokenBoard.AddMonster). */
export const MINI_SIZE = 0.9;

export type MiniOf = Quest.Hero | Quest.Monster;

export interface Mini {
  readonly id: number;
  /** What it stands for: a hero, or a monster of the monster list. */
  readonly of: MiniOf;
  /** Where its middle is on the board; changed in place while it is dragged, and drawn there each frame. */
  x: number;
  y: number;
}

interface MinisState {
  minis: readonly Mini[];
  /** The mini chosen, which Delete takes away. */
  selected: number | null;
  /** The quest they are on. */
  quest: Quest | null;
}

export const useMinis = create<MinisState>(() => ({ minis: [], selected: null, quest: null }));

let nextId = 1;

/** What a mini shows: its kind, which gives its colour, its name, its picture, and a monster's duplicate number. */
export function lookOf(of: MiniOf): { kind: 'hero' | 'monster'; name: string; picture: string; number: number } {
  if (of instanceof Quest.Monster) {
    const title = of.unique ? of.uniqueTitle.translate() : '';
    return { kind: 'monster', name: title || nameOf(of.monsterData.name), picture: of.monsterData.image, number: of.duplicate };
  }
  return { kind: 'hero', name: of.heroData !== null ? nameOf(of.heroData.name) : String(of.id), picture: of.heroData?.image ?? '', number: 0 };
}

/** Whether another mini of it may go on the board: a hero has one, a monster of Mansions one, a group of Descent one per figure. */
export function mayAddMini(of: MiniOf): boolean {
  if (of instanceof Quest.Monster && Game.get().gameType.typeName() === ValkyrieConstants.typeDescent) return true;
  return !minisOn().some((m) => m.of === of);
}

/** The minis on the board of the quest played. */
export function minisOn(): readonly Mini[] {
  const { minis, quest } = useMinis.getState();
  return quest === Game.get().currentQuest ? minis : [];
}

export function addMini(of: MiniOf, x: number, y: number): void {
  const mini: Mini = { id: nextId++, of, x, y };
  useMinis.setState({ minis: [...minisOn(), mini], selected: mini.id, quest: Game.get().currentQuest });
}

export function removeMini(id: number): void {
  const { minis, selected } = useMinis.getState();
  useMinis.setState({ minis: minis.filter((m) => m.id !== id), selected: selected === id ? null : selected });
}

export function selectMini(id: number | null): void {
  if (useMinis.getState().selected !== id) useMinis.setState({ selected: id });
}

/** Takes every mini away: at the start and the end of a test, or when asked. */
export function clearMinis(): void {
  useMinis.setState({ minis: [], selected: null, quest: null });
}

/** Takes away the minis of monsters no longer in play, and every mini when the quest has changed (a campaign's next one). */
export function keepMinisInPlay(): void {
  const { minis, selected, quest } = useMinis.getState();
  if (minis.length === 0) return;
  const current = Game.get().currentQuest;
  if (current !== quest || current === null) {
    clearMinis();
    return;
  }
  const kept = minis.filter((m) => !(m.of instanceof Quest.Monster) || current.monsters.includes(m.of));
  if (kept.length < minis.length) useMinis.setState({ minis: kept, selected: kept.some((m) => m.id === selected) ? selected : null });
}

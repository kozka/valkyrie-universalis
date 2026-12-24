// Ported from Valkyrie 4 (Apache-2.0): unity/Assets/Scripts/Quest/PuzzleLockWindow.cs
import type { QuestData } from '../Content/QuestData.ts';
import { StringKey } from '../Content/StringKey.ts';
import { Destroyer } from '../Destroyer.ts';
import { Game } from '../Game.ts';
import { listGet } from '../platform/CSharp.ts';
import type { EventManager } from './EventManager.ts';
import { PuzzleLock } from './PuzzleLock.ts';

export class PuzzleLockWindow {
  eventData: EventManager.Event;
  questPuzzle: QuestData.Puzzle;
  puzzle: PuzzleLock;
  finishLabel: StringKey = StringKey.NULL;

  constructor(e: EventManager.Event) {
    this.eventData = e;
    const game = Game.get();
    this.questPuzzle = e.qEvent as QuestData.Puzzle;

    const existing = game.currentQuest!.puzzle.get(this.questPuzzle.sectionName);
    if (existing instanceof PuzzleLock) {
      this.puzzle = existing;
    } else {
      this.puzzle = new PuzzleLock(this.questPuzzle.puzzleLevel);
    }

    this.createWindow();
  }

  createWindow(): void {
    Destroyer.dialog();
    this.finishLabel = listGet(this.eventData.getButtons(), 0).getLabel();
    Game.get().ui.puzzleLockWindow(this);
  }

  moveBlock(index: number, delta: number): void {
    if (this.puzzle.moveBlock(index, delta)) {
      this.createWindow();
    }
  }

  reset(): void {
    this.puzzle = new PuzzleLock(this.questPuzzle.puzzleLevel);
    Game.get().currentQuest!.puzzle.set(this.questPuzzle.sectionName, this.puzzle);
    this.createWindow();
  }

  close(): void {
    Destroyer.dialog();
    const game = Game.get();
    game.currentQuest!.puzzle.set(this.questPuzzle.sectionName, this.puzzle);
    game.currentQuest!.eManager.currentEvent = null;
    game.currentQuest!.eManager.triggerEvent();
  }

  finished(): void {
    Destroyer.dialog();
    const game = Game.get();
    game.currentQuest!.puzzle.delete(this.questPuzzle.sectionName);
    game.currentQuest!.eManager.endEvent();
  }
}

// Ported from Valkyrie 4 (Apache-2.0): unity/Assets/Scripts/Quest/PuzzleRotateWindow.cs
import type { QuestData } from '../Content/QuestData.ts';
import { StringKey } from '../Content/StringKey.ts';
import { Destroyer } from '../Destroyer.ts';
import { Game } from '../Game.ts';
import { listGet } from '../platform/CSharp.ts';
import type { EventManager } from './EventManager.ts';
import { PuzzleRotate } from './PuzzleRotate.ts';

export class PuzzleRotateWindow {
  eventData: EventManager.Event;
  questPuzzle: QuestData.Puzzle;
  puzzle: PuzzleRotate;
  finishLabel: StringKey = StringKey.NULL;

  constructor(e: EventManager.Event) {
    this.eventData = e;
    const game = Game.get();
    this.questPuzzle = e.qEvent as QuestData.Puzzle;

    const existing = game.currentQuest!.puzzle.get(this.questPuzzle.sectionName);
    if (existing instanceof PuzzleRotate) {
      this.puzzle = existing;
    } else {
      this.puzzle = new PuzzleRotate(this.questPuzzle.puzzleLevel, this.questPuzzle.puzzleAltLevel);
    }

    this.createWindow();
  }

  createWindow(): void {
    Destroyer.dialog();
    this.finishLabel = listGet(this.eventData.getButtons(), 0).getLabel();
    Game.get().ui.puzzleRotateWindow(this);
  }

  rotateDial(index: number): void {
    this.puzzle.rotateDial(index);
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

// Ported from Valkyrie 4 (Apache-2.0): unity/Assets/Scripts/Quest/PuzzlePipeWindow.cs
import type { QuestData } from '../Content/QuestData.ts';
import { StringKey } from '../Content/StringKey.ts';
import { Destroyer } from '../Destroyer.ts';
import { Game } from '../Game.ts';
import { listGet } from '../platform/CSharp.ts';
import type { EventManager } from './EventManager.ts';
import { PuzzlePipe } from './PuzzlePipe.ts';

export class PuzzlePipeWindow {
  eventData: EventManager.Event;
  questPuzzle: QuestData.Puzzle;
  puzzle: PuzzlePipe;
  finishLabel: StringKey = StringKey.NULL;

  constructor(e: EventManager.Event) {
    this.eventData = e;
    const game = Game.get();
    this.questPuzzle = e.qEvent as QuestData.Puzzle;

    const existing = game.currentQuest!.puzzle.get(this.questPuzzle.sectionName);
    if (existing instanceof PuzzlePipe) {
      this.puzzle = existing;
    } else {
      this.puzzle = new PuzzlePipe(this.questPuzzle.puzzleLevel);
    }

    this.createWindow();
  }

  createWindow(): void {
    Destroyer.dialog();
    this.finishLabel = listGet(this.eventData.getButtons(), 0).getLabel();
    Game.get().ui.puzzlePipeWindow(this);
  }

  rotate(r: number, c: number): void {
    this.puzzle.rotate(r, c);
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

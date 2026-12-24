import { ContentData } from '../../src/Content/ContentData.ts';
import { LocalizationRead } from '../../src/Content/LocalizationRead.ts';
import { QuestsManager } from '../../src/Content/QuestsManager.ts';
import { Game } from '../../src/Game.ts';
import { HeadlessUI } from '../../src/GameUI.ts';
import { Application } from '../../src/platform/Application.ts';
import { Directory, setFileSystem } from '../../src/platform/SystemIO.ts';
import { VirtualFileSystem } from '../../src/platform/VirtualFileSystem.ts';

/** Builds a minimal 29-byte PNG header buffer with the given dimensions. */
export function makePng(width = 1, height = 1): Uint8Array {
  const buf = new Uint8Array(29);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const dv = new DataView(buf.buffer);
  dv.setUint32(16, width, false);
  dv.setUint32(20, height, false);
  buf[24] = 8;
  buf[25] = 2;
  return buf;
}

/** Initializes an in-memory VFS, standard Valkyrie directories, and a headless Game instance. */
export function setupBasicGame(): { game: Game; ui: HeadlessUI } {
  setFileSystem(new VirtualFileSystem());
  Application.applicationDataPath = '/AppData';
  Application.temporaryCachePath = '/Temp';
  Application.streamingAssetsPath = '/StreamingAssets';
  Directory.createDirectory('/AppData/Valkyrie');
  Directory.createDirectory('/AppData/Valkyrie/Content');
  Directory.createDirectory('/Temp/Valkyrie');
  Directory.createDirectory('/StreamingAssets/content');

  LocalizationRead.dicts.clear();

  const game = new Game();
  game.version = '1.0.0';
  game.cd = new ContentData('/AppData/Valkyrie/Content');
  const ui = new HeadlessUI();
  game.ui = ui;
  Game.game = game;
  game.questsList = new QuestsManager();
  return { game, ui };
}

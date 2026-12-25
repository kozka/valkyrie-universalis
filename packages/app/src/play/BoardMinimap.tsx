// Ported from Valkyrie 4 (Apache-2.0): unity/Assets/Scripts/Quest/BoardMinimap.cs
import { useEffect, useState } from 'react';
import { CameraController, Game, Quest, TileSideData, Vector2 } from '@universalis/engine';
import { run } from '../ui/run.ts';
import { useUI } from '../ui/store.ts';
import { uni } from '../ui/text.ts';

interface MinimapBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

function tileWorldSize(game: Game, tile: Quest.Tile): { x: number; y: number } {
  const side = game.cd.tryGet(TileSideData, tile.qTile.tileSideName);
  if (side === undefined) return { x: 7, y: 7 };
  const s = side as TileSideData & { getWorldSize?: (r: number) => { x: number; y: number } };
  if (typeof s.getWorldSize === 'function') return s.getWorldSize(tile.qTile.rotation);
  const w = 7;
  const h = side.aspect > 0 ? 7 / side.aspect : 7;
  return Math.abs(Math.round(tile.qTile.rotation / 90)) % 2 === 1 ? { x: h, y: w } : { x: w, y: h };
}

function computeWorldBounds(game: Game, tiles: Quest.Tile[]): MinimapBounds {
  let xMin = Number.MAX_VALUE;
  let xMax = -Number.MAX_VALUE;
  let yMin = Number.MAX_VALUE;
  let yMax = -Number.MAX_VALUE;
  for (const t of tiles) {
    const pos = t.qTile.location;
    const sz = tileWorldSize(game, t);
    xMin = Math.min(xMin, pos.x - 1);
    xMax = Math.max(xMax, pos.x + sz.x + 1);
    yMin = Math.min(yMin, pos.y - sz.y - 1);
    yMax = Math.max(yMax, pos.y + 1);
  }
  if (xMin > xMax) return { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };
  return { xMin, xMax, yMin, yMax };
}

export function BoardMinimap() {
  useUI((s) => s.revision);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyM' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    globalThis.addEventListener('keydown', onKey);
    return () => globalThis.removeEventListener('keydown', onKey);
  }, []);

  const game = Game.get();
  const quest = game.currentQuest;
  if (quest === null) return null;

  const tiles: Quest.Tile[] = [];
  const tokens: Quest.Token[] = [];
  for (const item of quest.boardItems.values()) {
    if (item instanceof Quest.Tile) tiles.push(item);
    else if (item instanceof Quest.Token) tokens.push(item);
  }

  const bounds = computeWorldBounds(game, tiles);
  const spanX = Math.max(1, bounds.xMax - bounds.xMin);
  const spanY = Math.max(1, bounds.yMax - bounds.yMin);
  const scale = Math.min(180 / spanX, 140 / spanY);
  const width = Math.round(spanX * scale);
  const height = Math.round(spanY * scale);

  const toX = (wx: number) => (wx - bounds.xMin) * scale;
  const toY = (wy: number) => (bounds.yMax - wy) * scale;

  return (
    <div className="minimap-host">
      <button type="button" className="button hud minimap-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {uni('MINIMAP_BUTTON')}
      </button>
      {open && (
        <aside className="minimap-panel panel" aria-label={uni('MINIMAP_LABEL')}>
          <div className="minimap-canvas" style={{ width, height }}>
            {tiles.map((t) => {
              const sz = tileWorldSize(game, t);
              const left = toX(t.qTile.location.x);
              const top = toY(t.qTile.location.y);
              const w = Math.max(8, sz.x * scale);
              const h = Math.max(8, sz.y * scale);
              const center = new Vector2(t.qTile.location.x + sz.x * 0.5, t.qTile.location.y - sz.y * 0.5);
              return (
                <button
                  key={t.qTile.sectionName}
                  type="button"
                  className="minimap-tile"
                  style={{ left, top, width: w, height: h }}
                  title={t.qTile.sectionName}
                  onClick={() => run(() => CameraController.setCamera(center))}
                />
              );
            })}
            {tokens.map((tok) => {
              const isHero = (tok.qToken.tokenName ?? '').includes('Investigator');
              return (
                <span
                  key={tok.qToken.sectionName}
                  className={`minimap-token${isHero ? ' hero' : ''}`}
                  style={{ left: toX(tok.qToken.location.x) - 3, top: toY(tok.qToken.location.y) - 3 }}
                  aria-hidden="true"
                />
              );
            })}
          </div>
        </aside>
      )}
    </div>
  );
}

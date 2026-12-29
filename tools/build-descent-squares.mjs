// Builds the squares and the known exits of every Descent and DooM tile for the editor's analysis
// (packages/app/src/editor/analysis/squares.ts), from what the skill descent-valkyrie knows of them: its squares (sizes
// and squares only, never the pictures) and the stretches through which published scenarios join a side to another.
// Usage: node tools/build-descent-squares.mjs   (after herramientas/descent-valkyrie/assets/losetas.json changes)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { losetas } = JSON.parse(readFileSync(join(root, 'herramientas', 'descent-valkyrie', 'assets', 'losetas.json'), 'utf8'));
const output = join(root, 'packages', 'app', 'src', 'editor', 'analysis', 'descent-squares.json');

const DIRECTIONS = { N: 'N', S: 'S', E: 'E', O: 'W' };
const lines = Object.entries(losetas).map(([side, tile]) => {
  // Each square of an exit, counted from the first square of the rows, and the way it faces with the tile not turned
  const exits = [...new Set((tile.salidas ?? []).flatMap((s) => s.casillas.map(([i, j]) => `${i},${j},${DIRECTIONS[s.hacia]}`)))].sort();
  return `${JSON.stringify(side)}:${JSON.stringify({ x: tile.x, y: tile.y, rows: tile.filas, exits })}`;
});
writeFileSync(output, `{\n${lines.join(',\n')}\n}\n`);
console.log(`${lines.length} tile sides written to ${output}`);

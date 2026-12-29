// The editor's analysis of Descent and DooM (editor/analysis/simulateDescent.ts, squares.ts, descentAdvice.ts): the
// squares of the skills' examples joined and closed by their doors, the examples played to their ends, and small
// adventures with a fault each that only shows while playing. Not ported from Valkyrie.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { QuestData } from '@universalis/engine';
import { createEnvironment } from '../../../tools/battery/environment.ts';
import { analyze, type Analysis } from '../src/editor/analysis/analyze.ts';
import { simulateDescent } from '../src/editor/analysis/simulateDescent.ts';
import { buildSquares, squareAt } from '../src/editor/analysis/squares.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CAMPAIGN = join(root, 'herramientas/descent-valkyrie/assets/ejemplo/LaCampanaDeVadoscuro');
const MISSION = join(root, 'herramientas/doom-valkyrie/assets/ejemplo/FugaEnHesperia');

const environment = () => createEnvironment('D2E', join(root, 'packages/engine/data'), []);

function loadFolder(folder: string, quest = 'quest.ini'): QuestData {
  const env = environment();
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
  for (const file of walk(folder)) env.vfs.writeFile(`/Editor/Example/${relative(folder, file).replaceAll('\\', '/')}`, () => readFileSync(file), statSync(file).size);
  return new QuestData(`/Editor/Example/${quest}`);
}

function small(events: string): QuestData {
  const env = environment();
  const quest = `[Quest]\nformat=21\ntype=D2E\ndefaultlanguage=English\nminhero=2\nmaxhero=4\n\n[QuestData]\nevents.ini\n`;
  env.vfs.writeFile('/Editor/Small/quest.ini', () => new TextEncoder().encode(quest), quest.length);
  env.vfs.writeFile('/Editor/Small/events.ini', () => new TextEncoder().encode(events), events.length);
  return new QuestData('/Editor/Small/quest.ini');
}

const advised = (a: Analysis, key: string) => a.advice.find((x) => x.key === key);
const ended = (a: Analysis, how: 'end' | 'quest-change' | 'stuck' | 'eliminated') => a.figures.map((f) => f.endings[how]);

/** Two tiles of the core box, an exit of one against an exit of the other, and the door between them. */
const TILES = `[TileHall]
xposition=0
yposition=0
side=TileSide1A

[TileEnd]
xposition=3
yposition=1
side=TileSideExtensionA

[DoorEnd]
xposition=4
yposition=0
rotation=90
buttons=1
event1=EventOpen

`;

describe('the squares of a Descent map', () => {
  it('joins two tiles through an exit, and a closed door shuts it', () => {
    const map = buildSquares(small(`[EventStart]\ntrigger=EventStart\nbuttons=1\nevent1=\nadd=TileHall TileEnd\n\n${TILES}`));
    expect(map.byTile.get('TileHall')).toHaveLength(48);
    expect(map.unknown).toEqual([]);
    const hall = new Set(map.byTile.get('TileHall'));
    const crossing = map.near.flatMap((steps, id) => (hall.has(id) ? steps.filter((s) => !hall.has(s.to)) : []));
    expect(crossing.length).toBeGreaterThan(0);
    expect(crossing.every((s) => s.doors.includes('DoorEnd'))).toBe(true);
    // Along the wall beside it there is no way through
    const corner = squareAt(map, 0, 0, hall)!;
    expect(map.near[corner]!.every((s) => hall.has(s.to))).toBe(true);
  });

  it("joins every tile of the skills' examples", () => {
    for (const [folder, quest] of [
      [CAMPAIGN, 'Aventura1/quest.ini'],
      [CAMPAIGN, 'Aventura2/quest.ini'],
      [MISSION, 'quest.ini'],
    ] as const) {
      const map = buildSquares(loadFolder(folder, quest));
      expect(map.unknown).toEqual([]);
      const seen = new Set([0]);
      for (const id of seen) for (const step of map.near[id]!) seen.add(step.to);
      expect(seen.size).toBe(map.squares.length);
    }
  });
});

describe('the analysis of a Descent adventure', () => {
  it("plays the skills' examples to their ends", async () => {
    const adventure = await analyze(loadFolder(CAMPAIGN, 'Aventura1/quest.ini'), { profile: 'normal', runs: 20 });
    expect(adventure.game).toBe('D2E');
    expect(adventure.figures.map((f) => f.heroes)).toEqual([2, 3, 4]);
    // An adventure of a campaign ends by going on to the next quest, which is no fault
    expect(Math.min(...ended(adventure, 'quest-change'))).toBeGreaterThan(15);
    expect(advised(adventure, 'ANALYSIS_NO_END')).toBeUndefined();

    const mission = await analyze(loadFolder(MISSION), { profile: 'normal', runs: 20 });
    expect(mission.game).toBe('DooM');
    expect(mission.figures.map((f) => f.heroes)).toEqual([1, 2, 3, 4]);
    expect(Math.min(...ended(mission, 'end'))).toBeGreaterThan(15);
  });

  it('gives the same figures every time', async () => {
    const twice = [];
    for (let i = 0; i < 2; i++) twice.push(await analyze(loadFolder(CAMPAIGN, 'Aventura2/quest.ini'), { profile: 'curious', runs: 5 }));
    expect(twice[0]).toEqual(twice[1]);
  });

  // The boss comes while a group of its monster is on the board: the group keeps the first spawn's name
  it('tells when a group joins another and its own defeat never comes', async () => {
    const a = await analyze(
      small(`[EventStart]
trigger=EventStart
buttons=1
event1=SpawnFirst
add=TileHall

[TileHall]
xposition=0
yposition=0
side=TileSide1A

[SpawnFirst]
monster=MonsterZombie
xposition=5
yposition=-3
buttons=1
event1=SpawnBoss

[SpawnBoss]
monster=MonsterZombie
unique=true
xposition=6
yposition=-3
buttons=1
event1=

[EventWon]
trigger=DefeatedUniqueSpawnBoss
operations=$end,=,1
buttons=1
event1=

[EventLost]
trigger=NoMorale
operations=$end,=,1
buttons=1
event1=
`),
      { profile: 'normal', runs: 10 },
    );
    expect(Math.max(...ended(a, 'end'))).toBe(0);
    expect(advised(a, 'ANALYSIS_JOINED')).toMatchObject({ level: 'wrong', params: [100, 'SpawnBoss', 'SpawnFirst'] });
  });

  // Two events wait for the same defeat: Valkyrie tests the second once the first has run
  it('starts the events of a defeat one after another', () => {
    const qd = small(`[EventStart]
trigger=EventStart
buttons=1
event1=SpawnFoe
add=TileHall
operations=foes,=,1

[TileHall]
xposition=0
yposition=0
side=TileSide1A

[SpawnFoe]
monster=MonsterZombie
xposition=5
yposition=-3
buttons=1
event1=

[EventCount]
trigger=DefeatedSpawnFoe
operations=foes,-,1
display=false
buttons=1
event1=

[EventWon]
trigger=DefeatedSpawnFoe
vartests=VarOperation:foes,==,0
operations=$end,=,1
buttons=1
event1=
`);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const r = simulateDescent(qd, buildSquares(qd), { heroes: 4, profile: 'normal', random });
    expect(r.ending).toBe('end');
    expect(r.endEvent).toBe('EventWon');
  });

  it('tells when nothing answers the lost morale, and which number of heroes gets stuck', async () => {
    const a = await analyze(
      small(`[EventStart]
trigger=EventStart
buttons=1
event1=EventTwo EventFour
add=TileHall

[TileHall]
xposition=0
yposition=0
side=TileSide1A

[EventTwo]
vartests=VarOperation:#heroes,==,2
operations=$%morale,=,-1
buttons=1
event1=

[EventFour]
vartests=VarOperation:#heroes,==,4
operations=$end,=,1
buttons=1
event1=
`),
      { profile: 'normal', runs: 5 },
    );
    expect(ended(a, 'eliminated')).toEqual([5, 0, 0]);
    expect(ended(a, 'stuck')).toEqual([0, 5, 0]);
    expect(advised(a, 'ANALYSIS_NO_DEFEAT')).toBeDefined();
    expect(advised(a, 'ANALYSIS_STUCK_WITH')?.params).toEqual(['3']);
  });
});

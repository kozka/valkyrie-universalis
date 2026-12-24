// The editor's analysis (editor/analysis) on the skill's example scenario, La casa del relojero: the map has its
// spaces joined, the made-up games end, and the figures and advice come out. Not ported from Valkyrie.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Game, QuestData } from '@universalis/engine';
import { createEnvironment } from '../../../tools/battery/environment.ts';
import { analyze } from '../src/editor/analysis/analyze.ts';
import { blockers, endingEvents } from '../src/editor/analysis/blockers.ts';
import { investigationAdvice } from '../src/editor/analysis/investigation.ts';
import { buildMap } from '../src/editor/analysis/mapModel.ts';
import { simulate } from '../src/editor/analysis/simulate.ts';
import { textOf, words, writingAdvice } from '../src/editor/analysis/writing.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const example = join(root, 'herramientas/mansiones-valkyrie/assets/ejemplo/LaCasaDelRelojero');

function loadExample(): QuestData {
  const env = createEnvironment('MoM', join(root, 'packages/engine/data'), []);
  const folder = '/Editor/LaCasaDelRelojero';
  for (const file of readdirSync(example)) env.vfs.writeFile(`${folder}/${file}`, () => readFileSync(join(example, file)), readFileSync(join(example, file)).length);
  return new QuestData(`${folder}/quest.ini`);
}

describe('analysis of a scenario', () => {
  it('joins the spaces of its tiles', () => {
    const qd = loadExample();
    const map = buildMap(qd);
    expect(map.spaces.length).toBeGreaterThan(6);
    expect(map.near.filter((n) => n.length > 0).length).toBeGreaterThan(map.spaces.length * 0.8);
  });

  it('plays it to an end and gives figures and advice', async () => {
    const qd = loadExample();
    const result = await analyze(qd, { profile: 'normal', runs: 30 });
    expect(result.figures.length).toBeGreaterThan(0);
    expect(result.figures.some((f) => f.endings.end > 0)).toBe(true);
  });

  // Two cabins side by side with a wall between them, and a hall and a bathroom joined by an internal door
  it('joins two spaces of one tile only where its data links them, not through a wall', () => {
    const events = `[EventStart]
trigger=EventStart
buttons=1
event1=
add=TileCabins TileBath

[TileCabins]
xposition=0
yposition=0
side=TileSideCabin1

[TileBath]
xposition=0
yposition=14
side=TileSideBathroom
`;
    const env = createEnvironment('MoM', join(root, 'packages/engine/data'), []);
    env.vfs.writeFile('/Editor/Walls/quest.ini', () => new TextEncoder().encode(tiny), tiny.length);
    env.vfs.writeFile('/Editor/Walls/events.ini', () => new TextEncoder().encode(events), events.length);
    const map = buildMap(new QuestData('/Editor/Walls/quest.ini'));
    const [cabinA, cabinB] = map.byTile.get('TileCabins')!;
    const [hall, bath] = map.byTile.get('TileBath')!;
    expect(map.near[cabinA!]).not.toContain(cabinB);
    expect(map.near[hall!]).toContain(bath);
  });

  // A door whose way on asks for a flag nothing sets, and a defeat that ends the game too, through the same end event
  const tiny = `[Quest]
format=21
type=MoM
defaultlanguage=English
minhero=1
maxhero=2

[QuestData]
events.ini
`;
  const tinyEvents = `[EventStart]
trigger=EventStart
buttons=1
event1=
add=Tile1 TokenDoor

[Tile1]
xposition=0
yposition=0
side=TileSideCellar2

[TokenDoor]
xposition=0
yposition=0
type=TokenSearch
buttons=1
event1=EventOpen

[EventOpen]
buttons=2
event1=EventWin
event1Condition=VarOperation:hasKey,==,1
event1ConditionAction=hide
event2=

[EventWin]
buttons=1
event1=EventThanks

[EventLost]
trigger=Eliminated
buttons=1
event1=EventThanks

[EventThanks]
operations=$end,=,1
buttons=0
`;

  it('says where the way to an ending stops, and through which event each game ended', () => {
    const env = createEnvironment('MoM', join(root, 'packages/engine/data'), []);
    env.vfs.writeFile('/Editor/Tiny/quest.ini', () => new TextEncoder().encode(tiny), tiny.length);
    env.vfs.writeFile('/Editor/Tiny/events.ini', () => new TextEncoder().encode(tinyEvents), tinyEvents.length);
    const qd = new QuestData('/Editor/Tiny/quest.ini');
    expect(endingEvents(qd)).toEqual(['EventThanks']);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const r = simulate(qd, buildMap(qd), { heroes: 1, profile: 'normal', random });
    expect(r.ending).not.toBe('end');
    if (r.endEvent !== null) expect(r.endVia).toBe('EventLost');
    const found = blockers(qd, new Set(r.firstRound.keys()), r.vars);
    expect(found.find((b) => b.event === 'EventWin')).toMatchObject({ from: 'EventOpen', needs: ['hasKey==1 (0)'] });
  });
  // A room placed without a word, three tokens that change nothing, a clue nobody uses (investigacion.md)
  it('tells when the table would have to press everything', () => {
    const events = `[EventStart]
trigger=EventStart
buttons=1
event1=
add=Tile1 TokenA TokenB TokenC TokenD

[Tile1]
xposition=0
yposition=0
side=TileSideCellar2

${['A', 'B', 'C'].map((t) => `[Token${t}]\nxposition=0\nyposition=0\ntype=TokenSearch\nbuttons=1\nevent1=EventNothing${t}\n\n[EventNothing${t}]\nbuttons=1\nevent1=\n`).join('\n')}
[TokenD]
xposition=0
yposition=0
type=TokenSight
buttons=1
event1=EventClue

[EventClue]
buttons=1
event1=
operations=sawStain,=,1
`;
    const env = createEnvironment('MoM', join(root, 'packages/engine/data'), []);
    env.vfs.writeFile('/Editor/Rooms/quest.ini', () => new TextEncoder().encode(tiny), tiny.length);
    env.vfs.writeFile('/Editor/Rooms/events.ini', () => new TextEncoder().encode(events), events.length);
    const advice = investigationAdvice(new QuestData('/Editor/Rooms/quest.ini'));
    expect(advice.find((a) => a.key === 'ANALYSIS_ROOMS_UNSAID')?.components).toEqual(['EventStart']);
    expect(advice.find((a) => a.key === 'ANALYSIS_DULL_TOKENS')?.params).toEqual([3, 4]);
    expect(advice.find((a) => a.key === 'ANALYSIS_UNREAD')).toMatchObject({ params: [1, 'sawStain'], components: ['EventClue'] });
  });
});

function makeQuest(eventsIni: string, extraIni = '', localization = '.,English\n'): QuestData {
  const env = createEnvironment('MoM', join(root, 'packages/engine/data'), []);
  const questIni = [
    '[Quest]',
    'format=21',
    'type=MoM',
    'defaultlanguage=English',
    'minhero=1',
    'maxhero=2',
    'lengthmin=10',
    'lengthmax=20',
    '[QuestText]',
    'Localization.English.txt',
    '[QuestData]',
    'events.ini',
    extraIni ? 'extra.ini' : '',
  ]
    .filter(Boolean)
    .join('\n');
  const folder = '/Editor/TestAnalysis';
  env.vfs.writeFile(`${folder}/quest.ini`, () => new TextEncoder().encode(questIni), questIni.length);
  env.vfs.writeFile(`${folder}/Localization.English.txt`, () => new TextEncoder().encode(localization), localization.length);
  env.vfs.writeFile(`${folder}/events.ini`, () => new TextEncoder().encode(eventsIni), eventsIni.length);
  if (extraIni) env.vfs.writeFile(`${folder}/extra.ini`, () => new TextEncoder().encode(extraIni), extraIni.length);
  return new QuestData(`${folder}/quest.ini`);
}

function adviceKeys(result: { advice: Array<{ key: string }> }): string[] {
  return result.advice.map((a) => a.key);
}

describe('editor/analysis/writing', () => {
  function makeWritingQuest(): QuestData {
    const longWords = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ');
    const events = [
      '[EventLong]',
      'buttons=1',
      '[UILong]',
      'type=UI',
      '[EventWorn]',
      'buttons=1',
      '[Tile1]',
      'side=TileSideCellar2',
    ].join('\n');
    const loc = [
      '.,English',
      `EventLong.text,"${longWords}"`,
      `UILong.text,"${longWords}"`,
      'EventWorn.text,"Suddenly, your blood runs cold."',
    ].join('\n');
    return makeQuest(events, '', loc);
  }

  it('textOf returns empty string for non-event components', () => {
    const qd = makeWritingQuest();
    expect(textOf(qd.components.get('Tile1')!)).toBe('');
  });

  it('words counts plain words ignoring TMP tags, placeholders, and escaped newlines', () => {
    expect(words('<b>Hello</b> {var:x}\\nworld')).toBe(2);
  });

  it('writingAdvice flags long event text while ignoring UI components', () => {
    const adv = writingAdvice(makeWritingQuest());
    const longAdvice = adv.find((a) => a.key === 'ANALYSIS_LONG_TEXTS');
    expect(longAdvice?.components).toEqual(['EventLong']);
  });

  it('writingAdvice flags worn phrases', () => {
    const adv = writingAdvice(makeWritingQuest());
    expect(adv.filter((a) => a.key === 'ANALYSIS_WORN').length).toBeGreaterThanOrEqual(2);
  });
});

describe('editor/analysis/investigation', () => {
  function makeInvestigationQuest(): QuestData {
    const events = [
      '[EventStart]',
      'trigger=EventStart',
      'buttons=1',
      'event1=EventSilentRoom',
      '[EventSilentRoom]',
      'display=false',
      'buttons=1',
      'add=TileRoom TokenLook1 TokenLook2 TokenLook3 TokenActive1 TokenActive2',
      '[EventDisplayRoom]',
      'display=true',
      'buttons=1',
      'add=TileRoom TokenLook1',
      '[TileRoom]',
      'side=TileSideCellar2',
      '[TokenLook1]',
      'type=TokenSearch',
      'buttons=1',
      'event1=EventEmpty',
      '[TokenLook2]',
      'type=TokenInteract',
      'buttons=1',
      'event1=EventChain1',
      '[TokenLook3]',
      'type=TokenSight',
      'buttons=1',
      'remove=TokenLook3',
      '[EventEmpty]',
      'buttons=1',
      '[EventChain1]',
      'buttons=1',
      'event1=EventChain2',
      '[EventChain2]',
      'buttons=1',
      'event1=EventChain3',
      '[EventChain3]',
      'buttons=1',
      'event1=EventChain4',
      '[EventChain4]',
      'buttons=1',
      'event1=EventChain5',
      '[EventChain5]',
      'buttons=1',
      'event1=EventChain6',
      '[EventChain6]',
      'operations=never_reached,=,1',
      '[TokenActive1]',
      'type=TokenSearch',
      'operations=found_clue,=,1',
      '[TokenActive2]',
      'type=TokenSearch',
      'buttons=1',
      'event1=EventShownVar',
      '[EventShownVar]',
      'operations=shown_var,=,1',
      '[EventEndQuota]',
      'quota=1',
      'add=TokenQuota',
      '[TokenQuota]',
      'type=TokenSearch',
      'buttons=1',
      'event1=EventQuotaOnly',
      '[EventQuotaOnly]',
      'quota=1',
      '[TokenQuotaVar]',
      'type=TokenSearch',
      'buttons=1',
      'event1=EventQuotaVar',
      '[EventQuotaVar]',
      'quota=qv',
      '[EventRemOther]',
      'remove=TileRoom',
      '[TokenRemOther]',
      'type=TokenSearch',
      'buttons=1',
      'event1=EventRemOther',
    ].join('\n');
    const loc = ['.,English', 'EventStart.text,"Short."', 'EventShownVar.text,"Clues {var:shown_var}"'].join('\n');
    return makeQuest(events, '', loc);
  }

  it('flags unsaid rooms, dull tokens, and unread variables', () => {
    const keys = investigationAdvice(makeInvestigationQuest()).map((a) => a.key);
    expect(keys).toEqual(expect.arrayContaining(['ANALYSIS_ROOMS_UNSAID', 'ANALYSIS_DULL_TOKENS', 'ANALYSIS_UNREAD']));
  });

  it('evaluates clean display=true rooms and read variables without errors', () => {
    const longDesc = Array.from({ length: 15 }, (_, i) => `word${i}`).join(' ');
    const cleanQd = makeQuest(
      '[EventStart]\ntrigger=EventStart\ndisplay=true\nadd=Tile1 Token1\n[Tile1]\nside=TileSideBathroom\n[Token1]\ntype=TokenSearch\nbuttons=1\nevent1=EventOp\n[EventOp]\noperations=used_var,=,1\n[EventRead]\nvartests=VarOperation:used_var,==,1\n[EventNoIncoming]\ndisplay=false\nadd=Tile1 Token1\n[TokenSelfRem]\ntype=TokenSearch\nbuttons=1\nevent1=EventSelfRem\n[EventSelfRem]\nremove=TokenSelfRem\n',
      '',
      `.,English\nEventStart.text,"${longDesc}"\n`,
    );
    expect(Array.isArray(investigationAdvice(cleanQd))).toBe(true);
  });

  it('does not flag ANALYSIS_DULL_TOKENS when dull tokens are below the 25% threshold', () => {
    const manyActive = Array.from({ length: 10 }, (_, i) => `[TokenAct${i}]\ntype=TokenSearch\noperations=v${i},=,1`).join('\n');
    const ratioQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'add=TileOnly',
        '[TileOnly]',
        'side=TileSideBathroom',
        '[TokenD1]',
        'type=TokenSearch',
        '[TokenD2]',
        'type=TokenSearch',
        '[TokenD3]',
        'type=TokenSearch',
        manyActive,
      ].join('\n'),
    );
    expect(investigationAdvice(ratioQd).map((a) => a.key)).not.toContain('ANALYSIS_DULL_TOKENS');
  });
});

describe('editor/analysis/blockers', () => {
  function makeOperatorsQuest(): QuestData {
    return makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=TokenGate UIGate',
        '[TokenGate]',
        'type=TokenSearch',
        'buttons=1',
        'event1=EventAfterGate',
        '[UIGate]',
        'type=UI',
        'buttons=1',
        'event1=EventAfterUI',
        '[SpawnBeast]',
        'monster=MonsterCultist',
        '[EventAfterGate]',
        'vartests=VarOperation:a,!=,0 VarOperation:b,>=,2 VarOperation:c,<=,1 VarOperation:d,>,5 VarOperation:e,<,0 VarOperation:#hero,==,1',
        'buttons=1',
        'event1=EventChainDeep',
        '[EventChainDeep]',
        'buttons=1',
        'event1=EventWin',
        '[EventAfterUI]',
        'buttons=1',
        'event1=EventWin',
        '[EventDefeat]',
        'trigger=DefeatedSpawnBeast',
        'operations=$end,=,1',
        '[EventDefeatUnknown]',
        'trigger=DefeatedUnknownMonster',
        'operations=$end,=,1',
        '[EventWin]',
        'operations=$end,=,1',
        '[EventUnreachedAdder]',
        'add=TokenUnadded',
        '[TokenUnadded]',
        'type=TokenSearch',
        'buttons=1',
        'event1=EventWin',
      ].join('\n'),
    );
  }

  const vars = new Map<string, number>([
    ['a', 0],
    ['b', 1],
    ['c', 2],
    ['d', 5],
    ['e', 0],
  ]);

  it('identifies token, UI, and spawn gates blocking endings', () => {
    const list = blockers(makeOperatorsQuest(), new Set(['EventStart']), vars, 10);
    expect(list).toContainEqual(expect.objectContaining({ event: expect.stringMatching(/^(TokenGate|UIGate|SpawnBeast)$/) }));
  });

  it('respects the maximum blocker count limit', () => {
    const list = blockers(makeOperatorsQuest(), new Set(['EventStart', 'SpawnBeast']), vars, 1);
    expect(list.length).toBeLessThanOrEqual(1);
  });

  it('traces multi-hop unran callers, unran adders, and variable setters', () => {
    const multiQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'event1=EventMid',
        '[EventMid]',
        'buttons=1',
        'event1=EventEnd',
        '[EventAdder]',
        'add=TokenGated',
        '[TokenGated]',
        'type=TokenSearch',
        'buttons=1',
        'event1=EventEnd',
        '[EventSetter]',
        'buttons=1',
        'operations=v1,=,1',
        '[EventEnd]',
        'vartests=VarOperation:v1,==,v2',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect(blockers(multiQd, new Set(['EventStart']), new Map([['v2', 1]])).length).toBeGreaterThan(0);
  });

  it('handles diamond graphs, logical AND, missing components, and unknown operators', () => {
    const diamondQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=2',
        'event1=EventMid',
        'event2=MissingComp',
        '[EventMid]',
        'buttons=2',
        'event1=EventEnd1',
        'event2=EventEnd2',
        '[EventEnd1]',
        'vartests=VarTestsLogicalOperator:AND VarOperation:flag,==,missing_var',
        'operations=$end,=,1',
        '[EventEnd2]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    const opEvent = diamondQd.components.get('EventEnd1') as QuestData.Event;
    const badOp = opEvent.tests!.varTestsComponents.find((c): c is import('@universalis/engine').VarOperation => 'operation' in c)!;
    badOp.operation = '??';
    expect(blockers(diamondQd, new Set(['EventStart']), new Map()).length).toBeGreaterThan(0);
  });
});

describe('editor/analysis/mapModel & editor/analysis/simulate', () => {
  function makeDistanceQuest(): QuestData {
    return makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=TileNear TileFar TokenFar SpawnOne',
        '[TileNear]',
        'xposition=0',
        'yposition=0',
        'side=CustomUnknownTileSide',
        '[TileFar]',
        'xposition=28',
        'yposition=0',
        'side=TileSideCellar2',
        '[TokenFar]',
        'type=TokenSearch',
        'xposition=28',
        'yposition=0',
        'buttons=1',
        'event1=EventChange',
        '[SpawnOne]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[EventChange]',
        'buttons=1',
        'event1=Next/quest.ini',
        '[EventEliminated]',
        'trigger=Eliminated',
        'operations=$end,=,1',
      ].join('\n'),
    );
  }

  it('buildMap indexes unknown/custom tile sides', () => {
    const map = buildMap(makeDistanceQuest());
    expect(map.byTile.get('TileNear')).toHaveLength(1);
  });

  it('simulate reaches quest-change ending and traces across-map movement', () => {
    const qd = makeDistanceQuest();
    const trace: string[] = [];
    const res = simulate(qd, buildMap(qd), { heroes: 1, profile: 'normal', random: () => 0.1, trace });
    expect({ ending: res.ending, hasAcross: trace.some((t) => t.includes('across')) }).toEqual({
      ending: 'quest-change',
      hasAcross: true,
    });
  });

  it('simulate completes rounds with slow hero profile', () => {
    const qd = makeDistanceQuest();
    const res = simulate(qd, buildMap(qd), { heroes: 2, profile: 'curious', random: () => 0.9 });
    expect(res.rounds).toBeGreaterThan(0);
  });

  it('buildMap creates spaces when gameType.tileOnGrid() is true', () => {
    const bathQd = makeQuest('[EventStart]\ntrigger=EventStart\nadd=TileBath\n[TileBath]\nxposition=0\nyposition=0\nside=TileSideBathroom\n');
    const gt = Game.get().gameType as { tileOnGrid: () => boolean };
    const origOnGrid = gt.tileOnGrid;
    gt.tileOnGrid = () => true;
    try {
      expect(buildMap(bathQd).spaces.length).toBeGreaterThan(0);
    } finally {
      gt.tileOnGrid = origOnGrid;
    }
  });

  it('simulate executes arithmetic operators, parens, puzzles, items, UI, and removals', () => {
    const richQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'operations=v1,=,1 v1,+,0 v1,+,2 v1,-,1 v1,*,3 v1,/,2 v1,%,2 v1,/,-0 v2,=,#rand v3,=,v1 @custom,=,1 $@glob,=,1',
        'add=Tile1 TokenInv TokenPuz TokenPuz2 TokenUI QItem1 Spawn1',
        'remove=Spawn1 #monsters #doors #tiles #tokens #uicomponents #boardcomponents',
        'event1=EventReAdd',
        '[EventVarCustom]',
        'trigger=Varcustom',
        'operations=custom_ran,=,1',
        '[EventVarGlob]',
        'trigger=Var$glob',
        'operations=glob_ran,=,1',
        '[EventReAdd]',
        'vartests=VarTestsParenthesis:( VarOperation:v1,>=,1 VarTestsLogicalOperator:OR VarOperation:v1,!=,99 VarTestsParenthesis:) VarOperation:v1,<=,10 VarOperation:v1,>,0 VarOperation:v1,<,99',
        'random=false',
        'buttons=1',
        'event1=EventChoiceA',
        'add=Tile1 TokenPuz TokenUI QItem1 Spawn1',
        '[EventChoiceA]',
        'buttons=2',
        'add=Tile1',
        'event1=EventWin',
        'event2=EventLose',
        '[EventChoiceB]',
        'operations=b_ran,=,1',
        '[EventLose]',
        'operations=lost,=,1',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenInv]',
        'type=TokenInvestigators',
        'xposition=0',
        'yposition=0',
        '[TokenPuz]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=Puzzle1',
        '[Puzzle1]',
        'class=slide',
        'puzzlelevel=6',
        'buttons=1',
        'event1=EventWin',
        '[TokenPuz2]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=Puzzle2',
        '[Puzzle2]',
        'class=code',
        'puzzlelevel=4',
        'buttons=0',
        '[TokenUI]',
        'type=UI',
        'buttons=1',
        'event1=EventWin',
        '[QItem1]',
        'starting=true',
        'inspect=EventInspect',
        '[EventInspect]',
        'operations=inspected,=,1',
        '[Spawn1]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[EventStartR]',
        'trigger=StartRound',
        '[EventEndR]',
        'trigger=EndRound',
        '[EventEndR1]',
        'trigger=EndRound1',
        '[EventMythos]',
        'trigger=Mythos',
        '[EventBeforeM]',
        'trigger=BeforeMonsterActivation',
        '[EventEndInv]',
        'trigger=EndInvestigatorTurn',
        '[EventWin]',
        'vartests=VarOperation:#round,>=,2',
        'operations=$end,=,1',
      ].join('\n'),
      '',
      '.,English\nTokenUI.uitext,"Some UI text to read"\nEventChoiceA.button1,"Pass"\nEventChoiceA.button2,"Fail"\n',
    );
    const richSim = simulate(richQd, buildMap(richQd), { heroes: 2, profile: 'normal', random: () => 0.3 });
    expect(richSim.rounds).toBeGreaterThan(0);
  });

  it('simulate handles quota events, easy puzzles, curious profile, and monster defeat', () => {
    const simExtraQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'operations=key_flag,=,1',
        'add=Tile1 TokenNeedKey TokenQuota TokenPuzEasy Spawn1 UIEmpty',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenNeedKey]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'vartests=VarOperation:key_flag,==,1',
        'buttons=1',
        'event1=EventKeyUsed',
        '[EventKeyUsed]',
        'operations=used_key,=,1',
        'remove=TokenNeedKey',
        '[TokenQuota]',
        'type=TokenSight',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=EventQuota',
        '[EventQuota]',
        'quota=2',
        'buttons=2',
        'event1=EventWin',
        'event2=EventQuotaNotYet',
        '[EventQuotaNotYet]',
        'operations=q_try,+,1',
        '[TokenPuzEasy]',
        'type=TokenInteract',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=PuzzleEasy',
        '[PuzzleEasy]',
        'class=slide',
        'puzzlelevel=2',
        'buttons=1',
        'event1=EventWin',
        '[UIEmpty]',
        'type=UI',
        '[Spawn1]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[EventDefeated]',
        'trigger=DefeatedSpawn1',
        'operations=defeated_m,=,1',
        '[EventWin]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect(simulate(simExtraQd, buildMap(simExtraQd), { heroes: 2, profile: 'curious', random: () => 0.2 }).rounds).toBeGreaterThan(0);
  });

  it('simulate records idle actions when no tiles are placed', () => {
    const noTileQd = makeQuest(
      '[EventStart]\ntrigger=EventStart\nadd=TokenOrphan\n[TokenOrphan]\ntype=TokenSearch\nbuttons=1\nevent1=EventNoBtns\n[EventNoBtns]\nbuttons=0\n[EventWin]\noperations=$end,=,1\n',
    );
    expect(simulate(noTileQd, buildMap(noTileQd), { heroes: 1, profile: 'direct', random: () => 0.5 }).actions.idle).toBeGreaterThan(0);
  });

  it('simulate handles QItem inspect ending and active spawn removal', () => {
    const inspectSimQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'add=Tile1 QItem1 Spawn1',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[QItem1]',
        'inspect=EventInspect',
        '[EventInspect]',
        'buttons=0',
        'add=Tile1',
        'remove=Spawn1',
        'operations=$end,=,1',
        '[Spawn1]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
      ].join('\n'),
    );
    expect(simulate(inspectSimQd, buildMap(inspectSimQd), { heroes: 1, profile: 'direct', random: () => 0.5 }).ending).toBe('end');
  });

  it('simulate handles skill-test button selection', () => {
    const skillSimQd = makeQuest(
      '[EventStart]\ntrigger=EventStart\ndisplay=true\nbuttons=2\nevent1=EventWin\nevent2=EventWin\n[EventWin]\noperations=$end,=,1\n',
      '',
      '.,English\nEventStart.button1,"{strength} Test"\nEventStart.button2,"Skip"\n',
    );
    expect(simulate(skillSimQd, buildMap(skillSimQd), { heroes: 1, profile: 'direct', random: () => 0.1 }).ending).toBe('end');
  });
});

describe('editor/analysis/analyze', () => {
  function makeLockedTokenQuest(): QuestData {
    return makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 TokenLocked TokenNeverShown',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideCellar2',
        '[TokenLocked]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'vartests=VarOperation:key,==,1',
        'buttons=1',
        'event1=EventEnd',
        '[TokenNeverShown]',
        'type=TokenSearch',
        'buttons=1',
        'event1=EventEnd',
        '[EventEnd]',
        'operations=$end,=,1',
      ].join('\n'),
    );
  }

  function makeUntakenEndingQuest(): QuestData {
    return makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 SpawnMany',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideCellar2',
        '[SpawnMany]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        'operations=m,+,1',
        '[EventEliminated]',
        'trigger=Eliminated',
        'operations=$end,=,1',
        '[EventUntakenWin]',
        'vartests=VarOperation:impossible,==,1',
        'operations=$end,=,1',
      ].join('\n'),
    );
  }

  it('rejects with stopped when progress callback returns false', async () => {
    await expect(analyze(makeLockedTokenQuest(), { profile: 'normal', runs: 10, progress: () => false })).rejects.toThrow('stopped');
  });

  it('returns simulation figures and neverShown list', async () => {
    const result = await analyze(makeLockedTokenQuest(), { profile: 'direct', runs: 4 });
    expect({ hasFigures: result.figures.length > 0, hasNeverShown: Array.isArray(result.neverShown) }).toEqual({
      hasFigures: true,
      hasNeverShown: true,
    });
  });

  it('reports ANALYSIS_ENDING_UNTAKEN for unreachable endings', async () => {
    const result = await analyze(makeUntakenEndingQuest(), { profile: 'normal', runs: 2 });
    expect(adviceKeys(result)).toContain('ANALYSIS_ENDING_UNTAKEN');
  });

  it('reports ANALYSIS_SHORTER when actual duration is well below lengthMin', async () => {
    const qd = makeUntakenEndingQuest();
    qd.quest.lengthMin = 1000;
    qd.quest.lengthMax = 2000;
    expect(adviceKeys(await analyze(qd, { profile: 'direct', runs: 2 }))).toContain('ANALYSIS_SHORTER');
  });

  it('reports ANALYSIS_LONGER when actual duration exceeds lengthMax', async () => {
    const qd = makeUntakenEndingQuest();
    qd.quest.lengthMin = 1;
    qd.quest.lengthMax = 2;
    expect(adviceKeys(await analyze(qd, { profile: 'direct', runs: 2 }))).toContain('ANALYSIS_LONGER');
  });

  it('analyzes defeat-only heavy-spawn scenarios', async () => {
    const defeatOnly = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 Spawn1 Spawn2 Spawn3 Spawn4 Spawn5',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[Spawn1]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[Spawn2]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[Spawn3]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[Spawn4]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[Spawn5]',
        'xposition=0',
        'yposition=0',
        'monster=MonsterCultist',
        '[EventEliminated]',
        'trigger=Eliminated',
        'operations=$end,=,1',
      ].join('\n'),
    );
    const defeatAnalysis = await analyze(defeatOnly, { profile: 'normal', runs: 3 });
    expect(defeatAnalysis.figures.length).toBeGreaterThan(0);
  });

  it('analyzes scenarios with late tokens, blocked triggers, and unused Eliminated ending', async () => {
    const slowBlocked = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 TokenLate',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenLate]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'vartests=VarOperation:#round,>=,100',
        'buttons=1',
        'event1=EventEnd',
        '[EventTrig]',
        'trigger=StartRound',
        'vartests=VarOperation:missing_flag,==,1',
        'operations=$end,=,1',
        '[EventEliminated]',
        'trigger=Eliminated',
        'operations=$end,=,1',
        '[EventEnd]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    const slowAnalysis = await analyze(slowBlocked, { profile: 'normal', runs: 3 });
    expect(slowAnalysis.figures.length).toBeGreaterThan(0);
  });

  it('uses default hero counts [2,3,4,5] when omitted and reports ANALYSIS_UNREACHED', async () => {
    const env = createEnvironment('MoM', join(root, 'packages/engine/data'), []);
    const minQuestIni = '[Quest]\nformat=21\ntype=MoM\ndefaultlanguage=English\n[QuestData]\nevents.ini\n';
    const minEventsIni = [
      '[EventStart]',
      'trigger=EventStart',
      'buttons=1',
      'add=Tile1 TokenUnreached',
      'event1=EventWin',
      '[Tile1]',
      'xposition=0',
      'yposition=0',
      'side=TileSideBathroom',
      '[TokenUnreached]',
      'type=TokenSearch',
      'xposition=0',
      'yposition=0',
      'vartests=VarOperation:impossible,==,1',
      'buttons=1',
      'event1=EventWin',
      '[EventWin]',
      'operations=$end,=,1',
    ].join('\n');
    env.vfs.writeFile('/Editor/DefaultHeroes/quest.ini', () => new TextEncoder().encode(minQuestIni), minQuestIni.length);
    env.vfs.writeFile('/Editor/DefaultHeroes/events.ini', () => new TextEncoder().encode(minEventsIni), minEventsIni.length);
    const defaultHeroesQd = new QuestData('/Editor/DefaultHeroes/quest.ini');
    const defaultAnalysis = await analyze(defaultHeroesQd, { profile: 'direct', runs: 1 });
    expect({
      heroes: defaultAnalysis.figures.map((f) => f.heroes),
      advice: adviceKeys(defaultAnalysis),
    }).toEqual({
      heroes: [2, 3, 4, 5],
      advice: expect.arrayContaining(['ANALYSIS_UNREACHED']),
    });
  });

  it('reports ANALYSIS_EASY_MANY for trivial one-ending quests', async () => {
    const easyWin = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 TokenWin',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenWin]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=EventWin',
        '[EventWin]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect(adviceKeys(await analyze(easyWin, { profile: 'direct', runs: 2 }))).toContain('ANALYSIS_EASY_MANY');
  });

  it('analyzes scenarios with long gaps between story beats', async () => {
    const longBeat = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 TokenFirst TokenLate',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenFirst]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=EventFirst',
        '[EventFirst]',
        'operations=first,=,1',
        'remove=TokenFirst',
        '[TokenLate]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'vartests=VarOperation:#round,>=,5',
        'buttons=1',
        'event1=EventWin',
        '[EventWin]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect((await analyze(longBeat, { profile: 'normal', runs: 2 })).figures.length).toBeGreaterThan(0);
  });

  it('reports ANALYSIS_BLOCKED_TRIGGER when StartRound trigger is blocked', async () => {
    const trigBlocked = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'add=Tile1',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[EventTrig]',
        'trigger=StartRound',
        'vartests=VarOperation:missing_flag,==,1',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect(adviceKeys(await analyze(trigBlocked, { profile: 'direct', runs: 2 }))).toContain('ANALYSIS_BLOCKED_TRIGGER');
  });

  it('reports ANALYSIS_IDLE and ANALYSIS_FEW_DECISIONS when no tiles are placed', async () => {
    const noTileQd = makeQuest(
      '[EventStart]\ntrigger=EventStart\nadd=TokenOrphan\n[TokenOrphan]\ntype=TokenSearch\nbuttons=1\nevent1=EventNoBtns\n[EventNoBtns]\nbuttons=0\n[EventWin]\noperations=$end,=,1\n',
    );
    expect(adviceKeys(await analyze(noTileQd, { profile: 'direct', runs: 2 }))).toEqual(
      expect.arrayContaining(['ANALYSIS_IDLE', 'ANALYSIS_FEW_DECISIONS']),
    );
  });

  it('analyzes item/flag carrying between investigator actions', async () => {
    const carryQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 TokenGiveKey TokenNeedKey',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenGiveKey]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=EventGiveKey',
        '[EventGiveKey]',
        'operations=key_flag,=,1',
        'remove=TokenGiveKey',
        '[TokenNeedKey]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'vartests=VarOperation:key_flag,==,1',
        'buttons=1',
        'event1=EventWin',
        '[EventWin]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect((await analyze(carryQd, { profile: 'direct', runs: 2 })).figures.length).toBeGreaterThan(0);
  });

  function makeUntakenWayQuest(): QuestData {
    const qd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'buttons=1',
        'add=Tile1 TokenA TokenB TokenSight1',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenA]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=EventWin',
        '[TokenB]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'vartests=VarOperation:impossible,==,1',
        'buttons=1',
        'event1=EventWin',
        '[TokenSight1]',
        'type=TokenSight',
        'xposition=0',
        'yposition=0',
        'random=true',
        'buttons=1',
        'event1=EventOpt1 EventOpt2',
        '[EventOpt1]',
        'operations=opt1,=,1',
        '[EventOpt2]',
        'operations=opt2,=,1',
        '[EventWin]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    qd.quest.minHero = 0;
    qd.quest.maxHero = 0;
    return qd;
  }

  it('falls back to 1..5 heroes when minHero and maxHero are 0', async () => {
    const untakenAnalysis = await analyze(makeUntakenWayQuest(), { profile: 'direct', runs: 1 });
    expect(untakenAnalysis.figures.map((f) => f.heroes)).toEqual([1, 2, 3, 4, 5]);
  });

  it('simulate handles TokenSight random event selection', () => {
    const qd = makeUntakenWayQuest();
    expect(simulate(qd, buildMap(qd), { heroes: 1, profile: 'direct', random: () => 0.1 }).rounds).toBeGreaterThan(0);
  });

  it('reports ANALYSIS_BLOCKED_UNCHOSEN when victory requires an unchosen button', async () => {
    const unchosenQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'display=true',
        'add=Tile1 Token1',
        'buttons=2',
        'event1=EventStay',
        'event2=EventWin',
        '[EventStay]',
        'operations=stay,=,1',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[Token1]',
        'type=TokenSearch',
        'xposition=0',
        'yposition=0',
        'buttons=1',
        'event1=EventStay',
        '[EventWin]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect(adviceKeys(await analyze(unchosenQd, { profile: 'direct', runs: 2 }))).toContain('ANALYSIS_BLOCKED_UNCHOSEN');
  });

  it('reports ANALYSIS_BEAT_SLOW for long walks before reaching the first beat', async () => {
    const slowWalkQd = makeQuest(
      [
        '[EventStart]',
        'trigger=EventStart',
        'add=Tile1 TileFar TokenFar',
        '[Tile1]',
        'xposition=0',
        'yposition=0',
        'side=TileSideBathroom',
        '[TileFar]',
        'xposition=35',
        'yposition=0',
        'side=TileSideBathroom',
        '[TokenFar]',
        'type=TokenSearch',
        'xposition=35',
        'yposition=0',
        'buttons=1',
        'event1=EventWin',
        '[EventWin]',
        'operations=$end,=,1',
      ].join('\n'),
    );
    expect(adviceKeys(await analyze(slowWalkQd, { profile: 'direct', runs: 2 }))).toContain('ANALYSIS_BEAT_SLOW');
  });

  it('reports ANALYSIS_NO_END when no ending event exists', async () => {
    const noEnd = makeQuest(
      ['[EventStart]', 'trigger=EventStart', 'buttons=1', 'add=Tile1', '[Tile1]', 'xposition=0', 'yposition=0', 'side=TileSideCellar2'].join('\n'),
    );
    expect(adviceKeys(await analyze(noEnd, { profile: 'direct', runs: 2 }))).toContain('ANALYSIS_NO_END');
  });
});

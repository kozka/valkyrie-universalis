import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChangePhaseWindow, Game, Quest, QuestMonster, SaveManager } from '@universalis/engine';
import { RoundControllerMoM } from '../src/RoundControllerMoM.js';

function makeMockGame(overrides?: {
  eliminatedPrev?: number;
  eliminatedComplete?: number;
  eliminatedResult?: boolean;
  phase?: Quest.MoMPhase;
  monsters?: Array<Record<string, unknown>>;
  heroes?: Array<{ activated: boolean }>;
  currentEvent?: unknown;
  eventStackCount?: number;
  disabledEvent?: boolean;
}) {
  const varsMap = new Map<string, number>([
    ['#eliminatedprev', overrides?.eliminatedPrev ?? 0],
    ['#eliminatedcomplete', overrides?.eliminatedComplete ?? 0],
    ['#round', 1],
  ]);

  const eManager = {
    currentEvent: overrides?.currentEvent ?? null,
    eventStack: { count: overrides?.eventStackCount ?? 0 },
    monsterImage: null as unknown,
    events: new Map([
      ['EventFoo', { disabled: () => overrides?.disabledEvent ?? false }],
    ]),
    eventTriggerType: vi.fn((type: string) => {
      if (type === 'Eliminated') return overrides?.eliminatedResult ?? false;
      return false;
    }),
    triggerEvent: vi.fn(),
    queueEvent: vi.fn(),
  };

  const quest = {
    heroes: overrides?.heroes ?? [{ activated: false }],
    monsters: overrides?.monsters ?? [],
    phase: overrides?.phase ?? Quest.MoMPhase.investigator,
    vars: {
      getValue: (k: string) => varsMap.get(k) ?? 0,
      setValue: (k: string, v: number) => varsMap.set(k, v),
    },
    eManager,
    log: { add: vi.fn() },
  };

  const game = {
    currentQuest: quest,
    stageUI: { update: vi.fn() },
    monsterCanvas: { updateList: vi.fn() },
    audioControl: { playTrait: vi.fn() },
  };

  return { game, quest, varsMap, eManager };
}

describe('RoundControllerMoM coverage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('heroActivated triggers Eliminated and stays in investigator phase when an elimination event matches', () => {
    const { game, quest, varsMap, eManager } = makeMockGame({
      eliminatedPrev: 1,
      eliminatedComplete: 0,
      eliminatedResult: true,
    });
    vi.spyOn(Game, 'get').mockReturnValue(game as unknown as Game);
    const transitionSpy = vi.spyOn(ChangePhaseWindow, 'displayTransitionWindow').mockImplementation(() => undefined);

    new RoundControllerMoM().heroActivated();

    expect({
      activated: quest.heroes[0]!.activated,
      eliminatedComplete: varsMap.get('#eliminatedcomplete'),
      phase: quest.phase,
      triggered: eManager.triggerEvent.mock.calls.length > 0,
      transitioned: transitionSpy.mock.calls.length > 0,
    }).toEqual({
      activated: true,
      eliminatedComplete: 1,
      phase: Quest.MoMPhase.investigator,
      triggered: true,
      transitioned: false,
    });
  });

  it('heroActivated transitions to mythos phase when no elimination event triggers', () => {
    const { game, quest } = makeMockGame({ eliminatedPrev: 0, eliminatedComplete: 0 });
    vi.spyOn(Game, 'get').mockReturnValue(game as unknown as Game);
    const transitionSpy = vi.spyOn(ChangePhaseWindow, 'displayTransitionWindow').mockImplementation(() => undefined);

    new RoundControllerMoM().heroActivated();

    expect({
      phase: quest.phase,
      transitionedTo: transitionSpy.mock.calls[0]?.[0],
    }).toEqual({
      phase: Quest.MoMPhase.mythos,
      transitionedTo: Quest.MoMPhase.mythos,
    });
  });

  it('monsterActivated marks partially started monsters as activated and advances from monsters to horror', () => {
    const monsters = [{ minionStarted: true, masterStarted: false, activated: false }];
    const { game, quest } = makeMockGame({ monsters, phase: Quest.MoMPhase.monsters });
    vi.spyOn(Game, 'get').mockReturnValue(game as unknown as Game);

    new RoundControllerMoM().monsterActivated();

    expect({
      activated: monsters[0]!.activated,
      phase: quest.phase,
    }).toEqual({
      activated: true,
      phase: Quest.MoMPhase.horror,
    });
  });

  it('activateMonster delegates an explicit monster to activateMonsterGroup', () => {
    const rc = new RoundControllerMoM();
    const groupSpy = vi.spyOn(rc, 'activateMonsterGroup').mockImplementation(() => false);
    const explicit = {} as Quest.Monster;

    rc.activateMonster(explicit);

    expect(groupSpy).toHaveBeenCalledWith(explicit);
  });

  it('activateMonster marks a disabled event monster as activated and returns true', () => {
    const qmDisabled = Object.create(QuestMonster.prototype) as QuestMonster;
    qmDisabled.activations = ['EventFoo'];
    const mDisabled = { activated: false, monsterData: qmDisabled };
    const { game } = makeMockGame({ monsters: [mDisabled], disabledEvent: true });
    vi.spyOn(Game, 'get').mockReturnValue(game as unknown as Game);

    const done = new RoundControllerMoM().activateMonster();

    expect({ done, activated: mDisabled.activated }).toEqual({ done: true, activated: true });
  });

  it('activateMonster queues an enabled event monster activation and returns false', () => {
    const qmEnabled = Object.create(QuestMonster.prototype) as QuestMonster;
    qmEnabled.activations = ['EventFoo'];
    const mEnabled = { activated: false, masterStarted: false, monsterData: qmEnabled };
    const { game, eManager } = makeMockGame({ monsters: [mEnabled], disabledEvent: false });
    vi.spyOn(Game, 'get').mockReturnValue(game as unknown as Game);

    const done = new RoundControllerMoM().activateMonster();

    expect({
      done,
      masterStarted: mEnabled.masterStarted,
      activated: mEnabled.activated,
      queued: eManager.queueEvent.mock.calls,
    }).toEqual({
      done: false,
      masterStarted: true,
      activated: true,
      queued: [['EventFoo']],
    });
  });

  it('activateMonster activates a regular monster group and returns false', () => {
    const mNormal = { activated: false, monsterData: {} };
    const { game } = makeMockGame({ monsters: [mNormal] });
    vi.spyOn(Game, 'get').mockReturnValue(game as unknown as Game);
    const rc = new RoundControllerMoM();
    const groupSpy = vi.spyOn(rc, 'activateMonsterGroup').mockImplementation(() => false);

    const done = rc.activateMonster();

    expect({ done, activatedMonster: groupSpy.mock.calls[0]?.[0] }).toEqual({
      done: false,
      activatedMonster: mNormal,
    });
  });

  it.each([
    ['open current event', { currentEvent: {} }],
    ['queued event on stack', { eventStackCount: 1 }],
    ['investigator phase', { phase: Quest.MoMPhase.investigator }],
    ['horror phase with monsters present', { phase: Quest.MoMPhase.horror, monsters: [{ activated: true }] }],
  ])('checkNewRound returns false when blocked by %s', (_label, overrides) => {
    vi.spyOn(Game, 'get').mockReturnValue(makeMockGame(overrides).game as unknown as Game);

    expect(new RoundControllerMoM().checkNewRound()).toBe(false);
  });

  it.each([
    ['mythos with only activated monsters', { phase: Quest.MoMPhase.mythos, monsters: [{ activated: true }] }, Quest.MoMPhase.horror],
    ['mythos with unactivated regular monster', { phase: Quest.MoMPhase.mythos, monsters: [{ activated: false, monsterData: {} }] }, Quest.MoMPhase.monsters],
    ['monsters phase', { phase: Quest.MoMPhase.monsters }, Quest.MoMPhase.horror],
  ])('checkNewRound transitions %s to %s', (_label, overrides, expectedPhase) => {
    const rc = new RoundControllerMoM();
    vi.spyOn(rc, 'activateMonsterGroup').mockImplementation(() => false);
    const mock = makeMockGame(overrides);
    vi.spyOn(Game, 'get').mockReturnValue(mock.game as unknown as Game);

    expect({ result: rc.checkNewRound(), phase: mock.quest.phase }).toEqual({
      result: false,
      phase: expectedPhase,
    });
  });

  it('checkNewRound transitions mythos with no monsters to horror phase', () => {
    const rc = new RoundControllerMoM();
    vi.spyOn(SaveManager, 'save').mockImplementation(() => undefined);
    const mock = makeMockGame({ phase: Quest.MoMPhase.mythos, monsters: [] });
    vi.spyOn(Game, 'get').mockReturnValue(mock.game as unknown as Game);

    expect({ result: rc.checkNewRound(), phase: mock.quest.phase }).toEqual({
      result: false,
      phase: Quest.MoMPhase.horror,
    });
  });

  it('checkNewRound advances to the next round and triggers start-of-round events after endRound', () => {
    const rc = new RoundControllerMoM();
    vi.spyOn(SaveManager, 'save').mockImplementation(() => undefined);
    vi.spyOn(ChangePhaseWindow, 'displayTransitionWindow').mockImplementation(() => undefined);
    const mock = makeMockGame({
      phase: Quest.MoMPhase.mythos,
      monsters: [],
      eliminatedPrev: 1,
      eliminatedComplete: 0,
    });
    vi.spyOn(Game, 'get').mockReturnValue(mock.game as unknown as Game);

    rc.checkNewRound();
    mock.varsMap.set('#eliminatedcomplete', 0);

    expect({
      result: rc.checkNewRound(),
      phase: mock.quest.phase,
      round: mock.varsMap.get('#round'),
      triggers: mock.eManager.eventTriggerType.mock.calls.map((c) => c[0]),
    }).toEqual({
      result: true,
      phase: Quest.MoMPhase.investigator,
      round: 2,
      triggers: expect.arrayContaining(['StartFinalRound', 'StartRound']),
    });
  });
});

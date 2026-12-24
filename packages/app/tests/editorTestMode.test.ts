import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  view: { name: 'quest' as const, path: '/quests/camp/adv1' } as { name: string; path?: string },
  session: { history: { entries: [] }, root: '/quests/camp' },
  components: new Map<string, unknown>([['EventA', {}]]),
  startTest: vi.fn(),
  playingDoom: vi.fn(() => false),
  setEditorTest: vi.fn(),
  show: vi.fn(),
  openQuest: vi.fn(),
  clearMinis: vi.fn(),
  select: vi.fn(),
}));

vi.mock('@universalis/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@universalis/engine')>();
  return {
    ...actual,
    Game: { get: () => ({ currentQuest: { qd: { components: mocks.components } } }) },
    ToolsButton: { startTest: mocks.startTest },
  };
});
vi.mock('../src/screens/doom.ts', () => ({ heroesToChoose: vi.fn(), playingDoom: mocks.playingDoom }));
vi.mock('../src/ui/editorTest.ts', () => ({ setEditorTest: mocks.setEditorTest }));
vi.mock('../src/ui/store.ts', () => ({ show: mocks.show }));
vi.mock('../src/editor/EditorScreen.tsx', () => ({ openQuest: mocks.openQuest }));
vi.mock('../src/editor/editorState.ts', () => ({ useEditor: { getState: () => ({ view: mocks.view }) } }));
vi.mock('../src/editor/minis.ts', () => ({ clearMinis: mocks.clearMinis }));
vi.mock('../src/editor/session.ts', () => ({
  currentSession: () => mocks.session,
  questHeading: () => 'Adventure 1',
  select: mocks.select,
}));
vi.mock('../src/editor/TestMinis.tsx', () => ({ TestMinis: () => null }));
vi.mock('../src/editor/TestPanel.tsx', () => ({ TestPanel: () => null }));

import { back, hotReloadTest, startTest, tested } from '../src/editor/test.ts';

describe('editor test mode & hotReloadTest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.view = { name: 'quest', path: '/quests/camp/adv1' };
    mocks.session = { history: { entries: [] }, root: '/quests/camp' };
    mocks.playingDoom.mockReturnValue(false);
    back();
    vi.clearAllMocks();
  });

  it('startTest ignores non-quest views and otherwise launches test with campaign root', () => {
    mocks.view = { name: 'list' };
    startTest(2);
    expect(mocks.startTest).not.toHaveBeenCalled();
    expect(tested()).toBeNull();

    mocks.view = { name: 'quest', path: '/quests/camp/adv1' };
    startTest(3);
    expect(tested()).toEqual({ path: '/quests/camp/adv1', name: 'Adventure 1', root: '/quests/camp' });
    expect(mocks.clearMinis).toHaveBeenCalledTimes(1);
    expect(mocks.startTest).toHaveBeenCalledWith(3, { root: '/quests/camp' });
    expect(mocks.show).toHaveBeenCalledWith({ name: 'quest' });
  });

  it('hotReloadTest no-ops when not testing and reloads/restarts with same hero count when active', () => {
    hotReloadTest();
    expect(mocks.openQuest).not.toHaveBeenCalled();

    mocks.playingDoom.mockReturnValue(true);
    mocks.session = { history: { entries: [] }, root: '/quests/camp/adv1' };
    startTest(4);
    vi.clearAllMocks();

    hotReloadTest();
    expect(mocks.openQuest).toHaveBeenCalledWith('/quests/camp/adv1', mocks.session.history);
    expect(mocks.clearMinis).toHaveBeenCalledTimes(1);
    expect(mocks.startTest).toHaveBeenCalledWith(4, { heroes: expect.any(Function) });
    expect(mocks.show).toHaveBeenCalledWith({ name: 'quest' });
  });

  it('back restores editor, supports switching to another questIni and selecting component, and recovers on startTest throw', () => {
    startTest(2);
    vi.clearAllMocks();

    back('EventA', '/quests/camp/adv2/quest.ini');
    expect(mocks.openQuest).toHaveBeenCalledWith('/quests/camp/adv2');
    expect(mocks.show).toHaveBeenCalledWith({ name: 'editor' });
    expect(mocks.select).toHaveBeenCalledWith('EventA');
    expect(tested()).toBeNull();

    mocks.startTest.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => startTest(2)).toThrow('boom');
    expect(tested()).toBeNull();
    expect(mocks.openQuest).toHaveBeenCalledWith('/quests/camp/adv1', mocks.session.history);
  });
});

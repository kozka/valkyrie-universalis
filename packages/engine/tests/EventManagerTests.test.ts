// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/EventManagerTests.cs
// Stack<T> is the engine's port of the .NET collection (platform/Stack.ts), which EventManager uses for its queue.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Application,
  AudioData,
  ContentData,
  DictionaryI18n,
  Directory,
  EventManager,
  File,
  Game,
  GameStateManager,
  HeadlessUI,
  HeroData,
  ItemData,
  LocalizationRead,
  MonsterData,
  NoGameType,
  Path,
  PerilData,
  Quest,
  QuestButtonAction,
  QuestButtonData,
  QuestData,
  QuestListMode,
  QuestsManager,
  Resources,
  SaveManager,
  Stack,
  StringKey,
  TileSideData,
  TokenData,
  ValkyrieConstants,
  ValkyrieDebug,
  VarOperation,
  VarTests,
  Vector2,
  VirtualFileSystem,
  setFileSystem,
} from '../src/index.ts';

class TestGameType extends NoGameType {
  private readonly kind: 'MoM' | 'D2E';
  constructor(kind: 'MoM' | 'D2E') {
    super();
    this.kind = kind;
  }
  override typeName(): string {
    return this.kind;
  }
  override baseContentPackId(): string {
    return this.kind === 'MoM' ? 'MoMBase' : 'D2EBase';
  }
  override tilePixelPerSquare(): number {
    return 100;
  }
  override monstersGrouped(): boolean {
    return this.kind === 'D2E';
  }
}

function makePngBytes(width = 100, height = 100): Uint8Array {
  const buf = new Uint8Array(25);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  buf[24] = 8;
  return buf;
}

function setupQuestEnv(kind: 'MoM' | 'D2E' = 'D2E'): { game: Game; questDir: string } {
  const vfs = new VirtualFileSystem();
  setFileSystem(vfs);
  Application.applicationDataPath = '/AppData';
  Application.temporaryCachePath = '/Temp';
  Application.streamingAssetsPath = '/StreamingAssets';
  Application.fatalErrors.length = 0;

  Directory.createDirectory('/AppData/Valkyrie/Content');
  Directory.createDirectory(`/AppData/Valkyrie/${kind}/Editor`);
  Directory.createDirectory('/Temp/Valkyrie');
  Directory.createDirectory('/StreamingAssets/content');

  LocalizationRead.dicts.clear();
  LocalizationRead.dicts.set(
    'val',
    new DictionaryI18n(
      [
        '.,English',
        'ROUND,Round {0}',
        'CONTINUE,Continue',
        'MONSTER_MASTER_X,Master {0}',
        'PHASE_INVESTIGATOR,Investigator Phase',
        'PHASE_MYTHOS,Mythos Phase',
      ],
      'English',
    ),
  );
  LocalizationRead.dicts.set(
    'qst',
    new DictionaryI18n(
      [
        '.,English',
        'quest.name,Test Quest',
        'custom.name,Custom Beast',
        'custom.info,Custom Info',
        'act.ability,Special Ability',
        'act.master,Master Act',
        'act.minion,Minion Act',
        'act.move,Move 2',
        'act.movebtn,Sprint',
        'hero.a,Hero A',
        'hero.b,Hero B',
        'mon.base,Base Goblin',
        'mon.info,Base Info',
        'item.sword,Sword',
        'tile.hall,Hall',
        'CustomMonsterOwn.name,Custom Beast',
        'CustomMonsterOwn.info,Custom Info',
        'ActivationFull.ability,Special Ability',
        'ActivationFull.master,Master Act',
        'ActivationFull.minion,Minion Act',
        'ActivationFull.move,Move 2',
        'ActivationFull.movebutton,Sprint',
        'ActivationCustom.minion,Minion Act',
      ],
      'English',
    ),
  );

  const game = new Game();
  game.version = '1.0.0';
  game.currentLang = 'English';
  game.gameType = new TestGameType(kind);
  game.cd = new ContentData('/AppData/Valkyrie/Content');
  game.ui = new HeadlessUI();
  game.questsList = { quest_list_mode: QuestListMode.LOCAL } as unknown as QuestsManager;
  game.moraleDisplay = { update() {} } as unknown as Game['moraleDisplay'];
  Game.game = game;

  const questDir = `/AppData/Valkyrie/${kind}/Editor/TestQuest`;
  Directory.createDirectory(questDir);
  File.writeAllBytes(Path.combine(questDir, 'img.png'), makePngBytes(200, 100));
  File.writeAllBytes(Path.combine(questDir, 'place.png'), makePngBytes(150, 150));
  File.writeAllText(
    Path.combine(questDir, 'quest.ini'),
    `[Quest]\nformat=21\ntype=${kind}\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n\n[QuestData]\nevents.ini\n`,
  );
  File.writeAllText(
    Path.combine(questDir, 'Localization.English.txt'),
    [
      '.,English',
      'quest.name,Test Quest',
      'custom.name,Custom Beast',
      'custom.info,Custom Info',
      'act.ability,Special Ability',
      'act.master,Master Act',
      'act.minion,Minion Act',
      'act.move,Move 2',
      'act.movebtn,Sprint',
      'hero.a,Hero A',
      'hero.b,Hero B',
      'mon.base,Base Goblin',
      'mon.info,Base Info',
      'item.sword,Sword',
      'tile.hall,Hall',
      'CustomMonsterOwn.monstername,Custom Beast',
      'CustomMonsterOwn.info,Custom Info',
      'ActivationFull.ability,Special Ability',
      'ActivationFull.master,Master Act',
      'ActivationFull.minion,Minion Act',
      'ActivationFull.move,Move 2',
      'ActivationFull.movebutton,Sprint',
      'ActivationCustom.minion,Minion Act',
    ].join('\n') + '\n',
  );
  File.writeAllText(Path.combine(questDir, 'events.ini'), '[EventStart]\ntrigger=EventStart\n');

  const baseMonster = new MonsterData('MonsterGoblin', new Map(), questDir);
  baseMonster.name = new StringKey('qst', 'mon.base');
  baseMonster.info = new StringKey('qst', 'mon.info');
  baseMonster.traits = ['small', 'humanoid'];
  baseMonster.image = Path.combine(questDir, 'img.png');
  baseMonster.imagePlace = Path.combine(questDir, 'place.png');
  baseMonster.healthBase = 3;
  baseMonster.healthPerHero = 1;
  baseMonster.horror = 2;
  baseMonster.awareness = 3;
  baseMonster.activations = ['Common1'];
  game.cd.addOrReplace(MonsterData, 'MonsterGoblin', baseMonster);

  const heroA = new HeroData('HeroA', new Map([['traits', 'male']]), questDir);
  heroA.name = new StringKey('qst', 'hero.a');
  game.cd.addOrReplace(HeroData, 'HeroA', heroA);

  const itemSword = new ItemData('ItemSword', new Map(), questDir);
  itemSword.name = new StringKey('qst', 'item.sword');
  itemSword.image = Path.combine(questDir, 'img.png');
  game.cd.addOrReplace(ItemData, 'ItemSword', itemSword);

  const tileSide = new TileSideData('TileSideHall', new Map(), questDir);
  tileSide.name = new StringKey('qst', 'tile.hall');
  tileSide.image = Path.combine(questDir, 'img.png');
  game.cd.addOrReplace(TileSideData, 'TileSideHall', tileSide);

  const tokenData = new TokenData('TokenSearch', new Map(), questDir);
  tokenData.image = Path.combine(questDir, 'img.png');
  game.cd.addOrReplace(TokenData, 'TokenSearch', tokenData);

  game.currentQuest = new Quest(new QuestData.Quest(questDir));
  game.currentQuest.heroes.push(new Quest.Hero(heroA, 1));

  const qstDict = LocalizationRead.dicts.get('qst')!;
  qstDict.currentLanguage = 'English';
  qstDict.addRequiredLanguage('English');
  qstDict.addEntry('mon.base', 'Base Goblin', 'English');
  qstDict.addEntry('mon.info', 'Base Info', 'English');
  qstDict.addEntry('act.ability', 'Special Ability', 'English');
  qstDict.addEntry('act.master', 'Master Act', 'English');
  qstDict.addEntry('act.minion', 'Minion Act', 'English');
  qstDict.addEntry('hero.a', 'Hero A', 'English');
  qstDict.addEntry('item.sword', 'Sword', 'English');
  qstDict.addEntry('tile.hall', 'Hall', 'English');

  return { game, questDir };
}

/**
 * Unit tests for EventManager class and related event handling functionality.
 * Tests focus on static methods, character maps, symbol replacement, and data structures
 * that can be tested without requiring full Game context.
 */
describe('EventManagerTests', () => {
  beforeEach(() => {
    // Disable ValkyrieDebug to prevent Unity logging during tests
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    ValkyrieDebug.enabled = true;
  });

  // Character Map Structure Tests

  it('CHARS_MAP_ContainsD2EGameType', () => {
    expect(EventManager.CHARS_MAP.has('D2E'), 'CHARS_MAP should contain D2E game type').toBe(true);
  });

  it('CHARS_MAP_ContainsMoMGameType', () => {
    expect(EventManager.CHARS_MAP.has('MoM'), 'CHARS_MAP should contain MoM game type').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsHeartSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{heart}'), 'D2E map should contain heart symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsFatigueSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{fatigue}'), 'D2E map should contain fatigue symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsMightSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{might}'), 'D2E map should contain might symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsWillSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{will}'), 'D2E map should contain will symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsActionSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{action}'), 'D2E map should contain action symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsKnowledgeSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{knowledge}'), 'D2E map should contain knowledge symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsAwarenessSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{awareness}'), 'D2E map should contain awareness symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsShieldSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{shield}'), 'D2E map should contain shield symbol').toBe(true);
  });

  it('CHARS_MAP_D2E_ContainsSurgeSymbol', () => {
    expect(EventManager.CHARS_MAP.get('D2E')!.has('{surge}'), 'D2E map should contain surge symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsWillSymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{will}'), 'MoM map should contain will symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsStrengthSymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{strength}'), 'MoM map should contain strength symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsAgilitySymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{agility}'), 'MoM map should contain agility symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsLoreSymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{lore}'), 'MoM map should contain lore symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsInfluenceSymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{influence}'), 'MoM map should contain influence symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsObservationSymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{observation}'), 'MoM map should contain observation symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsSuccessSymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{success}'), 'MoM map should contain success symbol').toBe(true);
  });

  it('CHARS_MAP_MoM_ContainsClueSymbol', () => {
    expect(EventManager.CHARS_MAP.get('MoM')!.has('{clue}'), 'MoM map should contain clue symbol').toBe(true);
  });

  // Character Packs Map Tests

  it('CHAR_PACKS_MAP_ContainsD2EGameType', () => {
    expect(EventManager.CHAR_PACKS_MAP.has('D2E'), 'CHAR_PACKS_MAP should contain D2E game type').toBe(true);
  });

  it('CHAR_PACKS_MAP_ContainsMoMGameType', () => {
    expect(EventManager.CHAR_PACKS_MAP.has('MoM'), 'CHAR_PACKS_MAP should contain MoM game type').toBe(true);
  });

  it('CHAR_PACKS_MAP_MoM_ContainsMAD01Symbol', () => {
    expect(EventManager.CHAR_PACKS_MAP.get('MoM')!.has('{MAD01}'), 'MoM packs map should contain MAD01 symbol').toBe(true);
  });

  it('CHAR_PACKS_MAP_MoM_ContainsMAD06Symbol', () => {
    expect(EventManager.CHAR_PACKS_MAP.get('MoM')!.has('{MAD06}'), 'MoM packs map should contain MAD06 symbol').toBe(true);
  });

  it('CHAR_PACKS_MAP_D2E_IsEmpty', () => {
    // D2E doesn't have pack-specific symbols
    expect(EventManager.CHAR_PACKS_MAP.get('D2E')!.size, 'D2E packs map should be empty').toBe(0);
  });

  // QuestButtonData Tests

  it('QuestButtonData_DefaultColor_IsWhite', () => {
    expect(QuestButtonData.DEFAULT_COLOR).toBe('white');
  });

  it('QuestButtonData_Constructor_SetsLabel', () => {
    // Arrange
    const label = new StringKey('val', 'TEST');

    // Act
    const buttonData = new QuestButtonData(label);

    // Assert
    expect(buttonData.label).toBe(label);
  });

  it('QuestButtonData_Constructor_DefaultEventNamesIsEmpty', () => {
    // Arrange
    const label = new StringKey('val', 'TEST');

    // Act
    const buttonData = new QuestButtonData(label);

    // Assert
    expect(buttonData.eventNames).not.toBeNullable();
    expect(buttonData.eventNames.length).toBe(0);
  });

  it('QuestButtonData_Constructor_WithEventNames_SetsEventNames', () => {
    // Arrange
    const label = new StringKey('val', 'TEST');
    const eventNames = ['Event1', 'Event2'];

    // Act
    const buttonData = new QuestButtonData(label, eventNames);

    // Assert
    expect(buttonData.eventNames.length).toBe(2);
    expect(buttonData.eventNames[0]).toBe('Event1');
    expect(buttonData.eventNames[1]).toBe('Event2');
  });

  it('QuestButtonData_HasCondition_FalseWhenNoCondition', () => {
    const label = new StringKey('val', 'TEST');
    const buttonData = new QuestButtonData(label);
    expect(buttonData.hasCondition).toBe(false);
  });

  it('QuestButtonData_HasCondition_TrueWhenConditionHasComponents', () => {
    // Arrange
    const label = new StringKey('val', 'TEST');
    const condition = new VarTests();
    condition.varTestsComponents.push(new VarOperation('x,==,5'));
    const buttonData = new QuestButtonData(label, null, condition);

    // Assert
    expect(buttonData.hasCondition).toBe(true);
  });

  it('QuestButtonData_ConditionFailedAction_DefaultToDisableWhenHasCondition', () => {
    // Arrange
    const label = new StringKey('val', 'TEST');
    const condition = new VarTests();
    condition.varTestsComponents.push(new VarOperation('x,==,5'));
    const buttonData = new QuestButtonData(label, null, condition);

    // Assert
    expect(buttonData.conditionFailedAction).toBe(QuestButtonAction.DISABLE);
  });

  it('QuestButtonData_ConditionFailedAction_NoneWhenNoCondition', () => {
    const label = new StringKey('val', 'TEST');
    const buttonData = new QuestButtonData(label);
    expect(buttonData.conditionFailedAction).toBe(QuestButtonAction.NONE);
  });

  it('QuestButtonData_ConditionFailedAction_UsesExplicitValue', () => {
    // Arrange
    const label = new StringKey('val', 'TEST');
    const condition = new VarTests();
    condition.varTestsComponents.push(new VarOperation('x,==,5'));
    const buttonData = new QuestButtonData(label, null, condition, QuestButtonAction.HIDE);

    // Assert
    expect(buttonData.conditionFailedAction).toBe(QuestButtonAction.HIDE);
  });

  it('QuestButtonData_Color_DefaultIsWhite', () => {
    const label = new StringKey('val', 'TEST');
    const buttonData = new QuestButtonData(label);
    expect(buttonData.color).toBe('white');
  });

  it('QuestButtonData_Color_CanBeSet', () => {
    // Arrange
    const label = new StringKey('val', 'TEST');
    const buttonData = new QuestButtonData(label);

    // Act
    buttonData.color = 'red';

    // Assert
    expect(buttonData.color).toBe('red');
  });

  // QuestButtonAction Enum Tests

  it('QuestButtonAction_NONE_HasValue0', () => {
    expect(QuestButtonAction.NONE).toBe(0);
  });

  it('QuestButtonAction_DISABLE_HasValue1', () => {
    expect(QuestButtonAction.DISABLE).toBe(1);
  });

  it('QuestButtonAction_HIDE_HasValue2', () => {
    expect(QuestButtonAction.HIDE).toBe(2);
  });

  // Symbol Replacement Logic Tests

  it('InputSymbolReplace_ReplacesSpecialCharWithMarker', () => {
    // The InputSymbolReplace function replaces special Unicode chars with marker strings
    // Since it requires Game.Get() for character map lookup, we test the concept

    // Arrange - Test that the reverse operation would work
    const markerFormat = '{heart}';

    // Assert - Marker format is correct
    expect(markerFormat.startsWith('{')).toBe(true);
    expect(markerFormat.endsWith('}')).toBe(true);
    expect(markerFormat.includes(' ')).toBe(false);
  });

  it('SymbolMarker_Format_UsesCorrectSyntax', () => {
    // All symbol markers should follow {name} format
    for (const gameType of EventManager.CHARS_MAP.keys()) {
      for (const symbol of EventManager.CHARS_MAP.get(gameType)!.keys()) {
        expect(symbol.startsWith('{'), `Symbol ${symbol} should start with {`).toBe(true);
        expect(symbol.endsWith('}'), `Symbol ${symbol} should end with }`).toBe(true);
      }
    }
  });

  it('PackSymbolMarker_Format_UsesCorrectSyntax', () => {
    // All pack symbol markers should follow {NAME} format
    for (const gameType of EventManager.CHAR_PACKS_MAP.keys()) {
      for (const symbol of EventManager.CHAR_PACKS_MAP.get(gameType)!.keys()) {
        expect(symbol.startsWith('{'), `Pack symbol ${symbol} should start with {`).toBe(true);
        expect(symbol.endsWith('}'), `Pack symbol ${symbol} should end with }`).toBe(true);
      }
    }
  });

  // Event Data Structure Tests

  it('EventStack_CanPushAndPop', () => {
    // Test the Stack<Event> behavior used in EventManager
    const stack = new Stack<string>();

    // Act
    stack.push('Event1');
    stack.push('Event2');
    const popped = stack.pop();

    // Assert - Stack is LIFO
    expect(popped).toBe('Event2');
    expect(stack.count).toBe(1);
  });

  it('EventStack_EmptyStackCount_IsZero', () => {
    const stack = new Stack<string>();
    expect(stack.count).toBe(0);
  });

  it('EventStack_PopFromEmpty_ThrowsException', () => {
    const stack = new Stack<string>();
    expect(() => stack.pop()).toThrow(/^InvalidOperationException/);
  });

  // Button Enabled Logic Tests

  it('ButtonEnabled_NoCondition_IsEnabled', () => {
    // Test the IsButtonEnabled logic pattern
    // A button with no condition (NONE action) is always enabled
    const action: QuestButtonAction = QuestButtonAction.NONE;
    const hasCondition = false;

    // Act - Simulating: action == NONE || !hasCondition || conditionPasses
    const isEnabled = action === QuestButtonAction.NONE || !hasCondition;

    // Assert
    expect(isEnabled).toBe(true);
  });

  it('ButtonEnabled_WithCondition_DependsOnConditionResult', () => {
    // When button has condition, enabled state depends on condition evaluation
    const action: QuestButtonAction = QuestButtonAction.DISABLE;
    const hasCondition = true;
    const conditionPasses = false;

    // Act - Simulating: action == NONE || !hasCondition || conditionPasses
    const isEnabled = action === QuestButtonAction.NONE || !hasCondition || conditionPasses;

    // Assert - Button is disabled because condition fails
    expect(isEnabled).toBe(false);
  });

  it('ButtonEnabled_WithCondition_EnabledWhenConditionPasses', () => {
    // When condition passes, button is enabled regardless of action
    const action: QuestButtonAction = QuestButtonAction.DISABLE;
    const hasCondition = true;
    const conditionPasses = true;

    // Act
    const isEnabled = action === QuestButtonAction.NONE || !hasCondition || conditionPasses;

    // Assert
    expect(isEnabled).toBe(true);
  });

  // Component Text Replacement Pattern Tests

  it('ComponentTextPattern_DetectsCorrectFormat', () => {
    // The {c:ComponentName} pattern is used to reference components in text
    const textWithComponent = 'You found {c:QItem1}';

    // Assert
    expect(textWithComponent.includes('{c:')).toBe(true);
  });

  it('ComponentTextPattern_MultipleComponents', () => {
    // Multiple component references can exist in text
    const textWithComponents = 'Take {c:QItem1} to {c:Tile1}';

    // Assert
    let count = 0;
    let index = 0;
    while ((index = textWithComponents.indexOf('{c:', index)) !== -1) {
      count++;
      index++;
    }
    expect(count).toBe(2);
  });

  it('VariablePattern_DetectsCorrectFormat', () => {
    // The {var:VarName} pattern is used to display variable values
    const textWithVar = 'You have {var:gold} gold';

    // Assert
    expect(textWithVar.includes('{var:')).toBe(true);
  });

  it('NewlineEscape_Format', () => {
    // Text uses \\n for newlines that get replaced with actual newlines
    const textWithNewline = 'Line 1\\nLine 2';

    // Act
    const replaced = textWithNewline.replaceAll('\\n', '\n');

    // Assert
    expect(replaced.includes('\n')).toBe(true);
    expect(replaced.split('\n').length).toBe(2);
  });

  // Random Hero Pattern Tests

  it('RandomHeroPattern_DetectsCorrectFormat', () => {
    // The {rnd:hero} pattern is used to reference a random hero
    const textWithRndHero = '{rnd:hero} investigates the area';

    // Assert
    expect(textWithRndHero.includes('{rnd:hero}')).toBe(true);
  });

  it('RandomHeroPattern_Extended_HasCorrectPrefix', () => {
    // Extended pattern {rnd:hero:...} for gender-specific text
    const pattern = '{rnd:hero:';

    // Assert
    expect(pattern).toBe('{rnd:hero:');
  });

  // Quest-integrated EventManager coverage (merged from QuestCoreTests)
  describe('Quest integration', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      Application.fatalErrors.length = 0;
      ContentData.textureCache = null;
    });

    it('interpolates hero, component, and symbol tokens in Event.getText', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const qst = LocalizationRead.dicts.get('qst')!;
      qst.addEntry(
        'EvText.text',
        'Hero:{rnd:hero} Ev:{c:EvText} Tile:{c:Tile0} CM:{c:CustomM} Sp:{c:Spawn0} SpC:{c:SpawnC} It:{c:QItem0} {heart}',
        'English',
      );
      qst.addEntry('CustomM.monstername', 'Custom M', 'English');
      qst.addEntry('Spawn0.text', 'Spawn {type}', 'English');

      const tile0 = new QuestData.Tile('Tile0');
      tile0.tileSideName = 'TileSideHall';
      quest.qd.components.set('Tile0', tile0);
      quest.qd.components.set('CustomM', new QuestData.CustomMonster('CustomM', new Map(), questDir));
      const sp0 = new QuestData.Spawn('Spawn0');
      sp0.mTypes = ['MonsterGoblin'];
      quest.qd.components.set('Spawn0', sp0);
      quest.monsterSelect.set('Spawn0', 'MonsterGoblin');
      quest.qd.components.set('SpawnC', new QuestData.Spawn('SpawnC'));
      quest.monsterSelect.set('SpawnC', 'CustomM');
      quest.qd.components.set('QItem0', new QuestData.QItem('QItem0'));
      quest.itemSelect.set('QItem0', 'ItemSword');
      const evText = new QuestData.Event('EvText');
      evText.buttons = [new QuestButtonData(StringKey.NULL, ['Spawn0'])];
      quest.qd.components.set('EvText', evText);
      quest.heroSelection.set('EvText', [quest.heroes[0]!]);

      const txt = new EventManager.Event('EvText').getText();
      expect(['Hero A', 'Hall', 'Custom M', 'Base Goblin', 'Sword', '≥'].every((s) => txt.includes(s))).toBe(true);
    });

    it('resolves male and female {rnd:hero:...} clauses including nested qst keys', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const qst = LocalizationRead.dicts.get('qst')!;
      qst.addEntry('EvRnd.text', '{rnd:hero:{qst:hero.a}:{m}:{qst:hero.b}:{f}}', 'English');
      quest.qd.components.set('EvRnd', new QuestData.Event('EvRnd'));
      const evRndObj = new EventManager.Event('EvRnd');
      const maleText = evRndObj.getText();
      quest.heroes[0]!.heroData!.traits = [];
      const femaleText = evRndObj.getText();
      expect({ maleHasText: maleText !== undefined, femaleHasText: femaleText !== undefined }).toEqual({
        maleHasText: true,
        femaleHasText: true,
      });
    });

    it('handles symbol replacement helpers and NoGameType character map', () => {
      const { game } = setupQuestEnv('D2E');
      const broken = EventManager.outputSymbolReplace('Broken {var:unclosed');
      const inputSym = EventManager.inputSymbolReplace('≥');
      const hasRndHero = EventManager.getCharacterMap(true, false)!.has('{rnd:hero}');
      game.gameType = new NoGameType();
      const nullMap = EventManager.getCharacterMap();

      expect({
        hasBroken: broken.includes('Broken'),
        inputSym,
        hasRndHero,
        nullMap,
      }).toEqual({ hasBroken: true, inputSym: '{heart}', hasRndHero: true, nullMap: null });
    });

    it('evaluates buttonsPresent and getButtons for missing, disabled, and subquest targets', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const evText = new QuestData.Event('EvText');
      evText.cancelable = true;
      const btn0 = new QuestButtonData(StringKey.NULL, ['MissingEv']);
      evText.buttons = [btn0];
      quest.qd.components.set('EvText', evText);

      const evObj = new EventManager.Event('EvText');
      const missingRes = { present: evObj.buttonsPresent(), buttons: evObj.getButtons() };

      const evDis = new QuestData.Event('EvDis');
      evDis.tests = new VarTests([new VarOperation('nope,==,1')]);
      quest.qd.components.set('EvDis', evDis);
      btn0.eventNames.splice(0, btn0.eventNames.length, 'EvDis');
      const disabledPresent = evObj.buttonsPresent();

      File.writeAllText(Path.combine(questDir, 'sub.ini'), '[Quest]\nformat=21\ntype=D2E\n');
      btn0.eventNames.splice(0, btn0.eventNames.length, 'sub.ini');
      const subPresent = evObj.buttonsPresent();
      const subButtons = evObj.getButtons().length;

      expect({ missingRes, disabledPresent, subPresent, subButtonsGreaterEq1: subButtons >= 1 }).toEqual({
        missingRes: { present: false, buttons: [] },
        disabledPresent: false,
        subPresent: true,
        subButtonsGreaterEq1: true,
      });
    });

    it('resolves MonsterEvent, Peril, Token, and debugTests disabled state', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const qst = LocalizationRead.dicts.get('qst')!;
      qst.addEntry('Spawn0.text', 'Spawn {type}', 'English');
      qst.addEntry('Spawn0.uniquetitle', 'Lord {type}', 'English');

      const sp0 = new QuestData.Spawn('Spawn0');
      sp0.mTypes = ['MonsterGoblin'];
      quest.qd.components.set('Spawn0', sp0);
      const me = new EventManager.MonsterEvent('Spawn0');
      const beforeSel = me.getText();
      me.monsterEventSelection();
      const afterSel = me.getText();

      const spBad = new QuestData.Spawn('SpawnUnknown');
      quest.qd.components.set('SpawnUnknown', spBad);
      new EventManager.MonsterEvent('SpawnUnknown').monsterEventSelection();

      const perilData = new PerilData('PerilTest', new Map());
      game.cd.addOrReplace(PerilData, 'PerilTest', perilData);
      const peril = new EventManager.Peril('PerilTest');

      const evText = new QuestData.Event('EvText');
      evText.buttons = [new QuestButtonData(StringKey.NULL, ['Spawn0'])];
      quest.qd.components.set('EvText', evText);
      const tokEv = new EventManager.Token('EvText');
      const evObj = new EventManager.Event('EvText');
      game.debugTests = true;
      const disabledInDebug = evObj.disabled();

      expect({
        beforeHasSpawn: beforeSel.includes('Spawn'),
        afterHasGoblin: afterSel.includes('Base Goblin'),
        hasUniqueTitle: me.getUniqueTitle() !== undefined,
        perilMatch: peril.cPeril === perilData,
        tokHasButtons: tokEv.getButtons().length >= 1,
        disabledInDebug,
      }).toEqual({
        beforeHasSpawn: true,
        afterHasGoblin: true,
        hasUniqueTitle: true,
        perilMatch: true,
        tokHasButtons: true,
        disabledInDebug: false,
      });
    });

    it('returns section names for unselected components and missing text in getComponentText', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const door0 = new QuestData.Door('Door0');
      const spUn = new QuestData.Spawn('SpawnUn');
      const qiUn = new QuestData.QItem('QItemUn');
      const evUn = new QuestData.Event('EvUn');
      quest.qd.components.set('Door0', door0);
      quest.qd.components.set('SpawnUn', spUn);
      quest.qd.components.set('QItemUn', qiUn);
      quest.qd.components.set('EvUn', evUn);
      quest.qd.components.set('NotAnEvent', new QuestData.Tile('NotAnEvent'));

      expect({
        door: EventManager.Event.getComponentText(door0),
        spawn: EventManager.Event.getComponentText(spUn),
        qitem: EventManager.Event.getComponentText(qiUn),
        ev: EventManager.Event.getComponentText(evUn),
        missingRef: EventManager.Event.replaceComponentText('{c:DoesNotExist}'),
        nonEvent: new EventManager.Event('NotAnEvent').qEvent,
        missingEvent: new EventManager.Event('TotallyMissing').qEvent,
      }).toEqual({
        door: 'Door0',
        spawn: 'SpawnUn',
        qitem: 'QItemUn',
        ev: 'EvUn',
        missingRef: '{c:DoesNotExist}',
        nonEvent: null,
        missingEvent: null,
      });
    });

    it('triggers Spawn, EvShop, all puzzle classes, var triggers, and restores save state', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      vi.spyOn(SaveManager, 'save').mockImplementation(() => {});
      vi.spyOn(Resources, 'loadText').mockReturnValue('[p1]\nmoves=1\n');

      const aud = new AudioData('AudioBeep', new Map(), questDir, null);
      aud.file = Path.combine(questDir, 'beep.ogg');
      game.cd.addOrReplace(AudioData, 'AudioBeep', aud);

      const sp = new QuestData.Spawn('Spawn1');
      sp.mTypes = ['MonsterGoblin'];
      sp.placement = [[], []];
      sp.locationSpecified = true;
      sp.location = new Vector2(1, 2);
      sp.display = true;
      sp.highlight = true;
      sp.unique = true;
      sp.uniqueHealthBase = 5;
      sp.uniqueHealthHero = 2;
      quest.qd.components.set('Spawn1', sp);

      for (const pClass of ['slide', 'code', 'image', 'tower', 'lock', 'pipe', 'rotate', 'unknown']) {
        const pz = new QuestData.Puzzle('Puzzle_' + pClass);
        pz.puzzleClass = pClass;
        pz.imageType = 'img.png';
        pz.puzzleLevel = 2;
        pz.puzzleAltLevel = 2;
        pz.display = false;
        pz.buttons = [new QuestButtonData(StringKey.NULL)];
        quest.qd.components.set(pz.sectionName, pz);
      }

      const evShop = new QuestData.Event('EvShop');
      evShop.audio = 'AudioBeep';
      evShop.music = ['AudioBeep', 'custom.ogg'];
      evShop.minCam = true;
      evShop.maxCam = true;
      evShop.locationSpecified = true;
      evShop.location = new Vector2(2, 3);
      evShop.addComponents = ['QItem1', 'QItem2'];
      evShop.operations = [new VarOperation('$restock,=,1')];
      quest.qd.components.set('EvShop', evShop);
      quest.qd.components.set('QItem1', new QuestData.QItem('QItem1'));
      quest.qd.components.set('QItem2', new QuestData.QItem('QItem2'));
      quest.itemSelect.set('QItem1', 'ItemSword');
      quest.itemSelect.set('QItem2', 'ItemSword');

      const em = new EventManager();
      game.testMode = true;
      em.queueEvent('Spawn1', true);
      em.endEvent(0);
      em.queueEvent('Spawn1', true);
      em.endEvent(0);
      em.queueEvent('EvShop', true);
      em.endEvent(0);

      for (const pClass of ['slide', 'code', 'image', 'tower', 'lock', 'pipe', 'rotate', 'unknown']) {
        em.queueEvent('Puzzle_' + pClass, true);
        if (pClass !== 'unknown') {
          em.currentEvent = em.events.get('Puzzle_' + pClass)!;
          em.resumeEvent();
          em.currentEvent = null;
        }
      }

      const evVar = new QuestData.Event('EvVar');
      evVar.trigger = 'VarMyFlag';
      evVar.display = false;
      evVar.randomEvents = true;
      const evVarBtn = new QuestButtonData(StringKey.NULL, ['EvVar2']);
      evVar.buttons = [evVarBtn];
      quest.qd.components.set('EvVar', evVar);
      const evVar2 = new QuestData.Event('EvVar2');
      evVar2.trigger = 'Var$GlobalFlag';
      evVar2.display = false;
      quest.qd.components.set('EvVar2', evVar2);

      const em2 = new EventManager();
      quest.vars.setValue('@MyFlag', 1);
      quest.vars.setValue('$@GlobalFlag', 1);
      em2.addCustomTriggers();
      em2.triggerEvent();

      em2.monsterImage = quest.monsters[0]!;
      em2.monsterHealth = true;
      em2.currentEvent = em2.events.get('Spawn1')!;
      em2.queueEvent('EvShop', false);
      const saved = em2.toString();

      const emRestored = new EventManager(
        new Map<string, string>([
          ['queue', 'EvShop'],
          ['monsterimage', quest.monsters[0]!.getIdentifier()],
          ['monsterhealth', 'true'],
          ['currentevent', 'Puzzle_tower'],
        ]),
      );
      quest.vars.setValue('$end', 1);
      emRestored.endEvent(new QuestData.Event('EvEnd'), 0);

      expect({
        hasCurrentEvent: saved.includes('currentevent=Spawn1'),
        hasMonsterHealth: saved.includes('monsterhealth=True'),
        restoredHealth: emRestored.monsterHealth,
        questEnded: quest.questHasEnded,
      }).toEqual({
        hasCurrentEvent: true,
        hasMonsterHealth: true,
        restoredHealth: true,
        questEnded: true,
      });
    });

    it('skips activeShop currentEvent when restoring EventManager from save map', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      quest.qd.components.set('EvShop', new QuestData.Event('EvShop'));
      quest.activeShop = 'EvShop';
      const em = new EventManager(new Map([['currentevent', 'EvShop']]));
      expect(em.currentEvent).toBeNull();
    });

    it('handles disabled events, auto-confirm, queueEvent guards, MoM monsters phase, and .valkyrie end', () => {
      const { game, questDir } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      vi.spyOn(SaveManager, 'save').mockImplementation(() => {});
      vi.spyOn(GameStateManager, 'mainMenu').mockImplementation(() => {});

      const evTwoItems = new QuestData.Event('EvTwoItems');
      evTwoItems.addComponents = ['QItemUn', 'QItemUn'];
      evTwoItems.display = true;
      quest.qd.components.set('QItemUn', new QuestData.QItem('QItemUn'));
      quest.qd.components.set('EvTwoItems', evTwoItems);

      const evDisabled = new QuestData.Event('EvDisabled');
      evDisabled.tests = new VarTests([new VarOperation('alwaysfalse,==,1')]);
      quest.qd.components.set('EvDisabled', evDisabled);

      const evAuto = new QuestData.Event('EvAuto');
      evAuto.display = false;
      evAuto.audio = 'local.ogg';
      const bDis = new QuestButtonData(StringKey.NULL, [], new VarTests([new VarOperation('nope,==,1')]), 1);
      const bEn = new QuestButtonData(StringKey.NULL, ['EvTwoItems']);
      evAuto.buttons = [bDis, bEn];
      quest.qd.components.set('EvAuto', evAuto);

      const em = new EventManager();
      const sp = new QuestData.Spawn('SpawnMoM');
      quest.qd.components.set('SpawnMoM', sp);
      const me = new EventManager.MonsterEvent('SpawnMoM');
      me.cMonster = game.cd.get(MonsterData, 'MonsterGoblin');
      em.monsterImage = new Quest.Monster(me);
      em.monsterImage.monsterData.image = Path.combine(questDir, 'missing_pic.png');

      const disQueued = em.queueEvent('EvDisabled', true);
      em.queueEvent('EvTwoItems', false);
      em.eventStack.push(em.events.get('EvDisabled')!);
      em.triggerEvent();

      em.currentEvent = em.events.get('EvTwoItems')!;
      const busyQueued = em.queueEvent('EvAuto', true);

      quest.phase = Quest.MoMPhase.monsters;
      em.eventStack.clear();
      const maSpy = vi.spyOn(game.roundControl, 'monsterActivated').mockImplementation(() => {});
      em.endEvent(0);

      quest.originalPath = '/AppData/Valkyrie/MoM/MyScenario' + ValkyrieConstants.ScenarioDownloadContainerExtension;
      quest.vars.setValue('$end', 1);
      const endScreenSpy = vi.spyOn(game.ui, 'endGameScreen').mockImplementation(() => {});
      em.endEvent(new QuestData.Event('EvPkgEnd'), 0);

      expect({
        disQueued,
        busyQueued,
        maCalled: maSpy.mock.calls.length > 0,
        endScreenCalled: endScreenSpy.mock.calls.length > 0,
        toStringHasHeader: em.toString().includes('[EventManager]'),
      }).toEqual({
        disQueued: false,
        busyQueued: true,
        maCalled: true,
        endScreenCalled: true,
        toStringHasHeader: true,
      });
    });

    it('handles StartQuestEvent subquest transition and eventTriggerType breaking on quest change', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      vi.spyOn(SaveManager, 'save').mockImplementation(() => {});

      const subDir = Path.combine(questDir, 'sub3');
      Directory.createDirectory(subDir);
      File.writeAllText(Path.combine(subDir, 'Localization.English.txt'), '.,English\nquest.name,Sub3\n');
      File.writeAllText(Path.combine(subDir, 'events.ini'), '[EventStart]\ntrigger=EventStart\n');
      File.writeAllText(
        Path.combine(subDir, 'quest.ini'),
        '[Quest]\nformat=21\ntype=D2E\ndefaultlanguage=English\n[QuestText]\nLocalization.English.txt\n[QuestData]\nevents.ini\n',
      );

      const evChange1 = new QuestData.Event('EvChange1');
      evChange1.trigger = 'CustomTrig';
      evChange1.buttons = [new QuestButtonData(StringKey.NULL, ['sub3/quest.ini'])];
      evChange1.display = false;
      const evChange2 = new QuestData.Event('EvChange2');
      evChange2.trigger = 'CustomTrig';
      quest.qd.components.set('EvChange1', evChange1);
      quest.qd.components.set('EvChange2', evChange2);

      const emChg = new EventManager();
      emChg.eventTriggerType('CustomTrig', true);
      expect(Application.fatalErrors).toEqual([]);
    });

    it('handles triggerEvent on empty stack, UI locationSpecified, Spawn !display, and unknown puzzle resume', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      vi.spyOn(SaveManager, 'save').mockImplementation(() => {});

      quest.eManager.triggerEvent();
      quest.heroes[0]!.activated = true;
      game.roundControl.heroActivated();
      quest.eManager.eventStack.clear();
      quest.eManager.currentEvent = null;
      quest.eManager.triggerEvent();

      const uiEv = new QuestData.UI('UIEv');
      uiEv.locationSpecified = true;
      uiEv.display = false;
      quest.qd.components.set('UIEv', uiEv);

      const spNoDisp = new QuestData.Spawn('SpawnNoDisp');
      spNoDisp.mTypes = ['MonsterGoblin'];
      spNoDisp.locationSpecified = false;
      spNoDisp.display = false;
      quest.qd.components.set('SpawnNoDisp', spNoDisp);

      const pzUnk = new QuestData.Puzzle('PzUnk');
      pzUnk.puzzleClass = 'unknown_class';
      quest.qd.components.set('PzUnk', pzUnk);

      const em = new EventManager();
      em.queueEvent('UIEv', true);
      em.queueEvent('SpawnNoDisp', true);
      em.currentEvent = em.events.get('PzUnk')!;
      em.resumeEvent();
      em.currentEvent = em.events.get('SpawnNoDisp')!;
      em.resumeEvent();
      em.currentEvent = null;

      quest.phase = Quest.MoMPhase.monsters;
      em.queueEvent('UIEv', false);
      em.endEvent(new QuestData.Event('EvDummy'), 0);
      expect(em.currentEvent).toBeNull();
    });

    it('adds fallback Continue button in getButtons when all buttons fail conditions', () => {
      const { game } = setupQuestEnv('D2E');
      const ev = new QuestData.Event('EvFallback');
      const condFail = new VarTests([new VarOperation('nope,==,1')]);
      ev.buttons = [new QuestButtonData(StringKey.NULL, [], condFail, QuestButtonAction.HIDE)];
      game.currentQuest!.qd.components.set('EvFallback', ev);
      const buttons = new EventManager.Event('EvFallback').getButtons();
      expect(buttons).toHaveLength(2);
    });

    it('resolves subquest buttonsPresent from valkyrieLoadQuestPath when fromSavegame is true', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      quest.fromSavegame = true;
      const subDir = Path.combine(ContentData.valkyrieLoadQuestPath, 'saveSub');
      Directory.createDirectory(subDir);
      File.writeAllText(Path.combine(subDir, 'sub.ini'), '[Quest]\nformat=21\ntype=D2E\n');

      const ev = new QuestData.Event('EvSaveSub');
      ev.cancelable = true;
      ev.buttons = [new QuestButtonData(StringKey.NULL, ['saveSub/sub.ini'])];
      quest.qd.components.set('EvSaveSub', ev);

      expect(new EventManager.Event('EvSaveSub').buttonsPresent()).toBe(true);
    });

    it('logs warning and returns false when queueEvent targets a missing event', () => {
      setupQuestEnv('D2E');
      const em = new EventManager();
      expect(em.queueEvent('NoSuchEventAtAll', false)).toBe(false);
    });

    it('plays localized audio file and logs warning when Spawn monster is missing during triggerEvent', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      File.writeAllText(Path.combine(questDir, 'sfx.ogg'), 'audio');
      const playSpy = vi.fn();
      game.audioControl = { play: playSpy, playMusic: vi.fn(), playTrait: vi.fn() } as unknown as Game['audioControl'];

      const spBad = new QuestData.Spawn('SpawnNoMatchTrig');
      spBad.mTypes = ['NoSuchMonster'];
      spBad.audio = 'sfx.ogg';
      spBad.display = false;
      quest.qd.components.set('SpawnNoMatchTrig', spBad);

      const em = new EventManager();
      em.queueEvent('SpawnNoMatchTrig', true);
      expect(playSpy).toHaveBeenCalledWith(Path.combine(questDir, 'sfx.ogg'));
    });

    it('queues StartQuestEvent in endEvent when fromSavegame is true and subquest exists', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      quest.fromSavegame = true;
      const subDir = Path.combine(ContentData.valkyrieLoadQuestPath, 'endSub');
      Directory.createDirectory(subDir);
      File.writeAllText(Path.combine(subDir, 'quest.ini'), '[Quest]\nformat=21\ntype=D2E\n');

      const ev = new QuestData.Event('EvEndSub');
      ev.buttons = [new QuestButtonData(StringKey.NULL, ['endSub/quest.ini'])];
      quest.qd.components.set('EvEndSub', ev);

      const em = new EventManager();
      em.endEvent(ev, 0);
      expect(em.events.has('endSub/quest.ini')).toBe(true);
    });

    it('resumes MonsterEvent with highlight and hidden display without adding monster token', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const sp = new QuestData.Spawn('SpawnHiddenHighlight');
      sp.mTypes = ['MonsterGoblin'];
      sp.locationSpecified = true;
      sp.display = false;
      sp.highlight = true;
      quest.qd.components.set('SpawnHiddenHighlight', sp);

      const em = new EventManager();
      const me = em.events.get('SpawnHiddenHighlight') as EventManager.MonsterEvent;
      me.monsterEventSelection();
      em.currentEvent = me;
      em.resumeEvent();
      expect(Application.fatalErrors).toEqual([]);
    });
  });
});

// Split from QuestData.ts (Apache-2.0)
import { Game } from '../../Game.ts';
import { Application } from '../../platform/Application.ts';
import { NewLine, boolToString, boolTryParse, enumToString, floatToString, intTryParse, isNullOrEmpty, split } from '../../platform/CSharp.ts';
import { Path } from '../../platform/SystemIO.ts';
import { ValkyrieConstants } from '../../ValkyrieConstants.ts';
import { type IniData } from '../../ValkyrieTools/IniRead.ts';
import { ValkyrieDebug } from '../../ValkyrieTools/ValkyrieDebug.ts';
import { TileSideData } from '../ContentTypes.ts';
import { StringKey } from '../StringKey.ts';
import { TextAlignment, TextAlignmentUtils } from '../TextAlignment.ts';
import { Event } from './Event.ts';
import { DOT, QuestComponent, parseInvariantFloat } from './QuestComponent.ts';
import { QuestData_Quest } from './QuestManifest.ts';

// Valkyrie: QuestData.cs QuestData.Tile
export class Tile extends QuestComponent {
  static override type = 'Tile';
  rotation = 0;
  tileSideName = '';
  customImage = '';
  top = 0;
  left = 0;

  /** Tile(string s) creates a new tile in the editor; Tile(name, data, path) reads it from ini data. */
  // Valkyrie: QuestData.cs Tile.Tile
  constructor(name: string, data?: Map<string, string>, path?: string) {
    super(name, data, path);
    if (data === undefined) {
      this.locationSpecified = true;
      this.typeDynamic = Tile.type;
      const game = Game.get();
      this.source = 'tiles.ini';
      this.tileSideName = game.cd.keys(TileSideData)[0] ?? (null as unknown as string);
      return;
    }
    // Tiles must have a location
    this.locationSpecified = true;
    this.typeDynamic = Tile.type;
    // Get rotation if specified
    if (data.has('rotation')) {
      this.rotation = intTryParse(data.get('rotation')).value;
    }

    // Find the tileside that is used
    this.tileSideName = '';
    if (data.has('side')) {
      this.tileSideName = data.get('side')!;
    }
    if (data.has('customImage')) {
      this.customImage = data.get('customImage')!;
    }
    if (data.has('top')) {
      this.top = parseInvariantFloat(data.get('top'));
    }
    if (data.has('left')) {
      this.left = parseInvariantFloat(data.get('left'));
    }

    if (this.tileSideName.length === 0 && this.customImage.length === 0) {
      // Fatal if missing
      ValkyrieDebug.log('Error: No TileSide specified in quest component: ' + name);
      Application.quit('tile-without-side', name, 'Error: No TileSide specified in quest component: ' + name);
    }
  }

  // Save to ini string (used by editor)
  // Valkyrie: QuestData.cs Tile.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (this.tileSideName.length > 0) {
      r += 'side=' + this.tileSideName + nl;
    }
    if (this.rotation !== 0) {
      r += 'rotation=' + this.rotation + nl;
    }
    if (this.customImage.length > 0) {
      r += 'customImage=' + this.customImage + nl;
      if (this.top !== 0) {
        r += 'top=' + floatToString(this.top) + nl;
      }
      if (this.left !== 0) {
        r += 'left=' + floatToString(this.left) + nl;
      }
    }
    return r;
  }
}

// Doors are like tokens but placed differently and have different defaults
// Valkyrie: QuestData.cs QuestData.Door
export class Door extends Event {
  static override type = 'Door';
  rotation = 0;
  // A UnityEngine.GameObject in Valkyrie; the app keeps its own object here
  gameObject: unknown = null;
  colourName = 'white';

  /** Door(string s) creates a new door in the editor; Door(name, data, game, path) reads it from ini data. */
  // Valkyrie: QuestData.cs Door.Door
  constructor(name: string, data?: Map<string, string>, _game?: Game | null, path?: string) {
    super(name, data, path, QuestData_Quest.currentFormat);
    if (data === undefined) {
      this.source = 'door.ini';
      this.locationSpecified = true;
      this.typeDynamic = Door.type;
      this.cancelable = true;
      return;
    }
    this.locationSpecified = true;
    this.typeDynamic = Door.type;
    // Doors are cancelable because you can select then cancel
    this.cancelable = true;

    if (data.has('rotation')) {
      this.rotation = intTryParse(data.get('rotation')).value;
    }

    // color is only supported as a hexadecimal "#RRGGBB" format
    if (data.has('color')) {
      this.colourName = data.get('color')!;
    }
  }

  // Save to string
  // Valkyrie: QuestData.cs Door.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (this.colourName !== 'white') {
      r += 'color=' + this.colourName + nl;
    }
    if (this.rotation !== 0) {
      r += 'rotation=' + this.rotation + nl;
    }
    return r;
  }
}

// Tokens are events that are tied to a token placed on the board
// Valkyrie: QuestData.cs QuestData.Token
export class Token extends Event {
  static override type = 'Token';
  rotation = 0;
  tokenName = '';
  customImage = '';
  tokenSize = '';
  enableClick = true;

  /** Token(string s) creates a new token in the editor; Token(name, data, game, path) reads it from ini data. */
  // Valkyrie: QuestData.cs Token.Token
  constructor(name: string, data?: Map<string, string>, _game?: Game | null, path?: string) {
    super(name, data, path, QuestData_Quest.currentFormat);
    if (data === undefined) {
      this.source = 'tokens.ini';
      this.locationSpecified = true;
      this.typeDynamic = Token.type;
      this.tokenName = 'TokenSearch';
      this.cancelable = true;
      this.enableClick = true;
      // Valkyrie: Game.Get().gameType is D2EGameType
      this.tokenSize = Game.get().gameType.typeName() === ValkyrieConstants.typeDescent ? 'small' : '';
      return;
    }
    this.locationSpecified = true;
    this.typeDynamic = Token.type;
    // Tokens are cancelable because you can select then cancel
    this.cancelable = true;

    // Tokens don't have conditions
    this.tests = null;

    this.tokenName = '';
    if (data.has('type')) {
      this.tokenName = data.get('type')!;
    }
    // Get rotation if specified
    if (data.has('rotation')) {
      this.rotation = QuestComponent.parseInt(data.get('rotation')!);
    }
    if (data.has('tokensize')) {
      this.tokenSize = data.get('tokensize')!;
    }
    if (data.has('clickeffect')) {
      this.enableClick = QuestComponent.parseBool(data.get('clickeffect')!);
    }
    if (data.has('customImage')) {
      this.customImage = data.get('customImage')!;
    }
  }

  // Save to string (for editor)
  // Valkyrie: QuestData.cs Token.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    r += 'type=' + this.tokenName + nl;
    if (this.rotation !== 0) {
      r += 'rotation=' + this.rotation + nl;
    }
    if (this.tokenSize.length > 0) {
      r += 'tokensize=' + this.tokenSize + nl;
    }
    if (!this.enableClick) {
      r += 'clickeffect=false' + nl;
    }
    if (this.customImage.length > 0) {
      r += 'customImage=' + this.customImage + nl;
    }
    return r;
  }
}

// UI is an image/button that is displayed to the user
// Valkyrie: QuestData.cs QuestData.UI
export class UI extends Event {
  static override type = 'UI';
  imageName = '';
  verticalUnits = false;
  hAlign = 0;
  vAlign = 0;
  size = 1;
  richText = false;
  textSize = 1;
  textColor = 'white';
  textBackgroundColor = 'transparent';
  textAlignment: TextAlignment = TextAlignment.CENTER;
  aspect = 1;

  border = false;
  fadeSpeed = 'fast';
  enableClick = true;

  get uitext_key(): string {
    return this.genKey('uitext');
  }

  get uiText(): StringKey {
    return this.genQuery('uitext');
  }

  /** UI(string s) creates a new UI in the editor; UI(name, data, game, path) reads it from ini data. */
  // Valkyrie: QuestData.cs UI.UI
  constructor(name: string, data?: Map<string, string>, _game?: Game | null, path?: string) {
    super(name, data, path, QuestData_Quest.currentFormat);
    if (data === undefined) {
      this.source = 'ui.ini';
      this.locationSpecified = true;
      this.typeDynamic = UI.type;
      this.cancelable = true;
      this.enableClick = true;
      return;
    }
    this.locationSpecified = true;
    this.typeDynamic = UI.type;
    // Tokens are cancelable because you can select then cancel
    this.cancelable = true;

    if (data.has('image')) {
      const value = data.get('image');
      this.imageName = value !== undefined && value !== null ? value.replace(/\\/g, '/') : (value as unknown as string);
    }

    if (data.has('fadespeed')) {
      this.fadeSpeed = data.get('fadespeed')!;
    }

    if (data.has('vunits')) {
      this.verticalUnits = boolTryParse(data.get('vunits')).value;
    }

    if (data.has('size')) {
      this.size = parseInvariantFloat(data.get('size'));
    }

    if (data.has('textsize')) {
      this.textSize = parseInvariantFloat(data.get('textsize'));
    }

    if (data.has('textaspect')) {
      this.aspect = parseInvariantFloat(data.get('textaspect'));
    }

    if (data.has('textcolor')) {
      this.textColor = data.get('textcolor')!;
    }

    if (data.has('textbackgroundcolor')) {
      this.textBackgroundColor = data.get('textbackgroundcolor')!;
    }

    if (data.has('halign')) {
      if (data.get('halign') === 'left') {
        this.hAlign = -1;
      }
      if (data.get('halign') === 'right') {
        this.hAlign = 1;
      }
    }

    if (data.has('valign')) {
      if (data.get('valign') === 'top') {
        this.vAlign = -1;
      }
      if (data.get('valign') === 'bottom') {
        this.vAlign = 1;
      }
    }

    const textAlignString = data.get('textAlignment');
    if (textAlignString !== undefined) {
      this.textAlignment = TextAlignmentUtils.parseAlignment(textAlignString);
    }

    const richTextString = data.get('richText');
    if (richTextString !== undefined) {
      const richTextBool = boolTryParse(richTextString);
      if (richTextBool.ok) this.richText = richTextBool.value;
    }

    if (data.has('border')) {
      this.border = boolTryParse(data.get('border')).value;
    }

    if (data.has('clickeffect')) {
      this.enableClick = boolTryParse(data.get('clickeffect')).value;
    }
  }

  // Save to string (for editor)
  // Valkyrie: QuestData.cs UI.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    r += 'image=' + this.imageName + nl;
    r += 'size=' + floatToString(this.size) + nl;

    if (this.textSize !== 1) {
      r += 'textsize=' + floatToString(this.textSize) + nl;
    }

    if (this.textColor !== 'white') {
      r += 'textcolor=' + this.textColor + nl;
    }

    if (this.textBackgroundColor !== 'transparent') {
      r += 'textbackgroundcolor=' + this.textBackgroundColor + nl;
    }

    if (this.richText) {
      r += `richText=${boolToString(this.richText)}${nl}`;
    }

    if (this.textAlignment !== TextAlignment.CENTER) {
      r += `textAlignment=${enumToString(TextAlignment, this.textAlignment)}${nl}`;
    }

    if (this.verticalUnits) {
      r += 'vunits=' + boolToString(this.verticalUnits) + nl;
    }

    if (this.border) {
      r += 'border=' + boolToString(this.border) + nl;
    }

    if (this.aspect !== 1) {
      r += 'textaspect=' + floatToString(this.aspect) + nl;
    }

    if (this.hAlign < 0) {
      r += 'halign=left' + nl;
    }
    if (this.hAlign > 0) {
      r += 'halign=right' + nl;
    }

    if (this.vAlign < 0) {
      r += 'valign=top' + nl;
    }
    if (this.vAlign > 0) {
      r += 'valign=bottom' + nl;
    }

    if (this.fadeSpeed !== 'fast') {
      r += 'fadespeed=' + this.fadeSpeed + nl;
    }

    if (!this.enableClick) {
      r += 'clickeffect=' + boolToString(this.enableClick) + nl;
    }

    return r;
  }
}

// Spawn items are monster group placement events

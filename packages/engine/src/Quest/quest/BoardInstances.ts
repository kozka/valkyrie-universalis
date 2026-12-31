// Split from Quest.ts (Apache-2.0)
import { ContentData } from '../../Content/ContentData.ts';
import { ImageData, MonsterData, TileSideData, TokenData } from '../../Content/ContentTypes.ts';
import { QuestData } from '../../Content/QuestData.ts';
import { Game } from '../../Game.ts';
import { Application } from '../../platform/Application.ts';
import { Color } from '../../platform/Color.ts';
import { boolToString, floatToString, floatTryParse, replace } from '../../platform/CSharp.ts';
import { GameObject } from '../../platform/GameObject.ts';
import { Path } from '../../platform/SystemIO.ts';
import type { Texture2D } from '../../platform/Texture2D.ts';
import { Vector2 } from '../../platform/Vector2.ts';
import { Vector3 } from '../../platform/Vector3.ts';
import { ColorUtil } from '../../UI/ColorUtil.ts';
import { ValkyrieDebug } from '../../ValkyrieTools/ValkyrieDebug.ts';
import { BoardComponent } from '../BoardComponent.ts';
import { EventManager } from '../EventManager.ts';
import { LogEntry } from '../LogEntry.ts';
import { findLocalisedMultimediaFile } from './multimediaFile.ts';

// Class for Tile components (use TileSide content data)
// Valkyrie: Quest.cs Quest.Tile
export class Tile extends BoardComponent {
  // This is the quest information
  qTile: QuestData.Tile;

  // This is the component information
  cTile: TileSideData = null as unknown as TileSideData;

  // Construct with data from the quest, pass Game for speed
  constructor(questTile: QuestData.Tile, gameObject: Game) {
    super(gameObject);
    this.qTile = questTile;
    const game = this.game;

    let newTex: Texture2D | null;
    if (this.qTile.customImage.length > 0) {
      const imageData = game.cd.tryGet(ImageData, this.qTile.customImage);
      if (imageData !== undefined) {
        const texPos = new Vector2(imageData.x, imageData.y);
        const texSize = new Vector2(imageData.width, imageData.height);
        newTex = ContentData.fileToTexture(imageData.image, texPos, texSize);
      } else {
        const questDir = Path.getDirectoryName(game.currentQuest!.qd.questPath)!;
        const path = findLocalisedMultimediaFile(this.qTile.customImage, questDir);
        newTex = ContentData.fileToTexture(path);
      }

      // If we have a custom image, we create a dummy TileSideData to steer rendering
      const dict = new Map<string, string>();
      if (this.qTile.top === 0 && this.qTile.left === 0) {
        // Default to center if not set
        dict.set('top', floatToString(Math.fround(newTex!.height / 2)));
        dict.set('left', floatToString(Math.fround(newTex!.width / 2)));
      } else {
        // Use values from editor
        dict.set('top', floatToString(this.qTile.top));
        dict.set('left', floatToString(this.qTile.left));
      }
      this.cTile = new TileSideData(this.qTile.customImage, dict, '');
    } else {
      // Search for tile in content
      let cTile = game.cd.tryGet(TileSideData, this.qTile.tileSideName);
      if (cTile === undefined) {
        cTile = game.cd.tryGet(TileSideData, 'TileSide' + this.qTile.tileSideName);
      }

      if (cTile === undefined && Tile.blankMissingTiles) {
        this.placeBlank();
        return;
      }

      if (cTile === undefined) {
        // Fatal if not found
        const message = "Error: Failed to locate TileSide: '" + this.qTile.tileSideName + "' in quest component: '" + this.qTile.sectionName + "'";
        ValkyrieDebug.log(message);
        Application.quit('tileside-missing', this.qTile.sectionName, message);
        return;
      }
      this.cTile = cTile;

      // Attempt to load image
      newTex = ContentData.fileToTexture(this.cTile.image);
    }

    if (newTex === null && Tile.blankMissingTiles) {
      this.placeBlank();
      return;
    }

    if (newTex === null) {
      // Fatal if missing
      const message = "Error: cannot open image file for TileSide: '" + this.cTile.image + "' named: '" + this.qTile.tileSideName + "'";
      ValkyrieDebug.log(message);
      Application.quit('tile-image-unreadable', this.qTile.sectionName, message);
      return;
    }

    // Create a unity object for the tile
    this.unityObject = new GameObject('Object' + this.qTile.sectionName);
    this.unityObject.tag = Game.BOARD;

    // Add image to object
    this.image = this.unityObject.addImage();
    // Set image sprite
    this.image.sprite = newTex;
    // Move to get the top left square corner at 0,0
    const vPPS = this.cTile.pxPerSquare;
    let hPPS = vPPS;
    // manual aspect control
    // We need this for the 3x2 MoM tiles because they don't have square pixels!!
    if (this.cTile.aspect !== 0) {
      hPPS = Math.fround(Math.fround(Math.fround(vPPS * newTex.width) / newTex.height) / this.cTile.aspect);
    }

    // Perform alignment move (newTex.width / 2 is an integer division in C#)
    this.unityObject.transform.translate(Math.fround(Math.fround(Math.trunc(newTex.width / 2) - this.cTile.left) / hPPS), 0);
    this.unityObject.transform.translate(0, -Math.fround(Math.fround(Math.trunc(newTex.height / 2) - this.cTile.top) / vPPS));
    // Move to get the middle of the top left square at 0,0
    // We don't do this for MoM because it spaces differently
    if (game.gameType.tileOnGrid()) {
      this.unityObject.transform.translate(-0.5, 0.5);
    }

    // Set the size to the image size
    this.image.sizeDelta = new Vector2(newTex.width / hPPS, newTex.height / vPPS);

    // Rotate around 0,0 rotation amount
    this.unityObject.transform.rotateAround(new Vector3(), this.qTile.rotation);
    // Move tile into target location (Space.World is needed because tile has been rotated)
    this.unityObject.transform.translate(this.qTile.location.x, this.qTile.location.y);
    this.image.color = new Color(1, 1, 1, 0);
    game.ui.boardCanvasAdd(this.unityObject);

    if (!Game.get().currentQuest!.firstTileDisplayed) {
      Game.get().currentQuest!.firstTileDisplayed = true;

      // We wait for the first tile displayed on MoM to display the 'NextStage' button bar
      // Don't do anything if quest is being loaded and stageUI does not exist yet
      if (game.gameType.typeName() === 'MoM' && game.stageUI !== null) {
        game.stageUI.update();
      }
    }
  }

  /**
   * Not in Valkyrie, which closes: when the player asks for it (Options, advanced; Valkyrie issue 1513), a tile whose
   * TileSide or picture is missing is a blank square of three by three, at the tile's place, and the game goes on.
   */
  static blankMissingTiles = false;

  private placeBlank(): void {
    const game = this.game;
    ValkyrieDebug.log("Warning: drawing a blank tile for missing TileSide: '" + this.qTile.tileSideName + "' in quest component: '" + this.qTile.sectionName + "'");
    this.cTile ??= new TileSideData(this.qTile.tileSideName, new Map(), '');
    this.unityObject = new GameObject('Object' + this.qTile.sectionName);
    this.unityObject.tag = Game.BOARD;
    this.image = this.unityObject.addImage();
    this.image.sizeDelta = new Vector2(3, 3);
    this.unityObject.transform.translate(1, -1);
    this.unityObject.transform.rotateAround(new Vector3(), this.qTile.rotation);
    this.unityObject.transform.translate(this.qTile.location.x, this.qTile.location.y);
    this.image.color = new Color(1, 1, 1, 0);
    game.ui.boardCanvasAdd(this.unityObject);
  }

  // Remove this tile
  // Valkyrie: Quest.cs Tile.Remove
  override remove(): void {
    destroy(this);
  }

  // Tiles are not interactive, no event
  // Valkyrie: Quest.cs Tile.GetEvent
  override getEvent(): QuestData.Event | null {
    return null;
  }
}

// Tokens are events that are tied to a token placed on the board
// Valkyrie: Quest.cs Quest.Token
export class Token extends BoardComponent {
  // Quest info on the token
  qToken: QuestData.Token;

  // Construct with quest info and reference to Game
  constructor(questToken: QuestData.Token, gameObject: Game) {
    super(gameObject);
    this.qToken = questToken;
    const game = this.game;

    let tokenName = this.qToken.tokenName;
    let newTex: Texture2D | null = null;
    let PPS = 0;

    // Check that token exists
    if (this.qToken.customImage.length > 0) {
      const imageData = game.cd.tryGet(ImageData, this.qToken.customImage);
      if (imageData !== undefined) {
        const texPos = new Vector2(imageData.x, imageData.y);
        const texSize = new Vector2(imageData.width, imageData.height);
        newTex = ContentData.fileToTexture(imageData.image, texPos, texSize);
      } else {
        const questDir = Path.getDirectoryName(game.currentQuest!.qd.questPath)!;
        const path = findLocalisedMultimediaFile(this.qToken.customImage, questDir);
        newTex = ContentData.fileToTexture(path);
      }
    } else if (game.cd.containsKey(TokenData, tokenName)) {
      // Get texture for token
      const tokenData = game.cd.get(TokenData, tokenName);
      const texPos = new Vector2(tokenData.x, tokenData.y);
      const texSize = new Vector2(tokenData.width, tokenData.height);
      newTex = ContentData.fileToTexture(tokenData.image, texPos, texSize);
      PPS = tokenData.pxPerSquare;
    } else if (game.cd.containsKey(MonsterData, tokenName)) {
      const monsterData = game.cd.get(MonsterData, tokenName);
      newTex = ContentData.fileToTexture(monsterData.image);
    }

    if (newTex === null) {
      game.currentQuest!.log.add(new LogEntry('Warning: Quest component ' + this.qToken.sectionName + ' is using missing token type: ' + tokenName, true));
      // Catch for older quests with different types (0.4.0 or older)
      if (game.cd.containsKey(TokenData, 'TokenSearch')) {
        tokenName = 'TokenSearch';
        const tokenData = game.cd.get(TokenData, tokenName);
        const texPos = new Vector2(tokenData.x, tokenData.y);
        const texSize = new Vector2(tokenData.width, tokenData.height);
        newTex = ContentData.fileToTexture(tokenData.image, texPos, texSize);
        PPS = tokenData.pxPerSquare;
      }
    }

    if (newTex === null) {
      ValkyrieDebug.log('Error: Token ' + tokenName + ' does not have a valid picture');
      return;
    }

    // Create object
    this.unityObject = new GameObject('Object' + this.qToken.sectionName);
    this.unityObject.tag = Game.BOARD;

    // Create the image
    this.image = this.unityObject.addImage();
    this.image.color = new Color(1, 1, 1, 0);
    this.image.sprite = newTex;

    const tokenSize = this.qToken.tokenSize;
    if (PPS === 0) {
      if (this.qToken.customImage.length > 0 && (tokenSize === 'Original' || tokenSize.length === 0)) {
        PPS = game.gameType.tilePixelPerSquare();
      }

      if (PPS === 0) {
        PPS = newTex.width;
      }
    }

    // Set the size to the image size
    if (tokenSize === 'small') {
      this.image.sizeDelta = new Vector2(0.95, 0.95);
    } else if (tokenSize === 'medium') {
      this.image.sizeDelta = new Vector2(1.95, 0.95);
    } else if (tokenSize === 'huge') {
      this.image.sizeDelta = new Vector2(1.95, 1.95);
    } else if (tokenSize === 'massive') {
      this.image.sizeDelta = new Vector2(2.95, 1.95);
    } else {
      const size = floatTryParse(tokenSize);
      if (tokenSize === 'Original' || tokenSize.length === 0) {
        // Use native token PPS or image width if token doesn't specify PPS
        if (PPS > 0) {
          this.image.sizeDelta = new Vector2(newTex.width / PPS, newTex.height / PPS);
        }
      } else if (size.ok) {
        this.image.sizeDelta = new Vector2(size.value * 0.95, size.value * 0.95);
      } else {
        // Fallback for valid tokenSize string that failed to parse (should not happen)
        this.image.sizeDelta = new Vector2(0.95, 0.95);
      }
    }
    // Rotate around 0,0 rotation amount
    this.unityObject.transform.rotateAround(new Vector3(), this.qToken.rotation);

    // Move to square
    // Align top left for larger predefined and numeric sizes
    if (tokenSize.length > 0 && tokenSize !== 'Original' && tokenSize !== 'small') {
      let width = 1;
      let height = 1;

      const size = floatTryParse(tokenSize);
      if (tokenSize === 'medium') width = 2;
      else if (tokenSize === 'huge') {
        width = 2;
        height = 2;
      } else if (tokenSize === 'massive') {
        width = 3;
        height = 2;
      } else if (size.ok) {
        width = size.value;
        height = size.value;
      }

      if (width !== 1 || height !== 1) {
        this.unityObject.transform.translate(Math.fround((width - 1) / 2), 0);
        this.unityObject.transform.translate(0, -Math.fround((height - 1) / 2));
      }
    } else if (this.qToken.customImage.length > 0 && (tokenSize.length === 0 || tokenSize === 'Original')) {
      let width = 1;
      let height = 1;
      if (PPS === 0) PPS = game.gameType.tilePixelPerSquare();
      if (PPS > 0) {
        width = Math.fround(newTex.width / PPS);
        height = Math.fround(newTex.height / PPS);
      }

      if (width !== 1 || height !== 1) {
        this.unityObject.transform.translate(Math.fround((width - 1) / 2), 0);
        this.unityObject.transform.translate(0, -Math.fround((height - 1) / 2));
      }
    }

    // Move to target location
    this.unityObject.transform.translate(this.qToken.location.x, this.qToken.location.y);
    game.ui.tokenCanvasAdd(this.unityObject);

    game.tokenBoard.add(this);
  }

  // Tokens have an associated event to start on press
  // Valkyrie: Quest.cs Token.GetEvent
  override getEvent(): QuestData.Event | null {
    return this.qToken;
  }

  // Clean up
  // Valkyrie: Quest.cs Token.Remove
  override remove(): void {
    destroy(this);
  }
}

// Tokens are events that are tied to a token placed on the board
// Valkyrie: Quest.cs Quest.UI
export class UI extends BoardComponent {
  // Quest info on the token
  qUI: QuestData.UI;

  /** The text the element shows when it has no image (its Text or TextMeshProUGUI), and its colour. */
  uiText: string | null = null;
  textColor: Color | null = null;
  /** The background colour of the text (uiTextBG); only its alpha follows the fading. */
  textBackground: Color | null = null;
  /** Width over height, for the layout the app works out from qUI. */
  aspect = 1;

  // Construct with quest info and reference to Game
  constructor(questUI: QuestData.UI, gameObject: Game) {
    super(gameObject);
    this.qUI = questUI;
    const game = this.game;
    if (this.qUI.fadeSpeed === 'instant') this.fadeSpeed = 100;
    else if (this.qUI.fadeSpeed === 'slow') this.fadeSpeed = 0.5;
    else this.fadeSpeed = 1;

    let newTex: Texture2D | null = null;
    if (this.qUI.imageName.length > 0) {
      const imageData = game.cd.tryGet(ImageData, this.qUI.imageName);
      if (imageData !== undefined) {
        const texPos = new Vector2(imageData.x, imageData.y);
        const texSize = new Vector2(imageData.width, imageData.height);
        newTex = ContentData.fileToTexture(imageData.image, texPos, texSize);
      } else {
        newTex = ContentData.fileToTexture(
          findLocalisedMultimediaFile(this.qUI.imageName, Path.getDirectoryName(game.currentQuest!.qd.questPath)!),
        );
      }
    }

    // Create object
    this.unityObject = new GameObject('Object' + this.qUI.sectionName);
    this.unityObject.tag = Game.BOARD;

    let aspect = 1;

    if (this.qUI.imageName.length === 0) {
      this.textBackground = ColorUtil.colorFromName(this.qUI.textBackgroundColor);
      this.uiText = this.getText();
      this.setColorName(this.qUI.textColor);
      aspect = this.qUI.aspect;
    } else {
      // Not in Valkyrie (16 October 2026): a missing picture threw on its size and stopped the rest of the add= list; the
      // element is kept but not drawn
      if (newTex === null) {
        ValkyrieDebug.log('Warning: Missing UI image, not drawn: ' + this.qUI.imageName + ' in ' + this.qUI.sectionName);
        return;
      }
      // Create the image
      this.image = this.unityObject.addImage();
      this.image.color = new Color(1, 1, 1, this.qUI.fadeSpeed === 'instant' ? 1 : 0);
      this.image.sprite = newTex!;
      aspect = Math.fround(newTex!.width / newTex!.height);
    }
    this.aspect = aspect;

    game.ui.questUICanvasAdd(this);

    game.tokenBoard.add(this);
  }

  // Tokens have an associated event to start on press
  // Valkyrie: Quest.cs UI.GetEvent
  override getEvent(): QuestData.Event | null {
    return this.qUI;
  }

  // Valkyrie: Quest.cs UI.SetColor
  override setColor(c: Color): void {
    if (this.image !== null) this.image.color = c;
    if (this.uiText !== null) {
      this.textColor = c;
    }

    // Text BG has its own color, only alpha is changing
    if (this.textBackground !== null && this.qUI.textBackgroundColor !== 'transparent') {
      this.textBackground = new Color(this.textBackground.r, this.textBackground.g, this.textBackground.b, c.a);
    }
  }

  // Valkyrie: Quest.cs UI.GetColor
  override getColor(): Color {
    if (this.image !== null) return this.image.color;
    if (this.textColor !== null) return this.textColor;
    return Color.clear;
  }

  // Set visible can control the transparency level of the component
  // Valkyrie: Quest.cs UI.SetVisible
  override setVisible(alpha: number): void {
    this.targetAlpha = alpha;
    // Hide in editor
    if (this.targetAlpha < 0.5) {
      this.targetAlpha = 0;
    }
  }

  // Get the text to display on the UI
  // Valkyrie: Quest.cs UI.GetText
  getText(): string {
    let text = this.qUI.uiText.translate(true);

    // Find and replace {q:element with the name of the
    // element
    text = EventManager.Event.replaceComponentText(text);

    // Fix new lines and replace symbol text with special characters
    return replace(EventManager.outputSymbolReplace(text), '\\n', '\n');
  }

  // Clean up
  // Valkyrie: Quest.cs UI.Remove
  override remove(): void {
    destroy(this);
  }
}

// Doors are like tokens but placed differently and have different defaults
// Note that MoM Explore tokens are tokens and do not use this
// Valkyrie: Quest.cs Quest.Door
export class Door extends BoardComponent {
  qDoor: QuestData.Door;

  // Constuct with quest data and reference to Game
  constructor(questDoor: QuestData.Door, gameObject: Game) {
    super(gameObject);
    this.qDoor = questDoor;
    const game = this.game;

    // Create object
    this.unityObject = new GameObject('Object' + this.qDoor.sectionName);
    this.unityObject.tag = Game.BOARD;

    // Create the image: Valkyrie's own door picture (Resources.Load("sprites/door"))
    this.image = this.unityObject.addImage();
    this.image.resource = 'sprites/door';
    this.image.sizeDelta = new Vector2(0.4, 1.6);
    // Rotate as required
    this.unityObject.transform.rotateAround(new Vector3(), this.qDoor.rotation);
    // Move to square
    this.unityObject.transform.translate(-0.5, 0.5);
    this.unityObject.transform.translate(this.qDoor.location.x, this.qDoor.location.y);

    // Set the texture colour from quest data
    this.setColorName(this.qDoor.colourName);

    this.image.color = new Color(this.image.color.r, this.image.color.g, this.image.color.b, 0);
    game.ui.tokenCanvasAdd(this.unityObject);

    game.tokenBoard.add(this);
  }

  // Clean up
  // Valkyrie: Quest.cs Door.Remove
  override remove(): void {
    destroy(this);
  }

  // Doors have events that start when pressed
  // Valkyrie: Quest.cs Door.GetEvent
  override getEvent(): QuestData.Event | null {
    return this.qDoor;
  }
}

// Object.Destroy(unityObject)
export function destroy(component: BoardComponent): void {
  if (component.unityObject !== null) component.game.ui.destroyObject(component.unityObject);
  component.unityObject = null;
}

// Class for holding current hero status

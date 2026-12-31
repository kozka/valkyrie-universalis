// Split from QuestData.ts (Apache-2.0)
import {
  NewLine,
  boolToString,
  boolTryParse,
  floatToString,
  floatTryParse,
  intTryParse,
  isNullOrEmpty,
  split,
} from '../../platform/CSharp.ts';
import { Vector2 } from '../../platform/Vector2.ts';
import { VarOperation, VarTests, VarTestsLogicalOperator } from '../../Quest/VarTests.ts';
import { ValkyrieDebug } from '../../ValkyrieTools/ValkyrieDebug.ts';
import type { ITestable } from '../ITestable.ts';
import { LocalizationRead } from '../LocalizationRead.ts';
import { StringKey } from '../StringKey.ts';

export const DOT = '.';

/** float.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out x): the value, 0 on failure. */
export function parseInvariantFloat(s: string | undefined): number {
  return floatTryParse(s).value;
}

export function joinWithSpaces(values: readonly string[]): string {
  let r = '';
  for (const s of values) r += s + ' ';
  return r.trimEnd();
}

// Valkyrie: QuestData.cs QuestData.QuestComponent
export class QuestComponent implements ITestable {
  // Source file
  source = '';
  // location on the board in squares
  location: Vector2 = Vector2.zero;
  // Has a location been speficied?
  locationSpecified = false;
  // type for sub classes
  static type = '';
  typeDynamic = '';
  // name of section in ini file
  sectionName: string;
  // image for display (a UnityEngine.UI.Image in Valkyrie; the app keeps its own object here)
  image: unknown = null;
  // comment for developers
  comment = '';
  // Var tests and operations if required
  tests: VarTests | null = null;
  operations: VarOperation[] = null as unknown as VarOperation[];

  // Valkyrie: QuestData.cs QuestComponent.genKey
  genKey(element: string): string {
    return this.sectionName + DOT + element;
  }

  // Valkyrie: QuestData.cs QuestComponent.genQuery
  genQuery(element: string): StringKey {
    return new StringKey('qst', this.sectionName + DOT + element);
  }

  /** QuestComponent(string nameIn) creates a new component in the editor; with data it is read from ini data. */
  // Valkyrie: QuestData.cs QuestComponent.QuestComponent
  constructor(nameIn: string, data?: Map<string, string>, sourceIn?: string, format = -1) {
    this.typeDynamic = QuestComponent.type;
    this.sectionName = nameIn;
    if (data === undefined) {
      this.location = Vector2.zero;
      return;
    }
    this.source = sourceIn as string;

    // Default to 0, 0 unless specified
    this.location = new Vector2(0, 0);
    this.locationSpecified = false;
    if (data.has('xposition')) {
      this.locationSpecified = true;
      this.location.x = parseInvariantFloat(data.get('xposition'));
    }

    if (data.has('yposition')) {
      this.locationSpecified = true;
      this.location.y = parseInvariantFloat(data.get('yposition'));
    }
    if (data.has('comment')) {
      this.comment = data.get('comment')!;
    }

    this.operations = [];
    if (data.has('operations')) {
      for (const s of split(data.get('operations')!, [' '], undefined, true)) {
        this.operations.push(new VarOperation(s));
      }
    }

    // Backwards support for format < 8
    if (format <= 8 && this.sectionName.startsWith('EventEnd')) {
      this.operations.push(new VarOperation('$end,=,1'));
    }

    this.tests = new VarTests();
    if (data.has('vartests')) {
      //todo load save
      for (const s of split(data.get('vartests')!, [' '], undefined, true)) {
        this.tests.add(s);
      }
    }
    // Backwards support for conditions
    else if (data.has('conditions')) {
      let i = 0;
      for (const s of split(data.get('conditions')!, [' '], undefined, true)) {
        if (i > 0) this.tests.add(new VarTestsLogicalOperator('AND'));
        this.tests.add(new VarOperation(s));
        i++;
      }
    }
  }

  // Helper function to remove an element form an array
  // Valkyrie: QuestData.cs QuestComponent.RemoveFromArray
  static removeFromArray(array: readonly string[], element: string): string[] {
    return array.filter((s) => s !== element);
  }

  // Used to rename components
  // Valkyrie: QuestData.cs QuestComponent.ChangeReference
  changeReference(_oldName: string, _newName: string): void {}

  // Used to delete components
  // Valkyrie: QuestData.cs QuestComponent.RemoveReference
  removeReference(refName: string): void {
    // Rename to "" is taken to be delete
    this.changeReference(refName, '');
  }

  // Helper for parsing floats with logging
  // Valkyrie: QuestData.cs QuestComponent.ParseFloat
  static parseFloat(s: string): number {
    const result = floatTryParse(s);
    if (result.ok) return result.value;
    if (!isNullOrEmpty(s)) {
      ValkyrieDebug.log('Warning: Failed to parse float: ' + s);
    }
    return 0;
  }

  // Helper for parsing ints with logging
  // Valkyrie: QuestData.cs QuestComponent.ParseInt
  static parseInt(s: string): number {
    const result = intTryParse(s);
    if (result.ok) return result.value;
    if (!isNullOrEmpty(s)) {
      ValkyrieDebug.log('Warning: Failed to parse int: ' + s);
    }
    return 0;
  }

  // Helper for parsing bools with logging
  // Valkyrie: QuestData.cs QuestComponent.ParseBool
  static parseBool(s: string): boolean {
    const result = boolTryParse(s);
    if (result.ok) return result.value;
    if (!isNullOrEmpty(s)) {
      ValkyrieDebug.log('Warning: Failed to parse bool: ' + s);
    }
    return false;
  }

  // Save to string (editor)
  // Valkyrie: QuestData.cs QuestComponent.ToString
  toString(): string {
    const nl = NewLine;
    let r = '[' + this.sectionName + ']' + nl;
    if (this.locationSpecified) {
      r += 'xposition=' + floatToString(this.location.x) + nl;
      r += 'yposition=' + floatToString(this.location.y) + nl;
    }
    if (this.comment.length > 0) {
      r += 'comment=' + this.comment + nl;
    }

    if (this.operations !== null && this.operations.length > 0) {
      r += 'operations=';
      for (const o of this.operations) {
        r += o.toString() + ' ';
      }
      r = r.substring(0, r.length - 1) + nl;
    }

    if (this.tests !== null && this.tests.varTestsComponents.length > 0) {
      r += 'vartests=' + this.tests.toString() + nl;
    }

    return r;
  }
}

// Events are used to create dialogs that control the quest

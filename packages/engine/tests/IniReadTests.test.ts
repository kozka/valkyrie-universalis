// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/IniReadTests.cs
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { File, VirtualFileSystem, setFileSystem } from '../src/index.ts';
import { IniData, IniRead } from '../src/ValkyrieTools/IniRead.ts';
import { ValkyrieDebug } from '../src/ValkyrieTools/ValkyrieDebug.ts';

describe('IniReadTests', () => {
  beforeEach(() => {
    // Disable ValkyrieDebug to prevent Unity logging during tests
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    ValkyrieDebug.enabled = true;
  });

  it('ReadFromString_SimpleSingleSection_ParsesCorrectly', () => {
    const iniContent = '[Section1]\nkey1=value1\nkey2=value2';
    const result = IniRead.readFromString(iniContent);
    expect(result).not.toBeNullable();
    expect(result.get('Section1', 'key1')).toBe('value1');
    expect(result.get('Section1', 'key2')).toBe('value2');
  });

  it('ReadFromString_MultipleSections_ParsesAllSections', () => {
    const iniContent = '[Section1]\nkey1=value1\n\n[Section2]\nkey2=value2';
    const result = IniRead.readFromString(iniContent);
    expect(result).not.toBeNullable();
    expect(result.get('Section1', 'key1')).toBe('value1');
    expect(result.get('Section2', 'key2')).toBe('value2');
  });

  it('ReadFromString_CommentsIgnored_OnlyParsesData', () => {
    const iniContent = '# This is a comment\n[Section1]\n; This is also a comment\nkey1=value1';
    const result = IniRead.readFromString(iniContent);
    expect(result).not.toBeNullable();
    expect(result.get('Section1', 'key1')).toBe('value1');
  });

  it('ReadFromString_KeyWithoutValue_ParsesAsEmptyValue', () => {
    const iniContent = '[Section1]\nkeyonly';
    const result = IniRead.readFromString(iniContent);
    expect(result).not.toBeNullable();
    expect(result.get('Section1', 'keyonly')).toBe('');
  });

  it('ReadFromString_QuotedValue_TrimsQuotes', () => {
    const iniContent = '[Section1]\nkey="quoted value"';
    const result = IniRead.readFromString(iniContent);
    expect(result).not.toBeNullable();
    expect(result.get('Section1', 'key')).toBe('quoted value');
  });

  it('ReadFromString_EmptyInput_ReturnsEmptyData', () => {
    const result = IniRead.readFromString('');
    expect(result).not.toBeNullable();
  });

  it('ReadFromString_WhitespaceAroundValues_TrimsProperly', () => {
    const iniContent = '[Section1]\n  key1  =  value1  ';
    const result = IniRead.readFromString(iniContent);
    expect(result).not.toBeNullable();
    expect(result.get('Section1', 'key1')).toBe('value1');
  });

  it('IniData_Add_AddsNewSection', () => {
    const data = new IniData();
    data.add('NewSection', 'key', 'value');
    expect(data.get('NewSection', 'key')).toBe('value');
  });

  it('IniData_Remove_RemovesEntry', () => {
    const data = new IniData();
    data.add('Section', 'key', 'value');
    data.remove('Section', 'key');
    expect(data.get('Section', 'key')).toBe('');
  });

  it('IniData_RemoveSection_RemovesEntireSection', () => {
    const data = new IniData();
    data.add('Section', 'key1', 'value1');
    data.add('Section', 'key2', 'value2');
    data.remove('Section');
    expect(data.get('Section')).toBeNull();
  });

  it('IniData_GetNonExistentSection_ReturnsNull', () => {
    const data = new IniData();
    expect(data.get('NonExistent')).toBeNull();
  });

  it('IniData_GetNonExistentKey_ReturnsEmptyString', () => {
    const data = new IniData();
    data.add('Section', 'key', 'value');
    expect(data.get('Section', 'nonexistent')).toBe('');
  });

  it('IniData_ToString_OutputsValidIniFormat', () => {
    const data = new IniData();
    data.add('Section', 'key', 'value');
    const result = data.toString();
    expect(result.includes('[Section]')).toBe(true);
    expect(result.includes('key=value')).toBe(true);
  });

  it('IniData_AddDuplicateKey_ReplacesValue', () => {
    const data = new IniData();
    data.add('Section', 'key', 'value1');
    data.add('Section', 'key', 'value2');
    expect(data.get('Section', 'key')).toBe('value2');
  });

  it('ReadFromString_DuplicateSections_IgnoresSecondOccurrence', () => {
    const iniContent = '[Section1]\nkey1=value1\n\n[Section1]\nkey2=value2';
    const result = IniRead.readFromString(iniContent);
    expect(result).not.toBeNullable();
    expect(result.get('Section1', 'key1')).toBe('value1');
    // Second section is ignored, so key2 should not exist
    expect(result.get('Section1', 'key2')).toBe('');
  });

  it('returns null in readFromIniSection for missing file', () => {
    setFileSystem(new VirtualFileSystem());
    expect(IniRead.readFromIniSection('/missing.ini', 'Quest')).toBeNull();
  });

  it('logs non-Error throws and returns null in readFromIni', () => {
    setFileSystem(new VirtualFileSystem());
    vi.spyOn(File, 'readAllLines').mockImplementation(() => {
      throw 'string-error';
    });
    const logs: Array<string | undefined> = [];
    ValkyrieDebug.enabled = true;
    const off = ValkyrieDebug.onLog((m) => logs.push(m));
    const result = IniRead.readFromIni('/any.ini');
    off();
    vi.restoreAllMocks();
    expect({ result, logs }).toEqual({ result: null, logs: ['string-error'] });
  });

  it('parses comments and bare keys while logging warnings for malformed sections and duplicates', () => {
    ValkyrieDebug.enabled = true;
    const logs: Array<string | undefined> = [];
    const off = ValkyrieDebug.onLog((m) => logs.push(m));

    const ini = IniRead.readFromString(
      [
        '# comment',
        '; semicolon comment',
        'orphanKey=1',
        '[]',
        '[Dup]',
        'bare',
        'bare',
        '[Dup]',
        'k=2',
        '[Next]',
        'a=1',
        '[Next]',
        'b=2',
      ].join('\n'),
    );
    off();

    expect({
      dupBare: ini.get('Dup', 'bare'),
      nextA: ini.get('Next', 'a'),
      hasExpectedWarnings: [
        'without section',
        'empty section',
        'duplicate "bare"',
        'duplicate section "Dup"',
        'duplicate section "Next"',
      ].every((snippet) => logs.some((m) => m?.includes(snippet))),
    }).toEqual({
      dupBare: '',
      nextA: '1',
      hasExpectedWarnings: true,
    });
  });

  it('handles IniData add/remove/get edge cases', () => {
    const data = new IniData();
    data.add('S', 'k', undefined as unknown as string);
    const afterAdd = data.get('S', 'k');
    const missingSection = data.get('Missing');
    const missingKey = data.get('Missing', 'k');
    data.remove('Missing');
    data.remove('S', 'k');
    const afterRemoveKey = data.get('S', 'k');
    data.remove('S');
    const afterRemoveSection = data.get('S');

    expect({ afterAdd, missingSection, missingKey, afterRemoveKey, afterRemoveSection }).toEqual({
      afterAdd: '',
      missingSection: null,
      missingKey: '',
      afterRemoveKey: '',
      afterRemoveSection: null,
    });
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { Application } from '../src/platform/Application.ts';
import { Color } from '../src/platform/Color.ts';
import { Mathf } from '../src/platform/Mathf.ts';
import { Random } from '../src/platform/Random.ts';
import { Resources } from '../src/platform/Resources.ts';
import { Stack } from '../src/platform/Stack.ts';
import { standInFile } from '../src/platform/StandInFile.ts';
import {
  Directory,
  DirectoryNotFoundException,
  File,
  FileNotFoundException,
  IOException,
  Path,
  SearchOption,
  fileSystem,
  setFileSystem,
} from '../src/platform/SystemIO.ts';
import { decodeText, detectBom, encodeText, splitLines } from '../src/platform/TextDecoding.ts';
import { Texture2D } from '../src/platform/Texture2D.ts';
import { VirtualFileSystem } from '../src/platform/VirtualFileSystem.ts';

describe('Platform: Application', () => {
  afterEach(() => {
    Application.fatalErrors.length = 0;
  });

  it('exposes default paths and editor flag', () => {
    expect({
      streamingAssetsPath: Application.streamingAssetsPath,
      applicationDataPath: Application.applicationDataPath,
      temporaryCachePath: Application.temporaryCachePath,
      isEditor: Application.isEditor,
    }).toEqual({
      streamingAssetsPath: '/StreamingAssets',
      applicationDataPath: '/AppData',
      temporaryCachePath: '/Temp/',
      isEditor: false,
    });
  });

  it('records fatal errors on quit', () => {
    Application.quit('missing-file', 'Quest', 'File not found');
    expect(Application.fatalErrors).toEqual([
      expect.objectContaining({ reason: 'missing-file', component: 'Quest', message: 'File not found' }),
    ]);
  });

  it('notifies quit listeners and stops after unsubscribe', () => {
    const notifications: string[] = [];
    const unsubscribe = Application.onQuit((err) => notifications.push(err.reason));

    Application.quit('missing-file', 'Quest', 'File not found');
    unsubscribe();
    Application.quit('other', 'Comp', 'Again');

    expect({ notifications, fatalCount: Application.fatalErrors.length }).toEqual({
      notifications: ['missing-file'],
      fatalCount: 2,
    });
  });
});

describe('Platform: Color', () => {
  it('constructs with fround values and default alpha=1', () => {
    expect(new Color(0.1, 0.2, 0.3)).toMatchObject({
      r: Math.fround(0.1),
      g: Math.fround(0.2),
      b: Math.fround(0.3),
      a: 1,
    });
  });

  it('constructs with explicit alpha', () => {
    expect(new Color(0.5, 0.6, 0.7, 0.25).a).toBe(0.25);
  });

  it.each([
    ['white', Color.white, new Color(1, 1, 1, 1)],
    ['clear', Color.clear, new Color(0, 0, 0, 0)],
  ])('provides %s preset', (_name, actual, expected) => {
    expect(actual).toEqual(expected);
  });
});

describe('Platform: Mathf', () => {
  it.each([
    [Number.NaN, -2147483648],
    [Number.POSITIVE_INFINITY, -2147483648],
    [3e9, -2147483648],
    [2.7, 3],
    [2.2, 2],
    [2.5, 2],
    [3.5, 4],
  ])('roundToInt(%s) -> %i', (input, expected) => {
    expect(Mathf.roundToInt(input)).toBe(expected);
  });

  it.each([
    [2.7, 3],
    [2.2, 2],
    [2.5, 2],
    [3.5, 4],
  ])('round(%s) -> %i', (input, expected) => {
    expect(Mathf.round(input)).toBe(expected);
  });

  it.each([
    [1.0, 1.0000001, true],
    [1.0, 1.01, false],
    [0, 1e-46, true],
  ])('approximately(%s, %s) -> %s', (a, b, expected) => {
    expect(Mathf.approximately(a, b)).toBe(expected);
  });
});

describe('Platform: Random', () => {
  it('produces deterministic sequences for the same seed', () => {
    Random.initState(12345);
    const seq1 = [Random.range(0, 100), Random.rangeFloat(1, 5), Random.value()];

    Random.initState(12345);
    const seq2 = [Random.range(0, 100), Random.rangeFloat(1, 5), Random.value()];

    expect(seq2).toEqual(seq1);
  });

  it.each([
    [5, 5, 5],
    [10, 3, 10],
  ])('range(%i, %i) returns min (%i) when min >= max', (min, max, expected) => {
    Random.initState(12345);
    expect(Random.range(min, max)).toBe(expected);
  });

  it('produces values within range bounds', () => {
    Random.initState(12345);
    const i = Random.range(0, 100);
    const f = Random.rangeFloat(1, 5);
    const v = Random.value();
    expect(i >= 0 && i < 100 && f >= 1 && f <= 5 && v >= 0 && v <= 1).toBe(true);
  });

  it('handles seed 0x8722191c where splitmix32 step produces 0', () => {
    Random.initState(0x8722191c);
    expect(Random.value()).toBeGreaterThanOrEqual(0);
  });
});

describe('Platform: Resources', () => {
  const prevVfs = fileSystem();
  afterEach(() => {
    setFileSystem(prevVfs);
  });

  it.each([
    ['element1', 'Resources/Sprites/element1.png'],
    ['Sprites/Door', 'Resources/Sprites/Door.png'],
    ['borders/Frame_Monster_1x1', 'Resources/Sprites/borders/Frame_Monster_1x1.dds'],
    ['nonexistent', null],
  ])('Resources.load(%j) -> %j', (path, expected) => {
    expect(Resources.load(path)).toBe(expected);
  });

  it.each([
    ['readme', 'hello world'],
    ['missing', null],
  ])('Resources.loadText(%j) -> %j', (path, expected) => {
    const vfs = new VirtualFileSystem();
    setFileSystem(vfs);
    vfs.writeFile(`${Application.streamingAssetsPath}/Resources/readme.txt`, encodeText('hello world'));
    expect(Resources.loadText(path)).toBe(expected);
  });
});

describe('Platform: Stack', () => {
  it('starts empty', () => {
    expect(new Stack<number>().count).toBe(0);
  });

  it('throws on pop from empty stack', () => {
    expect(() => new Stack<number>().pop()).toThrow(/Stack empty/);
  });

  it('throws on peek from empty stack', () => {
    expect(() => new Stack<number>().peek()).toThrow(/Stack empty/);
  });

  it('supports push, peek, contains, toArray, and iteration in LIFO order', () => {
    const s = new Stack<number>();
    s.push(1);
    s.push(2);
    s.push(3);
    expect({
      count: s.count,
      peek: s.peek(),
      has2: s.contains(2),
      has9: s.contains(9),
      toArray: s.toArray(),
      spread: [...s],
    }).toEqual({
      count: 3,
      peek: 3,
      has2: true,
      has9: false,
      toArray: [3, 2, 1],
      spread: [3, 2, 1],
    });
  });

  it('pops top element and decrements count', () => {
    const s = new Stack<number>();
    s.push(1);
    s.push(2);
    s.push(3);
    expect({ popped: s.pop(), remaining: s.count }).toEqual({ popped: 3, remaining: 2 });
  });

  it('empties stack on clear', () => {
    const s = new Stack<number>();
    s.push(1);
    s.clear();
    expect(s.count).toBe(0);
  });
});

describe('Platform: SystemIO', () => {
  const prevVfs = fileSystem();
  afterEach(() => {
    setFileSystem(prevVfs);
  });

  it.each([
    ['IOException', new IOException('err').name],
    ['FileNotFoundException', new FileNotFoundException('a').name],
    ['DirectoryNotFoundException', new DirectoryNotFoundException('b').name],
  ])('sets exception name %s', (expected, actual) => {
    expect(actual).toBe(expected);
  });

  it.each([null, undefined, ''])('File.exists and Directory.exists return false for %j', (empty) => {
    setFileSystem(new VirtualFileSystem());
    expect(File.exists(empty) || Directory.exists(empty)).toBe(false);
  });

  it('writes and reads text, lines, and bytes in VirtualFileSystem', () => {
    setFileSystem(new VirtualFileSystem());
    Directory.createDirectory('/data/sub');
    File.writeAllText('/data/sub/a.txt', 'line1\nline2');
    File.writeAllBytes('/data/b.bin', new Uint8Array([1, 2, 3]));
    expect({
      dirExists: Directory.exists('/data/sub'),
      fileExists: File.exists('/data/sub/a.txt'),
      text: File.readAllText('/data/sub/a.txt'),
      lines: File.readAllLines('/data/sub/a.txt'),
      bytes: File.readAllBytes('/data/b.bin'),
    }).toEqual({
      dirExists: true,
      fileExists: true,
      text: 'line1\nline2',
      lines: ['line1', 'line2'],
      bytes: new Uint8Array([1, 2, 3]),
    });
  });

  it('throws FileNotFoundException when reading missing file in existing dir', () => {
    setFileSystem(new VirtualFileSystem());
    Directory.createDirectory('/data');
    expect(() => File.readAllBytes('/data/missing.txt')).toThrow(FileNotFoundException);
  });

  it('throws DirectoryNotFoundException when reading file in missing dir', () => {
    setFileSystem(new VirtualFileSystem());
    expect(() => File.readAllBytes('/no/such/dir/missing.txt')).toThrow(DirectoryNotFoundException);
  });

  it('lists directories and files with wildcard and recursive options', () => {
    setFileSystem(new VirtualFileSystem());
    Directory.createDirectory('/data/sub');
    File.writeAllText('/data/sub/a.txt', 'x');
    File.writeAllBytes('/data/b.bin', new Uint8Array([1]));
    expect({
      dirs: Directory.getDirectories('/data'),
      binFiles: Directory.getFiles('/data', '*.bin'),
      recursiveTxt: Directory.getFiles('/data', '?.txt', SearchOption.AllDirectories),
    }).toEqual({
      dirs: ['/data/sub'],
      binFiles: ['/data/b.bin'],
      recursiveTxt: ['/data/sub/a.txt'],
    });
  });

  it('throws DirectoryNotFoundException for getFiles and getDirectories on missing path', () => {
    setFileSystem(new VirtualFileSystem());
    expect(() => {
      try {
        Directory.getFiles('/missing');
      } catch (e) {
        Directory.getDirectories('/missing');
        throw e;
      }
    }).toThrow(DirectoryNotFoundException);
  });

  it('throws DirectoryNotFoundException when deleting missing directory', () => {
    setFileSystem(new VirtualFileSystem());
    expect(() => Directory.delete('/missing')).toThrow(DirectoryNotFoundException);
  });

  it('throws IOException when deleting non-empty directory non-recursively', () => {
    setFileSystem(new VirtualFileSystem());
    Directory.createDirectory('/data/sub');
    expect(() => Directory.delete('/data', false)).toThrow(IOException);
  });

  it('deletes files, empty directories, and recursive directories', () => {
    setFileSystem(new VirtualFileSystem());
    Directory.createDirectory('/data/sub');
    File.writeAllText('/data/sub/a.txt', 'x');
    Directory.delete('/data', true);

    File.writeAllText('/temp.txt', 'x');
    File.delete('/temp.txt');

    Directory.createDirectory('/empty');
    Directory.delete('/empty');

    expect({
      dataExists: Directory.exists('/data'),
      fileExists: File.exists('/temp.txt'),
      emptyExists: Directory.exists('/empty'),
    }).toEqual({
      dataExists: false,
      fileExists: false,
      emptyExists: false,
    });
  });

  it.each([
    [['a', '', 'b', 'c'], 'a/b/c'],
    [['a/', 'b'], 'a/b'],
    [['a', '/rooted', 'c'], '/rooted/c'],
  ])('Path.combine(%j) -> %j', (parts, expected) => {
    expect(Path.combine(...parts)).toBe(expected);
  });

  it('Path.combine throws ArgumentNullException for null argument', () => {
    expect(() => Path.combine('a', null as unknown as string)).toThrow(/ArgumentNullException/);
  });

  it.each([
    ['/a', true],
    ['\\a', true],
    ['C:foo', true],
    ['rel', false],
    ['', false],
  ])('Path.isPathRooted(%j) -> %s', (p, expected) => {
    expect(Path.isPathRooted(p)).toBe(expected);
  });

  it.each([
    [null, null],
    ['/', null],
    ['/file.txt', '/'],
    ['a\\b/c.txt', 'a/b'],
    ['bare.txt', ''],
  ])('Path.getDirectoryName(%j) -> %j', (p, expected) => {
    expect(Path.getDirectoryName(p)).toBe(expected);
  });

  it('Path.getDirectoryName throws ArgumentException for empty string', () => {
    expect(() => Path.getDirectoryName('')).toThrow(/ArgumentException/);
  });

  it('implements Path filename, extension, and fullPath helpers', () => {
    expect({
      fileName: Path.getFileName('a/b\\c.txt'),
      noExt1: Path.getFileNameWithoutExtension('a/b.txt'),
      noExt2: Path.getFileNameWithoutExtension('a/b'),
      ext1: Path.getExtension('a/b.txt'),
      ext2: Path.getExtension('a/b'),
      ext3: Path.getExtension('a/b.'),
      fullPath: Path.getFullPath('a\\b/../c'),
    }).toEqual({
      fileName: 'c.txt',
      noExt1: 'b',
      noExt2: 'b',
      ext1: '.txt',
      ext2: '',
      ext3: '',
      fullPath: '/a/c',
    });
  });
});

describe('Platform: TextDecoding', () => {
  it.each([
    [new Uint8Array([0xef, 0xbb, 0xbf, 0x68, 0x69]), 'utf-8', 'hi'],
    [new Uint8Array([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00]), 'utf-16le', 'hi'],
    [new Uint8Array([0xfe, 0xff, 0x00, 0x68, 0x00, 0x69]), 'utf-16be', 'hi'],
    [new Uint8Array([0xff, 0xfe, 0x00, 0x00, 0x41, 0x00, 0x00, 0x00, 0x00, 0xd8, 0x00, 0x00]), 'utf-32le', 'A\ufffd'],
    [new Uint8Array([0x00, 0x00, 0xfe, 0xff, 0x00, 0x00, 0x00, 0x42]), 'utf-32be', 'B'],
    [encodeText('hello'), null, 'hello'],
  ] as const)('detects BOM %j and decodes %j', (bytes, bom, text) => {
    expect({ bom: detectBom(bytes), text: decodeText(bytes) }).toEqual({ bom, text });
  });

  it.each([
    ['a\r\nb\nc\rd\n', ['a', 'b', 'c', 'd']],
    ['single', ['single']],
    ['', []],
  ])('splitLines(%j) -> %j', (input, expected) => {
    expect(splitLines(input)).toEqual(expected);
  });
});

describe('Platform: Texture2D', () => {
  it('initializes with constructor dimensions and accepts raw texture updates', () => {
    const tex = new Texture2D(10, 20);
    tex.loadRawTextureData(new Uint8Array(0));
    tex.apply();
    expect({ width: tex.width, height: tex.height }).toEqual({ width: 10, height: 20 });
  });

  it('loads valid PNG dimensions', () => {
    const tex = new Texture2D(10, 20);
    const ok = tex.loadImage(standInFile('a.png', 120, 80));
    expect({ ok, width: tex.width, height: tex.height }).toEqual({ ok: true, width: 120, height: 80 });
  });

  it('rejects PNG with corrupted IHDR chunk', () => {
    const badPng = new Uint8Array(standInFile('a.png', 120, 80));
    badPng[12] = 0x58;
    expect(new Texture2D(10, 20).loadImage(badPng)).toBe(false);
  });

  it('loads JPEG dimensions across padding, 0x01 marker, APP0, and SOF0', () => {
    const tex = new Texture2D(10, 20);
    const jpg = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xff, 0x01,
      0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
      0xff, 0xc0, 0x00, 0x0b, 8, 0x01, 0x00, 0x02, 0x00,
    ]);
    const ok = tex.loadImage(jpg);
    expect({ ok, width: tex.width, height: tex.height }).toEqual({ ok: true, width: 512, height: 256 });
  });

  it.each([
    ['invalid JPEG marker', new Uint8Array([0xff, 0xd8, 0x00, 0x00])],
    ['truncated JPEG SOF0', new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x05])],
    ['unknown bytes', new Uint8Array([1, 2, 3])],
  ])('rejects %s', (_label, bytes) => {
    expect(new Texture2D(10, 20).loadImage(bytes)).toBe(false);
  });

  it('supports getPixels and setPixels', () => {
    const tex = new Texture2D(100, 50);
    const pixels = tex.getPixels(10, 5, 20, 15);
    const sub = new Texture2D(20, 15);
    sub.setPixels(pixels);
    expect({ pixels, cutFrom: sub.cutFrom }).toEqual({
      pixels: { texture: tex, x: 10, y: 5, width: 20, height: 15 },
      cutFrom: pixels,
    });
  });

  it.each([
    [-1, 0, 10, 10],
    [0, 0, 101, 10],
  ])('getPixels(%i, %i, %i, %i) throws out of bounds', (x, y, w, h) => {
    expect(() => new Texture2D(100, 50).getPixels(x, y, w, h)).toThrow(/out of bounds/);
  });
});

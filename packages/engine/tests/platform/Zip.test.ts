// Tests for copying zip entries as they are stored (not ported from Valkyrie): what saves use, as DotNetZip copies
// the entries it did not change.
import { Zip, ZipDeflate, deflateSync, strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ZipFormatError, canCopyZipEntry, copyZipEntries, locateZipDirectory, readZipDirectory, readZipEntry, type ZipEntry } from '../../src/index.ts';
import { decodeText, encodeText } from '../../src/platform/TextDecoding.ts';
import { readCentralDirectory, readZip64Record } from '../../src/platform/Zip.ts';

const TEXT = 'The cultist waits. '.repeat(50);
const PICTURE = new Uint8Array(300).map((_, i) => (i * 7919) % 251);

function entry(data: Uint8Array, name: string): ZipEntry {
  return readZipDirectory(data).find((e) => e.name === name)!;
}

/** A zip written as a stream, so that its entries carry a data descriptor instead of sizes in their local headers. */
function streamedZip(): Uint8Array {
  const chunks: Uint8Array[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    chunks.push(chunk);
  });
  const file = new ZipDeflate('streamed.txt', { level: 9 });
  zip.add(file);
  file.push(strToU8(TEXT), true);
  zip.end();
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

describe('copyZipEntries', () => {
  it('copies deflated and stored entries as they are, under new names', () => {
    const source = zipSync({ 'events.ini': [strToU8(TEXT), { level: 9 }], 'image.png': [PICTURE, { level: 0 }] });
    const copied = copyZipEntries([
      { name: 'quest/events.ini', archive: source, entry: entry(source, 'events.ini') },
      { name: 'quest/Imágenes/image.png', archive: source, entry: entry(source, 'image.png') },
    ]);

    const entries = readZipDirectory(copied);
    expect(entries.map((e) => e.name)).toEqual(['quest/events.ini', 'quest/Imágenes/image.png']);
    for (const [name, original] of [
      ['quest/events.ini', 'events.ini'],
      ['quest/Imágenes/image.png', 'image.png'],
    ] as const) {
      const copy = entry(copied, name);
      const from = entry(source, original);
      expect([copy.method, copy.crc32, copy.compressedSize, copy.size, copy.dosTime]).toEqual([from.method, from.crc32, from.compressedSize, from.size, from.dosTime]);
    }
    expect(strFromU8(readZipEntry(copied, entry(copied, 'quest/events.ini')))).toBe(TEXT);
    // Another reader, which checks the CRC, reads it the same
    const unzipped = unzipSync(copied);
    expect(strFromU8(unzipped['quest/events.ini']!)).toBe(TEXT);
    expect(unzipped['quest/Imágenes/image.png']).toEqual(PICTURE);
  });

  it('copies an entry whose sizes come after its data', () => {
    const source = streamedZip();
    const copied = copyZipEntries([{ name: 'streamed.txt', archive: source, entry: entry(source, 'streamed.txt') }]);
    expect(strFromU8(unzipSync(copied)['streamed.txt']!)).toBe(TEXT);
    expect(strFromU8(readZipEntry(copied, entry(copied, 'streamed.txt')))).toBe(TEXT);
  });

  it('writes an empty zip', () => {
    expect(readZipDirectory(copyZipEntries([]))).toEqual([]);
  });

  it('refuses an encrypted entry', () => {
    const source = zipSync({ 'secret.txt': strToU8(TEXT) });
    // Set the encryption flag in the central directory
    source[locateZipDirectory(source).offset + 8]! |= 1;
    const secret = entry(source, 'secret.txt');
    expect(canCopyZipEntry(secret)).toBe(false);
    expect(() => copyZipEntries([{ name: 'secret.txt', archive: source, entry: secret }])).toThrow(ZipFormatError);
  });
});

function makeZip(entries: Array<{ name: string; data: Uint8Array; method: 0 | 8; utf8?: boolean; encrypted?: boolean }>): Uint8Array {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  const enc = new TextEncoder();
  let offset = 0;

  for (const e of entries) {
    const nameBytes = enc.encode(e.name);
    const compressed = e.method === 8 ? deflateSync(e.data) : e.data;
    const flags = (e.utf8 ? 0x800 : 0) | (e.encrypted ? 1 : 0);

    const local = new Uint8Array(30 + nameBytes.length + compressed.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, flags, true);
    lv.setUint16(8, e.method, true);
    lv.setUint32(18, compressed.length, true);
    lv.setUint32(22, e.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(compressed, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, e.method, true);
    cv.setUint32(20, compressed.length, true);
    cv.setUint32(24, e.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length;
  }

  const cdStart = offset;
  const cdSize = centrals.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdStart, true);

  const out = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const l of locals) {
    out.set(l, p);
    p += l.length;
  }
  for (const c of centrals) {
    out.set(c, p);
    p += c.length;
  }
  out.set(eocd, p);
  return out;
}

describe('Platform: Zip', () => {
  it('reads directory, stored entry, and deflated entry', () => {
    const zip = makeZip([
      { name: 'dir\\', data: new Uint8Array(0), method: 0 },
      { name: 'a.txt', data: encodeText('stored'), method: 0, utf8: true },
      { name: 'b.txt', data: encodeText('deflated content here'), method: 8, utf8: false },
    ]);
    const entries = readZipDirectory(zip);
    expect({
      count: entries.length,
      dirName: entries[0]?.name,
      isDir: entries[0]?.isDirectory,
      aText: decodeText(readZipEntry(zip, entries[1]!)),
      bText: decodeText(readZipEntry(zip, entries[2]!)),
    }).toEqual({
      count: 3,
      dirName: 'dir/',
      isDir: true,
      aText: 'stored',
      bText: 'deflated content here',
    });
  });

  it('copies stored and deflated entries into a new archive', () => {
    const zip = makeZip([
      { name: 'a.txt', data: encodeText('stored'), method: 0, utf8: true },
      { name: 'b.txt', data: encodeText('deflated content here'), method: 8, utf8: false },
    ]);
    const entries = readZipDirectory(zip);
    const copied = copyZipEntries([
      { name: 'copy-a.txt', archive: zip, entry: entries[0]! },
      { name: 'copy-b.txt', archive: zip, entry: entries[1]! },
    ]);
    const copiedEntries = readZipDirectory(copied);
    expect({
      canCopy: canCopyZipEntry(entries[0]!),
      names: copiedEntries.map((e) => e.name),
      bText: decodeText(readZipEntry(copied, copiedEntries[1]!)),
    }).toEqual({
      canCopy: true,
      names: ['copy-a.txt', 'copy-b.txt'],
      bText: 'deflated content here',
    });
  });

  it('throws ZipFormatError when locating or reading invalid directory buffers', () => {
    expect(() => {
      try {
        locateZipDirectory(new Uint8Array(30));
      } catch (e) {
        readCentralDirectory(new Uint8Array(10), 1);
        throw e;
      }
    }).toThrow(ZipFormatError);
  });

  it('decodes CP437 filenames and ZIP64 central directory fields', () => {
    const cp437Name = new Uint8Array([0x82, 0x2e, 0x74, 0x78, 0x74]);
    const cd = new Uint8Array(46 + cp437Name.length + 28);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(8, 1, true);
    cv.setUint16(10, 99, true);
    cv.setUint32(20, 0xffffffff, true);
    cv.setUint32(24, 0xffffffff, true);
    cv.setUint16(28, cp437Name.length, true);
    cv.setUint16(30, 28, true);
    cv.setUint32(42, 0xffffffff, true);
    cd.set(cp437Name, 46);
    const ex = 46 + cp437Name.length;
    cv.setUint16(ex, 0x0001, true);
    cv.setUint16(ex + 2, 24, true);
    cv.setBigUint64(ex + 4, 100n, true);
    cv.setBigUint64(ex + 12, 50n, true);
    cv.setBigUint64(ex + 20, 0n, true);

    const parsed = readCentralDirectory(cd, 1);
    expect({
      entry: parsed[0],
      canCopy: canCopyZipEntry(parsed[0]!),
    }).toEqual({
      entry: expect.objectContaining({ name: 'é.txt', encrypted: true, size: 100, compressedSize: 50 }),
      canCopy: false,
    });
  });

  it('throws when copying or reading encrypted/unsupported entries', () => {
    const entry: ZipEntry = {
      name: 'é.txt',
      isDirectory: false,
      method: 99,
      encrypted: true,
      crc32: 0,
      compressedSize: 50,
      size: 100,
      localHeaderOffset: 0,
      dosTime: 0,
    };
    expect(() => copyZipEntries([{ name: 'x', archive: new Uint8Array(0), entry }])).toThrow(ZipFormatError);
  });

  it.each([
    [
      'encrypted entry',
      new Uint8Array(0),
      {
        name: 'e.txt',
        isDirectory: false,
        method: 99,
        encrypted: true,
        crc32: 0,
        compressedSize: 0,
        size: 0,
        localHeaderOffset: 0,
        dosTime: 0,
      } satisfies ZipEntry,
      /Encrypted/,
    ],
    [
      'bad local header',
      new Uint8Array(30),
      {
        name: 'e.txt',
        isDirectory: false,
        method: 99,
        encrypted: false,
        crc32: 0,
        compressedSize: 0,
        size: 0,
        localHeaderOffset: 0,
        dosTime: 0,
      } satisfies ZipEntry,
      /Bad local header/,
    ],
    [
      'unsupported compression method',
      (() => {
        const fakeLocal = new Uint8Array(30);
        new DataView(fakeLocal.buffer).setUint32(0, 0x04034b50, true);
        return fakeLocal;
      })(),
      {
        name: 'e.txt',
        isDirectory: false,
        method: 99,
        encrypted: false,
        crc32: 0,
        compressedSize: 0,
        size: 0,
        localHeaderOffset: 0,
        dosTime: 0,
      } satisfies ZipEntry,
      /Unsupported compression method/,
    ],
  ])('throws on %s in readZipEntry', (_label, archive, entry, pattern) => {
    expect(() => readZipEntry(archive, entry)).toThrow(pattern);
  });

  it('locates and reads empty ZIP64 directory and rejects invalid ZIP64 record', () => {
    const z64 = new Uint8Array(56 + 20 + 22);
    const zv = new DataView(z64.buffer);
    zv.setUint32(0, 0x06064b50, true);
    zv.setBigUint64(32, 0n, true);
    zv.setBigUint64(40, 0n, true);
    zv.setBigUint64(48, 0n, true);
    zv.setUint32(56, 0x07064b50, true);
    zv.setBigUint64(64, 0n, true);
    zv.setUint32(76, 0x06054b50, true);
    zv.setUint16(86, 0xffff, true);
    zv.setUint32(92, 0xffffffff, true);

    expect({
      zip64Record: locateZipDirectory(z64).zip64Record,
      entries: readZipDirectory(z64),
    }).toEqual({
      zip64Record: 0,
      entries: [],
    });
  });

  it('throws ZipFormatError for invalid ZIP64 record signature', () => {
    expect(() => readZip64Record(new Uint8Array(56))).toThrow(ZipFormatError);
  });

  it('skips non-ZIP64 extra fields in central directory', () => {
    const extraCd = new Uint8Array(46 + 1 + 4);
    const ecv = new DataView(extraCd.buffer);
    ecv.setUint32(0, 0x02014b50, true);
    ecv.setUint16(28, 1, true);
    ecv.setUint16(30, 4, true);
    extraCd[46] = 0x61;
    ecv.setUint16(47, 0x5455, true);
    ecv.setUint16(49, 0, true);
    expect(readCentralDirectory(extraCd, 1)[0]?.name).toBe('a');
  });

  it('throws when copying an entry >= 4GB without ZIP64 support', () => {
    const validZip = makeZip([{ name: 'ok.txt', data: encodeText('ok'), method: 0 }]);
    const validEntries = readZipDirectory(validZip);
    const oversizedEntry: ZipEntry = { ...validEntries[0]!, size: 0x1_0000_0000 };
    expect(() => copyZipEntries([{ name: 'big.txt', archive: validZip, entry: oversizedEntry }])).toThrow(
      /Too big for a zip without ZIP64/,
    );
  });
});

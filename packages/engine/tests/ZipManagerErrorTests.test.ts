// Not in Valkyrie (15 November 2026): a save that cannot be written keeps the reason (ZipManager.lastError), which
// SaveManager.lastSaveError gives the player; Valkyrie only logs it.
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makePng } from './helpers/engineTestHelpers.ts';
import {
  Directory,
  Extract_mode,
  File,
  Path,
  ValkyrieDebug,
  VirtualFileSystem,
  ZipManager,
  setFileSystem,
} from '../src/index.ts';

describe('ZipManagerErrorTests', () => {
  let tempDir: string;

  beforeEach(() => {
    ValkyrieDebug.enabled = false;
    setFileSystem(new VirtualFileSystem());
    tempDir = '/Temp/ValkyrieZipManagerErrorTests';
    Directory.createDirectory(tempDir);
    File.writeAllText(Path.combine(tempDir, 'save.ini'), '[Quest]');
    File.writeAllBytes(Path.combine(tempDir, 'image.png'), new Uint8Array(0));
  });

  afterEach(() => {
    ValkyrieDebug.enabled = true;
  });

  it('WriteZip_Fails_KeepsTheReason', () => {
    // The quest's folder is not there, so the save cannot copy it
    const written = ZipManager.writeZipAsync(tempDir, '/Temp/NoSuchQuest', Path.combine(tempDir, 'save1.vSave'), false);

    expect(written).toBe(false);
    expect(ZipManager.lastError).toContain('NoSuchQuest');
  });

  it('WriteZip_Succeeds_ForgetsTheLastReason', () => {
    ZipManager.writeZipAsync(tempDir, '/Temp/NoSuchQuest', Path.combine(tempDir, 'save1.vSave'), false);
    const quest = Path.combine(tempDir, 'quest');
    Directory.createDirectory(quest);
    File.writeAllText(Path.combine(quest, 'quest.ini'), '[Quest]');

    expect(ZipManager.writeZipAsync(tempDir, quest, Path.combine(tempDir, 'save1.vSave'), false)).toBe(true);
    expect(ZipManager.lastError).toBeNull();
  });
});

describe('ZipManager', () => {
  const origExtraSaveFiles = ZipManager.extraSaveFiles;

  beforeEach(() => {
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    ZipManager.extraSaveFiles = origExtraSaveFiles;
    ZipManager.lastError = null;
    ValkyrieDebug.enabled = true;
  });

  it('extracts full archive with directory entries and blocks path traversal', () => {
    setFileSystem(new VirtualFileSystem());
    const rawZip = zipSync({
      'dir/': new Uint8Array(0),
      'sub/nested.ini': strToU8('[Nested]\n'),
      'quest.ini': strToU8('[Quest]\nimage=pic.png\n'),
      'pic.png': makePng(),
      '../escape.ini': strToU8('bad'),
    });
    File.writeAllBytes('/ZipWork/test.zip', rawZip);
    ZipManager.extract('/ZipWork/outFull', '/ZipWork/test.zip', Extract_mode.ZIPMANAGER_EXTRACT_FULL);
    expect({
      dirExists: Directory.exists('/ZipWork/outFull/dir'),
      picSize: File.readAllBytes('/ZipWork/outFull/pic.png').length,
      escaped: File.exists('/ZipWork/escape.ini'),
      zipMountedSize: ZipManager.zipDirectory('/ZipWork/outFull').length,
    }).toEqual({
      dirExists: true,
      picSize: makePng().length,
      escaped: false,
      zipMountedSize: expect.any(Number),
    });
  });

  it('extracts INI_TXT_PIC with image and blocks traversal', () => {
    setFileSystem(new VirtualFileSystem());
    const rawZip = zipSync({
      'dir/': new Uint8Array(0),
      'quest.ini': strToU8('[Quest]\nimage=pic.png\n'),
      'pic.png': makePng(),
      '../quest.ini': strToU8('bad'),
    });
    File.writeAllBytes('/ZipWork/test.zip', rawZip);
    ZipManager.extract('/ZipWork/outPic', '/ZipWork/test.zip', Extract_mode.ZIPMANAGER_EXTRACT_INI_TXT_PIC);
    expect({
      picExists: File.exists('/ZipWork/outPic/pic.png'),
      escapedExists: File.exists('/ZipWork/escape.ini'),
    }).toEqual({
      picExists: true,
      escapedExists: false,
    });
  });

  it('extracts SAVE_INI_PIC with directory entry', () => {
    setFileSystem(new VirtualFileSystem());
    File.writeAllBytes(
      '/ZipWork/savedir.zip',
      zipSync({ 'dir/': new Uint8Array(0), 'save.ini': strToU8('[Quest]\n') }),
    );
    ZipManager.extract('/ZipWork/outSaveDir', '/ZipWork/savedir.zip', Extract_mode.ZIPMANAGER_EXTRACT_SAVE_INI_PIC);
    expect(File.exists('/ZipWork/outSaveDir/save.ini')).toBe(true);
  });

  it('extracts INI_TXT_PIC when image path contains a slash', () => {
    setFileSystem(new VirtualFileSystem());
    File.writeAllBytes(
      '/ZipWork/slashimg.zip',
      zipSync({ 'quest.ini': strToU8('[Quest]\nimage=sub/pic.png\n'), 'sub/pic.png': makePng() }),
    );
    ZipManager.extract('/ZipWork/outSlashImg', '/ZipWork/slashimg.zip', Extract_mode.ZIPMANAGER_EXTRACT_INI_TXT_PIC);
    expect(File.exists('/ZipWork/outSlashImg/sub/pic.png')).toBe(true);
  });

  it('extracts INI_TXT_PIC when quest.ini has no image and extracts full to root /', () => {
    setFileSystem(new VirtualFileSystem());
    File.writeAllBytes('/ZipWork/noimg.zip', zipSync({ 'quest.ini': strToU8('[Quest]\nformat=21\n') }));
    ZipManager.extract('/ZipWork/outNoImg', '/ZipWork/noimg.zip', Extract_mode.ZIPMANAGER_EXTRACT_INI_TXT_PIC);
    ZipManager.extract('/', '/ZipWork/noimg.zip', Extract_mode.ZIPMANAGER_EXTRACT_FULL);
    expect({
      outExists: File.exists('/ZipWork/outNoImg/quest.ini'),
      rootExists: File.exists('/quest.ini'),
    }).toEqual({
      outExists: true,
      rootExists: true,
    });
  });

  it('handles missing zip in extract without throwing', () => {
    setFileSystem(new VirtualFileSystem());
    expect(() =>
      ZipManager.extract('/ZipWork/outErr', '/ZipWork/doesNotExist.zip', Extract_mode.ZIPMANAGER_EXTRACT_FULL),
    ).not.toThrow();
  });

  it('zips directory and updates existing save zip with extraSaveFiles', () => {
    setFileSystem(new VirtualFileSystem());
    Directory.createDirectory('/ZipWork/src/sub');
    File.writeAllText('/ZipWork/src/quest.ini', '[Quest]\nimage=pic.png\n');
    File.writeAllBytes('/ZipWork/src/pic.png', makePng());

    const existingSave = zipSync({
      'dir/': new Uint8Array(0),
      'save.ini': strToU8('[Quest]\n'),
      'image.png': makePng(),
      'quest/quest.ini': strToU8('[Quest]\n'),
    });
    Directory.createDirectory('/ZipWork/temp');
    File.writeAllText('/ZipWork/temp/save.ini', '[Quest]\nupdated=1\n');
    File.writeAllBytes('/ZipWork/temp/image.png', makePng());
    File.writeAllBytes('/ZipWork/save.vSave', existingSave);

    ZipManager.extraSaveFiles = () => new Map([['notes.txt', strToU8('hello')]]);
    expect({
      dirZipNonEmpty: ZipManager.zipDirectory('/ZipWork/src').length > 0,
      writeOk: ZipManager.writeZipAsync('/ZipWork/temp', '/ZipWork/src', '/ZipWork/save.vSave', true),
    }).toEqual({
      dirZipNonEmpty: true,
      writeOk: true,
    });
  });
});

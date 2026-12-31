// Split from Quest.ts (Apache-2.0)
import { Game } from '../../Game.ts';
import { isNullOrEmpty } from '../../platform/CSharp.ts';
import { File, Path } from '../../platform/SystemIO.ts';

export function findLocalisedMultimediaFile(
  name: string,
  source: string,
  currentLang?: string,
  fallbackLang?: string | null,
  editMode?: boolean,
): string {
  if (currentLang === undefined) {
    return findLocalisedMultimediaFile(name, source, Game.game!.currentLang, Game.game!.fallbackLang, Game.game!.editMode);
  }

  // First try language folder directly under the scenario root: source/<lang>/<path>
  const langPathRoot = Path.combine(Path.combine(source, currentLang), name);
  if (!editMode && File.exists(langPathRoot)) {
    return langPathRoot;
  }

  // If the file name contains subfolders (e.g. "image/map.png"), also support placing
  // the language folder inside that subfolder: source/<dir>/<lang>/<file>
  const dir = Path.getDirectoryName(name);
  const file = Path.getFileName(name);
  if (!editMode && !isNullOrEmpty(dir)) {
    const langPathInDir = Path.combine(source, dir!, currentLang, file);
    if (File.exists(langPathInDir)) return langPathInDir;
  }

  // Try fallback language using the same two patterns
  if (!editMode && !isNullOrEmpty(fallbackLang) && fallbackLang !== currentLang) {
    const fallbackPathRoot = Path.combine(Path.combine(source, fallbackLang!), name);
    if (File.exists(fallbackPathRoot)) {
      return fallbackPathRoot;
    }

    if (!isNullOrEmpty(dir)) {
      const fallbackPathInDir = Path.combine(source, dir!, fallbackLang!, file);
      if (File.exists(fallbackPathInDir)) return fallbackPathInDir;
    }
  }

  return Path.combine(source, name);
}

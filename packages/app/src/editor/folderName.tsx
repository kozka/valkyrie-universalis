// The name of the open scenario's folder in the Editor folder, which its package takes: with spaces, Valkyrie's package
// does not work. A folder of the computer it is linked to has its own name, which changes nothing here. The mend of
// that problem, in the panel and in the list of problems. Not in Valkyrie, whose author renames the folder by hand.
import { Directory, File, Path, QuestEditorVersions, fileSystem, type Problem } from '@universalis/engine';
import { run } from '../ui/run.ts';
import { openQuest } from './EditorScreen.tsx';
import { say } from './editorState.ts';
import { freeFolder } from './files.ts';
import { moveLink } from './linked.ts';
import { currentSession } from './session.ts';
import { edi } from './text.ts';
import { saveScenario } from './Workbench.tsx';

function moveFiles(from: string, to: string): void {
  if (!Directory.exists(from)) return;
  for (const path of fileSystem().listFiles(from, true)) File.writeAllBytes(to + path.substring(from.length), File.readAllBytes(path));
  Directory.delete(from, true);
}

/** Saves the open scenario and gives its folder that name, with its versions, its link and what Undo takes back. */
async function renameFolder(name: string): Promise<void> {
  const { root } = currentSession();
  await moveLink(root, () => {
    const { folder, history, dirty, root: now } = currentSession();
    if (now !== root || (dirty && !saveScenario())) return null;
    const to = Path.getDirectoryName(root) + '/' + freeFolder(name);
    const versions = QuestEditorVersions.folderOf(root);
    moveFiles(root, to);
    moveFiles(versions, QuestEditorVersions.folderOf(to));
    openQuest(to + folder.substring(root.length), history);
    say(edi('EDITOR_FOLDER_RENAMED', Path.getFileName(to)));
    return to;
  });
}

/** The button that mends a folder's name with spaces; nothing for any other problem. */
export function FolderFix({ problem }: { problem: Problem }) {
  if (problem.code !== 'folder-spaces') return null;
  const name = freeFolder(Path.getFileName(currentSession().root));
  return (
    <button type="button" className="button" onClick={() => void renameFolder(name).catch((e: unknown) => run(() => { throw e; }))}>
      {edi('EDITOR_FIX_FOLDER', name)}
    </button>
  );
}

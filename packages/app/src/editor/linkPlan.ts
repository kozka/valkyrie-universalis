// What a scenario and the folder of the computer it is linked to need to be the same again (linked.ts), from what each
// holds now and what both held the last time: what changed on one side goes to the other; what changed on both, or is
// gone from the folder, is asked. Nothing is taken off the computer that is not in the scenario under another name,
// or that its author did not delete in the editor. Not in Valkyrie, whose editor works on the folder itself.

/** A file's content on each side, by a hash of it; undefined where it is not there. */
export interface Sides {
  name: string;
  here?: string;
  there?: string;
  /** What both held the last time they were the same. */
  base?: string;
}

/** Which side is kept where both changed: the editor's, the folder's, or neither yet. */
export type Keep = 'editor' | 'folder';
/** What becomes of what is gone from the folder: written there again, or taken off the scenario too. */
export type Gone = 'write' | 'remove';

export interface LinkPlan {
  /** To write in the folder, in the scenario, and to delete from each. */
  push: string[];
  pull: string[];
  removeThere: string[];
  removeHere: string[];
  /** The same on both sides now, or on neither. */
  same: string[];
  /** To ask about: changed on both sides, and gone from the folder. */
  both: string[];
  gone: string[];
}

/** The scenario's .ini and texts: they name each other, so they are kept from one side or the other together. */
export function isText(name: string): boolean {
  return /\.(ini|txt)$/i.test(name);
}

export function planLink(files: readonly Sides[], how: { unsaved: boolean; deleted: ReadonlySet<string>; keep?: Keep; gone?: Gone }): LinkPlan {
  const plan: LinkPlan = { push: [], pull: [], removeThere: [], removeHere: [], same: [], both: [], gone: [] };
  const held = new Set(files.map((f) => f.here).filter((h) => h !== undefined));
  for (const { name, here, there, base } of files) {
    if (here === there) plan.same.push(name);
    else if (here === undefined) {
      // Deleted in the editor, or moved: what it held is in the scenario under another name
      if (there === base && (how.deleted.has(name) || held.has(there!))) plan.removeThere.push(name);
      else plan.pull.push(name);
    } else if (there === undefined) {
      if (here === base) plan.gone.push(name);
      else plan.push.push(name);
    } else if (there === base) plan.push.push(name);
    else if (here === base) plan.pull.push(name);
    else plan.both.push(name);
  }
  // What the editor holds and has not saved is a change of its texts too
  const texts = (names: string[]) => names.filter(isText);
  if (texts(plan.both).length > 0 || (how.unsaved && texts(plan.pull).length > 0)) {
    for (const list of ['push', 'pull'] as const) {
      plan.both.push(...texts(plan[list]));
      plan[list] = plan[list].filter((name) => !isText(name));
    }
  }
  if (how.keep !== undefined) {
    const sides = new Map(files.map((f) => [f.name, f]));
    for (const name of plan.both) {
      const { here, there } = sides.get(name)!;
      // Only on one side: nothing to choose
      if (there === undefined) plan.push.push(name);
      else if (here === undefined) plan.pull.push(name);
      else plan[how.keep === 'editor' ? 'push' : 'pull'].push(name);
    }
    plan.both = [];
  }
  if (how.gone !== undefined) {
    plan[how.gone === 'write' ? 'push' : 'removeHere'].push(...plan.gone);
    plan.gone = [];
  }
  return plan;
}

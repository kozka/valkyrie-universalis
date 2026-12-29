// What a scenario linked to a folder of the computer and the folder need to be the same (src/editor/linkPlan.ts).
// Not ported from Valkyrie.
import { describe, expect, it } from 'vitest';
import { planLink, type Sides } from '../src/editor/linkPlan.ts';

const none = { unsaved: false, deleted: new Set<string>() };
/** What is not empty in the plan of these files, each written name: here, there, base ('' where it is not there). */
function plan(files: Record<string, [string, string, string]>, how: Partial<Parameters<typeof planLink>[1]> = {}) {
  const sides: Sides[] = Object.entries(files).map(([name, [here, there, base]]) => ({ name, ...(here && { here }), ...(there && { there }), ...(base && { base }) }));
  return Object.fromEntries(Object.entries(planLink(sides, { ...none, ...how })).filter(([, names]) => names.length > 0));
}

describe('planLink', () => {
  it('takes what changed on one side to the other', () => {
    expect(plan({ 'a.png': ['2', '1', '1'], 'b.png': ['1', '2', '1'], 'c.png': ['1', '', ''], 'd.png': ['', '1', ''], 'e.png': ['1', '1', ''] })).toEqual({
      push: ['a.png', 'c.png'],
      pull: ['b.png', 'd.png'],
      same: ['e.png'],
    });
  });

  it('takes nothing off the computer that was not deleted or moved in the editor', () => {
    expect(plan({ 'a.png': ['', '1', '1'] })).toEqual({ pull: ['a.png'] });
    expect(plan({ 'a.png': ['', '1', '1'] }, { deleted: new Set(['a.png']) })).toEqual({ removeThere: ['a.png'] });
    // Changed there since: it is not what the author deleted
    expect(plan({ 'a.png': ['', '2', '1'] }, { deleted: new Set(['a.png']) })).toEqual({ pull: ['a.png'] });
    expect(plan({ 'a.png': ['', '1', '1'], 'b/a.png': ['1', '', ''] })).toEqual({ push: ['b/a.png'], removeThere: ['a.png'] });
  });

  it('asks about what is gone from the folder', () => {
    const files: Record<string, [string, string, string]> = { 'a.png': ['1', '', '1'] };
    expect(plan(files)).toEqual({ gone: ['a.png'] });
    expect(plan(files, { gone: 'write' })).toEqual({ push: ['a.png'] });
    expect(plan(files, { gone: 'remove' })).toEqual({ removeHere: ['a.png'] });
  });

  it('asks about what changed on both sides, the texts together', () => {
    const files: Record<string, [string, string, string]> = { 'events.ini': ['2', '3', '1'], 'quest.ini': ['2', '1', '1'], 'new.ini': ['', '1', ''], 'a.png': ['2', '1', '1'] };
    expect(plan(files)).toEqual({ push: ['a.png'], both: ['events.ini', 'quest.ini', 'new.ini'] });
    expect(plan(files, { keep: 'editor' })).toEqual({ push: ['a.png', 'events.ini', 'quest.ini'], pull: ['new.ini'] });
    expect(plan(files, { keep: 'folder' })).toEqual({ push: ['a.png'], pull: ['events.ini', 'quest.ini', 'new.ini'] });
  });

  it('takes what the editor has not saved as a change of its texts', () => {
    expect(plan({ 'events.ini': ['1', '2', '1'], 'a.png': ['1', '2', '1'] }, { unsaved: true })).toEqual({ pull: ['a.png'], both: ['events.ini'] });
    expect(plan({ 'events.ini': ['1', '1', '1'] }, { unsaved: true })).toEqual({ same: ['events.ini'] });
  });

  it('asks about every difference when what both held is not known', () => {
    expect(plan({ 'events.ini': ['2', '1', ''], 'quest.ini': ['1', '1', ''] })).toEqual({ same: ['quest.ini'], both: ['events.ini'] });
  });
});

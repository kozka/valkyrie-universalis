// The name of a component made from another one's panel (a button's new event, what an event adds): as Valkyrie, the
// type and the first free number; or, not in Valkyrie, after the one it was made from (kozka's proposal, issue #1672):
// EventDoor from TokenDoor, then EventDoor_1, EventDoor_2… from any of them.
import { LocalizationRead } from '../Content/LocalizationRead.ts';
import type { QuestData } from '../Content/QuestData.ts';
import { Game } from '../Game.ts';

export const ChildNames = {
  /** Whether they take the name of the one they are made from. */
  inherit: false,

  next(type: string, from: QuestData.QuestComponent | null = null): string {
    const components = Game.get().currentQuest!.qd.components;
    if (ChildNames.inherit && from !== null) {
      const own = from.sectionName.startsWith(from.typeDynamic) ? from.sectionName.substring(from.typeDynamic.length) : '';
      const stem = own.replace(/_\d+$/, '');
      // One that has only a number, or the start of the scenario, has no name to give
      if (!/^_*\d*$/.test(stem) && from.sectionName !== 'EventStart') {
        const qst = LocalizationRead.dicts.get('qst');
        const taken = (name: string) => components.has(name) || qst?.hasKeyWithPrefix(name + '.') === true;
        if (type !== from.typeDynamic && !taken(type + stem)) return type + stem;
        // One more than the last there is
        let last = 0;
        for (const name of components.keys()) {
          const number = name.startsWith(type + stem + '_') ? /^\d+$/.exec(name.substring((type + stem + '_').length)) : null;
          if (number !== null) last = Math.max(last, Number(number[0]));
        }
        do last++;
        while (taken(type + stem + '_' + last));
        return type + stem + '_' + last;
      }
    }
    let i = 0;
    while (components.has(type + i)) i++;
    return type + i;
  },
};

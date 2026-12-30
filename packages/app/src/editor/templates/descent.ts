// Descent's templates. Not in Valkyrie.
import { APPEARS, FOLLOWS, GO_ON, NOT_NOW, act, becomesStart, eventOn, gain, group, keyVariables, lockButtons, monsters, on, placing, templateGame, test, type Ask, type Say, type Section, type Template } from './parts.ts';

/** What opens a door: it goes, what is behind appears, and then its monsters. */
export function opened(open: string, doors: string, ask: Ask): { sections: Section[]; texts: Record<string, Say> } {
  const group = monsters(ask.opt['monsters'] ?? '', ask.stem, ask.at, templateGame());
  const say = placing(ask.reveals, templateGame());
  return {
    sections: [[open, { ...on(ask.at), buttons: '1', event1: group.event, remove: doors, add: ask.reveals.join(' ') }], ...group.sections],
    texts: {
      [open + '.text']: ['<i>Describe aquí lo que aparece al otro lado.</i>\n\nRetira la puerta.' + say[0], '<i>Describe here what is on the other side.</i>\n\nRemove the door.' + say[1]],
      [open + '.button1']: GO_ON,
      ...group.texts,
    },
  };
}

export const turned = (opt: Record<string, string>) => ({ rotation: opt['upright'] === '1' ? '90' : '0' });

/** What opening a door costs a marine. */
export const OPEN_DOOM: Say = ['Abrirla (1 punto de movimiento)', 'Open it (1 movement point)'];

export const DOOR: Template = {
  id: 'DOOR',
  games: ['D2E', 'DooM'],
  group: 'game',
  stem: ['Sala', 'Room'],
  options: () => [{ kind: 'toggle', id: 'upright', on: false }, { kind: 'reveals' }, { kind: 'monsters', id: 'monsters', none: true }, APPEARS],
  make: (ask) => {
    const doom = templateGame() === 'DooM';
    const door = 'Door' + ask.stem;
    const open = 'Event' + ask.stem + ask.n('_abrir', '_open');
    const behind = opened(open, door, ask);
    return {
      sections: [[door, { ...on(ask.at), ...turned(ask.opt), color: 'yellow', buttons: '1', event1: open }], ...behind.sections],
      texts: { [door + '.text']: doom ? ['<i>Una puerta de acero. Describe aquí lo que se oye detrás.</i>', '<i>A steel door. Describe here what is heard behind it.</i>'] : ['<i>Una puerta de roble con herrajes. Describe aquí lo que se oye detrás.</i>', '<i>An oak door with iron fittings. Describe here what is heard behind it.</i>'], [door + '.button1']: doom ? OPEN_DOOM : ['{action} Abrir', '{action} Open'], ...behind.texts },
      select: door,
      pieces: [door],
    };
  },
};

export const LOCKED_DOOR: Template = {
  id: 'LOCKED_DOOR',
  games: ['D2E'],
  group: 'game',
  stem: ['Cripta', 'Crypt'],
  options: () => [
    { kind: 'choice', id: 'lock', values: ['both', 'force', 'key'] },
    { kind: 'choice', id: 'test', values: ['might', 'knowledge', 'will', 'awareness'] },
    { kind: 'toggle', id: 'upright', on: false },
    { kind: 'reveals' },
    { kind: 'monsters', id: 'monsters', none: true },
    APPEARS,
  ],
  make: (ask) => {
    const { stem, opt, at, n } = ask;
    const door = 'Door' + stem;
    const locked = door + n('_cerrada', '_locked');
    const e = 'Event' + stem;
    const open = e + n('_abrir', '_open');
    const force = e + n('_forzar', '_force');
    const holds = e + n('_fallo', '_failed');
    const gives = e + n('_cede', '_unlocked');
    const key = n('llave_', 'key_') + stem;
    const buttons = lockButtons(opt['lock'] ?? 'both', { open: gives, force, key });
    const behind = opened(open, door, ask);
    const texts: Record<string, Say> = {
      [locked + '.text']: ['<i>Una puerta maciza, cerrada. Describe aquí la cerradura.</i>', '<i>A heavy door, locked. Describe the lock here.</i>'],
      [door + '.text']: ['<i>La puerta ya no está cerrada.</i>', '<i>The door is no longer locked.</i>'],
      [door + '.button1']: ['{action} Abrir', '{action} Open'],
      [gives + '.text']: ['La cerradura cede. Cambia la puerta roja por una normal.\n\nUn héroe adyacente puede abrirla con una acción.', 'The lock gives way. Replace the red door with a normal one.\n\nAn adjacent hero may open it with an action.'],
      [gives + '.button1']: ['{action} Abrir', '{action} Open'],
      [gives + '.button2']: NOT_NOW,
      ...behind.texts,
    };
    buttons.labels.forEach((label, i) => (texts[`${locked}.button${i + 1}`] = label === 'force' ? ['{action} Forzar la cerradura', '{action} Force the lock'] : ['{action} Usar la llave', '{action} Use the key']));
    const sections: Section[] = [
      [locked, { ...on(at), ...turned(opt), color: 'red', ...buttons.data }],
      [door, { ...on(at), ...turned(opt), color: 'yellow', buttons: '1', event1: open }],
    ];
    if (buttons.labels.includes('force')) {
      const skill = opt['test'] ?? 'might';
      sections.push([force, { buttons: '2', event1: gives, event2: holds, buttoncolor1: 'green', buttoncolor2: 'red' }], [holds, { buttons: '1', event1: '' }]);
      texts[force + '.text'] = [`Un héroe adyacente a la puerta realiza una prueba de {${skill}}.`, `A hero adjacent to the door tests {${skill}}.`];
      texts[force + '.button1'] = ['Superada', 'Pass'];
      texts[force + '.button2'] = ['Fallada', 'Fail'];
      texts[holds + '.text'] = ['La puerta resiste. Sufres 1 {fatigue}.', 'The door holds. You suffer 1 {fatigue}.'];
      texts[holds + '.button1'] = GO_ON;
    }
    sections.push([gives, { ...on(at), buttons: '2', event1: open, event2: '', remove: locked, add: door }], ...behind.sections);
    return { sections, texts, select: locked, pieces: [locked] };
  },
};

export const LOOT: Template = {
  id: 'LOOT',
  games: ['D2E'],
  group: 'game',
  stem: ['Busqueda', 'Search'],
  options: () => [{ kind: 'choice', id: 'gives', values: ['card', 'gold', ...keyVariables()] }, APPEARS],
  make: ({ stem, at, opt, n }) => {
    const token = 'Token' + stem;
    const found = 'Event' + stem + n('_abrir', '_found');
    const loot = opt['gives'] ?? 'card';
    const card = loot === 'card';
    return {
      sections: [
        [token, { type: card ? 'TokenSearch' : 'TokenSearchSpecial', ...on(at), buttons: '1', event1: found }],
        [found, { buttons: '1', event1: '', remove: token, ...(!card && { operations: loot === 'gold' ? '$%gold,+,25' : loot + ',=,1' }) }],
      ],
      texts: {
        [token + '.text']: card ? ['<i>Un fardo abandonado entre los escombros.</i>', '<i>An abandoned bundle among the rubble.</i>'] : ['<i>Un cofre pequeño, con el cierre roto.</i>', '<i>A small chest with a broken clasp.</i>'],
        [token + '.button1']: ['{action} Buscar', '{action} Search'],
        [found + '.text']: card ? ['Roba una carta de Búsqueda.', 'Draw a Search card.'] : loot === 'gold' ? ['Dentro brillan unas monedas.\n\nLos héroes ganan 25 de oro.', 'Coins shine inside.\n\nThe heroes gain 25 gold.'] : ['Dentro hay una llave.\n\nAhora los héroes pueden abrir la puerta cerrada.', 'There is a key inside.\n\nThe heroes can now open the locked door.'],
        [found + '.button1']: GO_ON,
      },
      select: token,
      pieces: [token],
    };
  },
};

const DEFEAT: Say = ['<b>Derrota</b>\n\nNo pueden seguir. Cuenta aquí qué ocurre sin ellos.', '<b>Defeat</b>\n\nThey cannot go on. Tell here what happens without them.'];

export const BOSS: Template = {
  id: 'BOSS',
  games: ['D2E', 'DooM'],
  group: 'game',
  stem: ['Jefe', 'Boss'],
  options: () => [
    { kind: 'monsters', id: 'monster', none: false },
    { kind: 'choice', id: 'health', values: ['2', '1', '3', '4'] },
    ...(templateGame() === 'DooM' ? [] : [{ kind: 'toggle', id: 'rewards', on: true } as const]),
    { kind: 'toggle', id: 'ends', on: true },
    { kind: 'toggle', id: 'morale', on: eventOn('NoMorale') === undefined },
    FOLLOWS,
  ],
  make: ({ stem, said, at, opt, n }) => {
    const doom = templateGame() === 'DooM';
    const spawn = 'Spawn' + stem;
    const won = 'Event' + stem + n('_victoria', '_defeated');
    const lost = 'Event' + stem + n('_derrota', '_lost');
    const health = opt['health'] ?? '2';
    const operations = [...(opt['rewards'] === '1' ? ['$%xp,+,1', '$%gold,+,50', '$%fame,+,1'] : []), ...(opt['ends'] === '1' ? ['$end,=,1'] : [])].join(' ');
    const reward: Say = opt['rewards'] === '1' ? ['\n\nCada héroe recibe 1 PE. Los héroes ganan 50 de oro y 1 de fama.', '\n\nEach hero gains 1 XP. The heroes gain 50 gold and 1 fame.'] : ['', ''];
    return {
      sections: [
        [spawn, { monster: opt['monster'] ?? '', ...on(at), unique: 'True', uniquehealth: '0', uniquehealthhero: health, buttons: '1', event1: '' }],
        [won, { buttons: '1', event1: '', trigger: 'DefeatedUnique' + spawn, ...(operations !== '' && { operations }) }],
        ...(opt['morale'] === '1' ? [[lost, { buttons: '1', event1: '', trigger: 'NoMorale', operations: '$end,=,1' }] as Section] : []),
      ],
      texts: {
        [spawn + '.uniquetitle']: [said, said],
        [spawn + '.uniquetext']: doom
          ? [`<b>${said}</b> tiene ${health} de vida más por cada marine. Escribe aquí qué hace distinto.`, `<b>${said}</b> has ${health} more health per marine. Write here what sets it apart.`]
          : [`<b>${said}</b> es el líder del grupo. Tiene ${health} {heart} más por cada héroe. Escribe aquí qué hace distinto.`, `<b>${said}</b> is the master of the group. It has ${health} more {heart} per hero. Write here what sets it apart.`],
        [spawn + '.text']: doom
          ? ['<i>Describe aquí cómo aparece.</i>\n\nColoca al {type} en la zona señalada.', '<i>Describe here how it appears.</i>\n\nPlace the {type} in the marked area.']
          : ['<i>Describe aquí cómo aparece y lo que dice.</i>\n\nColoca un grupo de {type} aquí, respetando el límite de monstruos. El líder es único.', '<i>Describe here how it appears and what it says.</i>\n\nPlace a group of {type} here, respecting group limits. The master is unique.'],
        [spawn + '.button1']: GO_ON,
        [won + '.text']: ['<b>Victoria</b>\n\nCuenta aquí cómo cae y qué cambia.' + reward[0], '<b>Victory</b>\n\nTell here how it falls and what changes.' + reward[1]],
        [won + '.button1']: GO_ON,
        ...(opt['morale'] === '1' && { [lost + '.text']: DEFEAT, [lost + '.button1']: GO_ON }),
      },
      select: spawn,
      entry: spawn,
    };
  },
};


export const START: Template = {
  id: 'START_D2E',
  games: ['D2E'],
  group: 'game',
  stem: ['Inicio', 'Start'],
  options: () => [{ kind: 'reveals', label: 'FIRST_TILES' }],
  make: ({ stem, at, reveals, n }) => {
    const e = 'Event' + stem;
    const [map, heroes, goal] = [e + n('_mapa', '_map'), e + n('_heroes', '_heroes'), e + n('_objetivo', '_goal')];
    const { next, after } = becomesStart();
    const say = placing(reveals, 'D2E');
    return {
      sections: [
        [e, { buttons: '1', event1: map, trigger: 'EventStart' }],
        [map, { ...on(at), buttons: '1', event1: heroes, add: reveals.join(' ') }],
        [heroes, { ...on(at), highlight: 'True', buttons: '1', event1: goal }],
        [goal, { buttons: '1', event1: next }],
      ],
      ...(after !== undefined && { after }),
      select: e,
      texts: {
        [e + '.text']: ['<i>Escribe aquí cómo llegan los héroes: dónde están, quién los envía y qué va mal.</i>', '<i>Write here how the heroes arrive: where they are, who sent them and what is wrong.</i>'],
        [e + '.button1']: GO_ON,
        [map + '.text']: ['<b>Preparación</b>' + (say[0] || '\n\nColoca las piezas como se indica.'), '<b>Setup</b>' + (say[1] || '\n\nPlace the tiles as indicated.')],
        [map + '.button1']: GO_ON,
        [heroes + '.text']: ['Coloca a los héroes en la casilla señalada o en las más cercanas.', 'Place the heroes on the marked space or the closest ones.'],
        [heroes + '.button1']: GO_ON,
        [goal + '.text']: ['<b>Objetivo</b>\n\nDi aquí qué hay que hacer para ganar y cómo se pierde.', '<b>Objective</b>\n\nSay here what must be done to win, and how it is lost.'],
        [goal + '.button1']: ['Empezar', 'Begin'],
      },
    };
  },
};

export const VILLAGER: Template = {
  id: 'VILLAGER',
  games: ['D2E'],
  group: 'game',
  stem: ['Aldeano', 'Villager'],
  options: () => [{ kind: 'choice', id: 'who', values: ['TokenVillagerMan', 'TokenVillagerWoman'] }, { kind: 'choice', id: 'gives', values: ['morale', 'coins', 'nothing', ...keyVariables()] }, APPEARS],
  make: ({ stem, at, opt, n }) => {
    const token = 'Token' + stem;
    const talk = 'Event' + stem + n('_hablar', '_talk');
    const gives = opt['gives'] ?? 'morale';
    const operations = { morale: '$%morale,+,1', coins: '$%gold,+,25', nothing: '' }[gives] ?? gives + ',=,1';
    const reward: Say = ({ morale: ['\n\nVuestra Moral sube en 1.', '\n\nYour Morale increases by 1.'], coins: ['\n\nLos héroes ganan 25 de oro.', '\n\nThe heroes gain 25 gold.'], nothing: ['', ''] } as Record<string, Say>)[gives] ?? ['\n\nOs entrega una llave.', '\n\nYou are handed a key.'];
    return {
      sections: [
        [token, { type: opt['who'] ?? 'TokenVillagerMan', ...on(at), buttons: '1', event1: talk }],
        [talk, { buttons: '1', event1: '', remove: token, ...(operations !== '' && { operations }) }],
      ],
      texts: {
        [token + '.text']: ['<i>Alguien se esconde aquí. Describe el miedo con un gesto.</i>', '<i>Someone is hiding here. Show the fear with a gesture.</i>'],
        [token + '.button1']: ['{action} Ayudar', '{action} Help'],
        [talk + '.text']: ['<i>«Escribe aquí lo que cuenta: algo que sirva para lo que viene.»</i>' + reward[0], '<i>“Write here what is said: something of use for what comes next.”</i>' + reward[1]],
        [talk + '.button1']: GO_ON,
      },
      select: token,
      pieces: [token],
    };
  },
};

export const GROUP: Template = {
  id: 'GROUP',
  games: ['D2E'],
  group: 'game',
  stem: ['Grupo', 'Group'],
  options: () => [{ kind: 'monsters', id: 'monster', none: false }, { kind: 'choice', id: 'figures', values: ['3/4/5', '2/3/4', '1/2/2', '1/1/2'] }, FOLLOWS],
  make: ({ stem, at, opt }) => {
    const spawn = 'Spawn' + stem;
    return {
      sections: group(spawn, opt['monster'] ?? '', at, opt['figures'] ?? '3/4/5', { buttons: '1', event1: '' }),
      texts: {
        [spawn + '.text']: ['<i>Describe aquí de dónde salen.</i>\n\nColoca el grupo de {type} en las casillas señaladas; la del borde rojo es la del líder.', '<i>Describe here where they come from.</i>\n\nPlace the {type} group on the marked spaces; the red one is the master\'s.'],
        [spawn + '.button1']: GO_ON,
      },
      select: spawn,
      entry: spawn,
    };
  },
};

export const ENDINGS: Template = {
  id: 'ENDINGS_D2E',
  games: ['D2E', 'DooM'],
  group: 'game',
  stem: ['Final', 'Ending'],
  options: () => [...(templateGame() === 'DooM' ? [] : [{ kind: 'toggle', id: 'gains', on: true } as const]), { kind: 'toggle', id: 'morale', on: eventOn('NoMorale') === undefined }, FOLLOWS],
  make: ({ stem, opt, n }) => {
    const e = 'Event' + stem;
    const [won, lost] = [e + n('_victoria', '_won'), e + n('_derrota', '_lost')];
    const gains = opt['gains'] === '1';
    const END: Say = ['Terminar', 'The end'];
    return {
      sections: [
        [won, { buttons: '1', event1: '', operations: (gains ? '$%xp,+,1 $%gold,+,50 $%fame,+,1 ' : '') + '$end,=,1' }],
        ...(opt['morale'] === '1' ? [[lost, { buttons: '1', event1: '', trigger: 'NoMorale', operations: '$end,=,1' }] as Section] : []),
      ],
      texts: {
        [won + '.text']: [
          '<b>Victoria</b>\n\nCuenta aquí qué han salvado.' + (gains ? '\n\nCada héroe recibe 1 PE. Los héroes ganan 50 de oro y 1 de fama.' : ''),
          '<b>Victory</b>\n\nTell here what was saved.' + (gains ? '\n\nEach hero gains 1 XP. The heroes gain 50 gold and 1 fame.' : ''),
        ],
        [won + '.button1']: END,
        ...(opt['morale'] === '1' && { [lost + '.text']: DEFEAT, [lost + '.button1']: END }),
      },
      select: won,
      entry: won,
    };
  },
};

export const SHOP: Template = {
  id: 'SHOP',
  games: ['D2E'],
  group: 'game',
  stem: ['Mercado', 'Market'],
  options: () => [{ kind: 'choice', id: 'act', values: ['act1', 'act2'] }, { kind: 'toggle', id: 'fame', on: true }, FOLLOWS],
  make: ({ stem, opt, n }) => {
    const e = 'Event' + stem;
    const [city, market, out] = [e + n('_ciudad', '_city'), e + n('_puestos', '_stalls'), e + n('_salir', '_leave')];
    const items = [1, 2, 3, 4, 5].map((i) => `QItem${stem}_${i}`);
    return {
      sections: [
        // The levels of fame say what the shop can hold; without them, only legendary items
        [e, { display: 'false', buttons: '1', event1: city, operations: (opt['fame'] === '1' ? '$%fameimpressive,=,2 $%famecelebrated,=,4 $%fameheroic,=,6 $%famelegendary,=,8 ' : '') + '$restock,=,1' }],
        [city, { buttons: '2', event1: market, event2: '' }],
        [market, { display: 'false', buttons: '1', event1: out, add: items.join(' ') }],
        // The shop is closed by the event its button leads to, before anything else
        [out, { display: 'false', buttons: '1', event1: city, remove: '#shop' }],
        ...items.map((item): Section => [item, { starting: 'False', traitpool: opt['act'] ?? 'act1' }]),
      ],
      texts: {
        [city + '.text']: ['<i>Describe aquí la ciudad, el campamento o el buhonero.</i>\n\nEs el momento de comprar y de gastar experiencia.', '<i>Describe the city, the camp or the pedlar here.</i>\n\nIt is the time to buy, and to spend experience.'],
        [city + '.button1']: ['Ir al mercado', 'Go to the market'],
        [city + '.button2']: ['Seguir el camino', 'Move on'],
        [market + '.button1']: ['Salir del mercado', 'Leave the market'],
      },
      select: city,
      entry: e,
    };
  },
};

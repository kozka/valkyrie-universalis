// DooM's templates, for the community's pack, as its missions in the store do these things. Not in Valkyrie.
import { OPEN_DOOM, opened, turned } from './descent.ts';
import { APPEARS, GO_ON, becomesStart, group, monsters, on, placing, type Ask, type Say, type Template, type TemplateOption } from './parts.ts';

const PICKS: Say = ['Un marine la recoge', 'A marine picks it up'];

export const START: Template = {
  id: 'START_DOOM',
  games: ['DooM'],
  group: 'game',
  stem: ['Inicio', 'Start'],
  options: () => [{ kind: 'reveals', label: 'FIRST_TILES' }, { kind: 'choice', id: 'frags', values: ['6', '5', '4'] }],
  make: ({ stem, at, opt, reveals, n }) => {
    const e = 'Event' + stem;
    const [setup, map, goal] = [e + n('_preparacion', '_setup'), e + n('_mapa', '_map'), e + n('_objetivo', '_goal')];
    const token = 'Token' + stem;
    const frags = Number(opt['frags'] ?? 6);
    const { next, after } = becomesStart();
    const say = placing(reveals, 'DooM');
    return {
      sections: [
        // The frags are the morale: NoMorale comes when it goes under 0
        [e, { buttons: '1', event1: setup, trigger: 'EventStart', operations: `$%morale,=,${frags - 1}` }],
        [setup, { buttons: '1', event1: map }],
        [token, { type: 'Token_DM_A_Teleport', ...on(at), buttons: '1', event1: '' }],
        [map, { ...on(at), highlight: 'True', buttons: '1', event1: goal, add: [...reveals, token].join(' ') }],
        [goal, { buttons: '1', event1: next }],
      ],
      ...(after !== undefined && { after }),
      select: e,
      texts: {
        [e + '.text']: ['<i>Escribe aquí dónde despiertan los marines y qué ha salido mal.</i>', '<i>Write here where the marines wake up and what went wrong.</i>'],
        [e + '.button1']: GO_ON,
        [setup + '.text']: ['<b>Preparación</b>\n\nCada marine forma su mazo con el juego UAC y dos armas iniciales distintas, y roba 3 cartas. Con menos de 4 marines, usad las cartas de pelotón.', '<b>Setup</b>\n\nEach marine builds a deck with the UAC set and two different starting weapons, and draws 3 cards. With fewer than 4 marines, use the squad cards.'],
        [setup + '.button1']: GO_ON,
        [token + '.text']: ACTIVE,
        [token + '.button1']: GO_ON,
        [map + '.text']: ['Los marines empiezan en el teletransportador o a su lado.' + say[0], 'The marines start on the teleporter or next to it.' + say[1]],
        [map + '.button1']: GO_ON,
        [goal + '.text']: [`<b>Objetivo</b>\n\nDi aquí qué hay que hacer para ganar.\n\nEl invasor gana con ${frags} frags.`, `<b>Objective</b>\n\nSay here what must be done to win.\n\nThe invader wins with ${frags} frags.`],
        [goal + '.button1']: ['Empezar', 'Begin'],
      },
    };
  },
};

const ACTIVE: Say = ['Un teletransportador activo: aquí pueden reaparecer los marines.', 'An active teleporter: marines can respawn here.'];
const COLOURS: Record<string, { named: Say; red: Say }> = {
  blue: { named: ['azul', 'blue'], red: ['azul', 'blue'] },
  yellow: { named: ['amarillo', 'yellow'], red: ['amarilla', 'yellow'] },
  red: { named: ['rojo', 'red'], red: ['roja', 'red'] },
};

export const PORTAL: Template = {
  id: 'PORTAL',
  games: ['DooM'],
  group: 'game',
  stem: ['Portal', 'Portal'],
  options: () => [
    { kind: 'choice', id: 'colour', values: ['blue', 'yellow', 'red'] },
    { kind: 'monsters', id: 'monster', none: false },
    { kind: 'monsters', id: 'monster2', none: true },
    { kind: 'choice', id: 'figures', values: ['1/2/2/3', '2/3/3/4', '3/3/3/3', '1/1/1/2'] },
    APPEARS,
  ],
  make: ({ stem, at, opt }) => {
    const token = 'Token' + stem;
    const opens = 'Event' + stem;
    const colour = opt['colour'] ?? 'blue';
    const [es, en] = COLOURS[colour]!.named;
    const kinds = [opt['monster'] ?? '', opt['monster2'] ?? ''].filter((m) => m !== '');
    const spawns = kinds.map((_, i) => 'Spawn' + stem + (kinds.length === 1 ? '' : '_' + 'AB'[i]!));
    const texts: Record<string, Say> = {
      [token + '.text']: [`Un portal ${es} crepita. Pulsadlo en cuanto un marine tenga línea de visión con él.`, `A ${en} portal crackles. Press it as soon as a marine has line of sight to it.`],
      [token + '.button1']: ['Un marine lo ve: ¡se abre!', 'A marine sees it: it opens!'],
    };
    for (const spawn of spawns) {
      texts[spawn + '.text'] = [
        `<b>¡Se abre el portal ${es}!</b>\n\nColocad el grupo de {type} en las casillas marcadas o, si no caben, en las libres más cercanas.`,
        `<b>The ${en} portal opens!</b>\n\nPlace the {type} group on the marked spaces or, if they do not fit, on the closest empty ones.`,
      ];
      texts[spawn + '.button1'] = GO_ON;
    }
    const type = `Token_DM_${colour[0]!.toUpperCase()}${colour.substring(1)}_Portal_A`;
    return {
      sections: [
        [token, { type, ...on(at), buttons: '1', event1: opens, buttoncolor1: 'red' }],
        [opens, { display: 'false', buttons: '1', event1: spawns.join(' '), remove: token, ...(spawns.length > 1 && { randomevents: 'True' }) }],
        ...spawns.flatMap((spawn, i) => group(spawn, kinds[i]!, at, opt['figures'] ?? '1/2/2/3', { buttons: '1', event1: '' })),
      ],
      texts,
      select: token,
      pieces: [token],
    };
  },
};

export const CARD_DOOR: Template = {
  id: 'CARD_DOOR',
  games: ['DooM'],
  group: 'game',
  stem: ['Laboratorio', 'Lab'],
  options: () => [{ kind: 'choice', id: 'colour', values: ['yellow', 'blue', 'red'] }, { kind: 'toggle', id: 'upright', on: false }, { kind: 'reveals' }, { kind: 'monsters', id: 'monsters', none: true }, APPEARS],
  make: (ask) => {
    const { stem, at, opt, n } = ask;
    const colour = opt['colour'] ?? 'yellow';
    const [es, en] = COLOURS[colour]!.red;
    const door = 'Door' + stem;
    const card = 'Token' + stem + n('_tarjeta', '_card');
    const taken = 'Event' + stem + n('_tarjeta', '_card');
    const open = 'Event' + stem + n('_abrir', '_open');
    const has = n('tarjeta_', 'card_') + stem;
    const behind = opened(open, door, ask);
    return {
      sections: [
        [door, { ...on(at), ...turned(opt), color: colour, buttons: '1', event1: open, event1Condition: `VarOperation:${has},==,1` }],
        // Beside the door, for the author to put it where it is found
        [card, { type: 'Token_DM1_Objective', ...on({ x: at.x - 3, y: at.y }), buttons: '1', event1: taken }],
        [taken, { buttons: '1', event1: '', remove: card, operations: has + ',=,1' }],
        ...behind.sections,
      ],
      texts: {
        [door + '.text']: [`Una puerta con un lector de tarjetas. Solo se abre con la tarjeta ${es}.`, `A door with a card reader. Only the ${en} keycard opens it.`],
        [door + '.button1']: OPEN_DOOM,
        [card + '.text']: [`Una tarjeta de acceso ${es}.`, `A ${en} keycard.`],
        [card + '.button1']: PICKS,
        [taken + '.text']: [`Tenéis la tarjeta ${es}: ya podéis abrir su puerta.`, `You have the ${en} keycard: you can now open its door.`],
        [taken + '.button1']: GO_ON,
        ...behind.texts,
      },
      select: door,
      pieces: [door, card],
    };
  },
};

/** A token a marine takes as they pass: it goes, and the app says what it gives. */
function picked(id: string, stem: Say, option: TemplateOption[], type: (opt: Ask['opt']) => string, text: Say, press: Say, given: Say): Template {
  return {
    id,
    games: ['DooM'],
    group: 'game',
    stem,
    options: () => [...option, APPEARS],
    make: ({ stem: name, at, opt, n }) => {
      const token = 'Token' + name;
      const taken = 'Event' + name + n('_coger', '_take');
      return {
        sections: [
          [token, { type: type(opt), ...on(at), buttons: '1', event1: taken }],
          [taken, { buttons: '1', event1: '', remove: token }],
        ],
        texts: { [token + '.text']: text, [token + '.button1']: press, [taken + '.text']: given, [taken + '.button1']: GO_ON },
        select: token,
        pieces: [token],
      };
    },
  };
}

export const MEDKIT = picked(
  'MEDKIT',
  ['Botiquin', 'Medkit'],
  [],
  () => 'Token_DM_MedPack',
  ['Un botiquín de emergencia. Lo recoge el marine que pasa por su casilla.', 'An emergency health pack. A marine who moves through its space picks it up.'],
  ['Un marine lo recoge', 'A marine picks it up'],
  ['Ese marine retira 5 de daño de su carta.', 'That marine recovers 5 damage.'],
);

const WEAPONS = ['Chainsaw', 'CombatShotgun', 'SuperShotgun', 'BurstRifle', 'HeavyAssaultRifle', 'StaticRifle', 'PlasmaRifle', 'Chaingun', 'RocketLauncher', 'GaussCannon', 'BFG9000'];

export const WEAPON = picked(
  'WEAPON',
  ['Arma', 'Weapon'],
  [{ kind: 'choice', id: 'weapon', values: WEAPONS }],
  (opt) => 'Token_DM_' + (opt['weapon'] ?? WEAPONS[0]),
  ['Un arma en el suelo. La recoge el marine que pasa por su casilla, sin gastar movimiento.', 'A weapon on the floor. A marine who moves through its space picks it up, at no movement cost.'],
  PICKS,
  ['El marine que la recoge baraja sus cartas y las pone boca abajo encima de su mazo de acción.', 'The marine who picks it up shuffles its cards and places them facedown on top of their action deck.'],
);

export const TELEPORTER: Template = {
  id: 'TELEPORTER',
  games: ['DooM'],
  group: 'game',
  stem: ['Teletransportador', 'Teleporter'],
  options: () => [APPEARS],
  make: ({ stem, at, n }) => {
    const off = 'Token' + stem + n('_apagado', '_off');
    const lit = 'Token' + stem;
    const enters = 'Event' + stem + n('_encender', '_on');
    return {
      sections: [
        [off, { type: 'Token_DM_I_Teleport', ...on(at), buttons: '1', event1: enters }],
        [lit, { type: 'Token_DM_A_Teleport', ...on(at), buttons: '1', event1: '' }],
        [enters, { buttons: '1', event1: '', add: lit, remove: off }],
      ],
      texts: {
        [off + '.text']: ['Un teletransportador apagado. Se enciende cuando un marine entra en su casilla.', 'A teleporter, powered down. It turns on when a marine enters its space.'],
        [off + '.button1']: ['Un marine ha entrado', 'A marine has entered'],
        [enters + '.text']: ['El teletransportador se enciende: desde ahora los marines pueden reaparecer aquí.', 'The teleporter powers up: from now on, marines can respawn here.'],
        [enters + '.button1']: GO_ON,
        [lit + '.text']: ACTIVE,
        [lit + '.button1']: GO_ON,
      },
      select: off,
      pieces: [off],
    };
  },
};

export const CONSOLE: Template = {
  id: 'CONSOLE',
  games: ['DooM'],
  group: 'game',
  stem: ['Consola', 'Console'],
  options: () => [{ kind: 'choice', id: 'steps', values: ['2', '1', '3', '4'] }, APPEARS],
  make: ({ stem, at, opt, n }) => {
    const token = 'Token' + stem;
    const step = 'Event' + stem + n('_avance', '_step');
    const done = 'Event' + stem + n('_hecha', '_done');
    const left = 'Event' + stem + n('_falta', '_left');
    const count = n('avances_', 'steps_') + stem;
    const steps = opt['steps'] ?? '2';
    return {
      sections: [
        [token, { type: 'Token_DM1_Objective', ...on(at), buttons: '1', event1: step }],
        // Its button does the first that can be done: finished, or one more step
        [step, { display: 'false', buttons: '1', event1: `${done} ${left}`, operations: count + ',+,1' }],
        [done, { buttons: '1', event1: '', remove: token, vartests: `VarOperation:${count},>=,${steps}` }],
        [left, { buttons: '1', event1: '' }],
      ],
      texts: {
        [token + '.text']: [
          `Describe aquí la consola, la válvula o el generador.\n\nUn marine adyacente puede, una vez en su activación, descartar 1 carta de acción para hacer 1 avance. Avances que hacen falta: ${steps}.`,
          `Describe the console, the valve or the generator here.\n\nOnce during their activation, an adjacent marine may discard 1 action card to make 1 step of progress. Steps needed: ${steps}.`,
        ],
        [token + '.button1']: ['Un marine ha descartado una carta', 'A marine has discarded a card'],
        [done + '.text']: ['¡Hecho! Cuenta aquí qué se pone en marcha.', 'Done! Tell here what starts up.'],
        [done + '.button1']: GO_ON,
        [left + '.text']: [`Avance hecho: {var:${count}} de ${steps}.`, `Step made: {var:${count}} of ${steps}.`],
        [left + '.button1']: GO_ON,
      },
      select: token,
      pieces: [token],
    };
  },
};

// Mansions of Madness' templates. Not in Valkyrie.
import { APPEARS, FAIL, FOLLOWS, GO_ON, PASS, act, becomesStart, eventOn, events, gain, group, keyVariables, lockButtons, monsters, on, place, placing, test, type Ask, type Say, type Section, type Template } from './parts.ts';

const SKILLS = ['strength', 'agility', 'observation', 'lore', 'influence', 'will'];

export const EXPLORE: Template = {
  id: 'EXPLORE',
  games: ['MoM'],
  group: 'game',
  stem: ['Sala', 'Room'],
  options: () => [{ kind: 'choice', id: 'lock', values: ['none', 'force', 'key', 'both'] }, { kind: 'reveals' }, { kind: 'monsters', id: 'monsters', none: true }, APPEARS],
  make: ({ stem, said, at, opt, reveals, n }) => {
    const token = 'Token' + stem;
    const e = 'Event' + stem;
    const open = e + n('_abrir', '_open');
    const force = e + n('_forzar', '_force');
    const holds = e + n('_aguanta', '_holds');
    const enter = e + n('_entrar', '_enter');
    const key = n('llave_', 'key_') + stem;
    const group = monsters(opt['monsters'] ?? '', stem, at, 'MoM');
    const locked = lockButtons(opt['lock'] ?? 'none', { open, force, key });
    const say = placing(reveals, 'MoM');
    const texts: Record<string, Say> = {
      [token + '.text']:
        opt['lock'] === 'none' ? ['Una puerta entornada. Describe aquí lo que se ve o se oye desde fuera.', 'A door left ajar. Describe here what can be seen or heard from outside.'] : ['Una puerta cerrada con llave. Describe aquí cómo es.', 'A locked door. Describe here what it is like.'],
      [open + '.text']: [`<b>${said}</b>\nDescribe aquí la sala: lo primero que se ve, un olor, algo fuera de sitio.${say[0]}`, `<b>${said}</b>\nDescribe the room here: what is seen first, a smell, something out of place.${say[1]}`],
      [open + '.button1']: GO_ON,
      [enter + '.text']: [gain('Tienes la oportunidad de moverte 1 espacio hacia la zona explorada'), gain('You may move 1 space into the explored area')],
      [enter + '.button1']: GO_ON,
      ...group.texts,
    };
    locked.labels.forEach((label, i) => (texts[`${token}.button${i + 1}`] = label === 'open' ? [act + 'Explorar', act + 'Explore'] : label === 'force' ? [act + 'Forzar la puerta', act + 'Force the door'] : [act + 'Abrir con la llave', act + 'Use the key']));
    const sections: Section[] = [[token, { type: 'TokenExplore', ...on(at), ...locked.data }]];
    if (locked.labels.includes('force')) {
      sections.push([force, { buttons: '2', quota: '3', event1: open, event2: holds }], [holds, { buttons: '1', event1: '' }]);
      texts[force + '.text'] = [
        `Embistes la puerta.${test('strength', '')}\n<color=#7D90A6>Nota: los éxitos se acumulan entre intentos; la puerta cede con 3.</color>`,
        `You throw yourself at the door.${test('strength', '')}\n<color=#7D90A6>Note: successes add up between attempts; the door gives way with 3.</color>`,
      ];
      texts[force + '.button1'] = texts[force + '.button2'] = ['Confirmar', 'Confirm'];
      texts[holds + '.text'] = ['La puerta cruje, pero aguanta.', 'The door creaks, but it holds.'];
      texts[holds + '.button1'] = GO_ON;
    }
    sections.push([open, { ...on(at), buttons: '1', event1: enter, remove: token, add: reveals.join(' ') }], [enter, { ...on(at), buttons: '1', event1: group.event }], ...group.sections);
    return { sections, texts, select: token, pieces: [token] };
  },
};

const isKey = (gives: string) => /^(llave|key)_/.test(gives);

/** What finding it gives, said as the store's scenarios say it. */
function rewardText(gives: string, item: string): Say {
  if (gives === 'nothing') return ['', ''];
  if (gives === 'clue') return ['\n\n' + gain('Ganas 1{clue}'), '\n\n' + gain('Gain 1{clue}')];
  if (gives === 'item') return ['\n\n' + gain(`Ganas {c:${item}}`), '\n\n' + gain(`Gain {c:${item}}`)];
  return ['\n\n' + gain('Habéis encontrado la llave'), '\n\n' + gain('You have found the key')];
}

export const SEARCH: Template = {
  id: 'SEARCH',
  games: ['MoM'],
  group: 'game',
  stem: ['Escritorio', 'Desk'],
  options: () => [
    { kind: 'choice', id: 'test', values: ['none', ...SKILLS] },
    { kind: 'choice', id: 'gives', values: ['clue', 'item', 'nothing', ...keyVariables()] },
    APPEARS,
  ],
  make: ({ stem, at, opt, n }) => {
    const token = 'Token' + stem;
    const e = 'Event' + stem;
    const skill = opt['test'] ?? 'none';
    const gives = opt['gives'] ?? 'clue';
    const item = 'QItem' + stem;
    const found = e + n('_exito', '_found');
    const roll = e + n('_tirada', '_test');
    const nothing = e + n('_fallo', '_nothing');
    const reward = rewardText(gives, item);
    const texts: Record<string, Say> = {
      [token + '.text']: ['Describe aquí lo que hay: un escritorio, un cuerpo, una caja…', 'Describe here what there is: a desk, a body, a box…'],
      [token + '.button1']: [act + 'Registrar', act + 'Search'],
      [found + '.text']: ['Cuenta aquí lo que encuentra y qué tiene que ver con la historia.' + reward[0], 'Tell here what is found and what it has to do with the story.' + reward[1]],
      [found + '.button1']: GO_ON,
    };
    const sections: Section[] = [[token, { type: 'TokenSearch', ...on(at), buttons: '1', event1: skill === 'none' ? found : roll }]];
    if (skill !== 'none') {
      sections.push([roll, { buttons: '2', event1: found, event2: nothing, buttoncolor1: 'green', buttoncolor2: 'red' }]);
      texts[roll + '.text'] = [`Di aquí qué tiene de difícil.${test(skill, ':1')}`, `Say here what is hard about it.${test(skill, ':1')}`];
      texts[roll + '.button1'] = PASS;
      texts[roll + '.button2'] = FAIL;
    }
    sections.push([found, { buttons: '1', event1: '', remove: token, ...(gives === 'item' && { add: item }), ...(isKey(gives) && { operations: gives + ',=,1' }) }]);
    if (skill !== 'none') {
      sections.push([nothing, { buttons: '1', event1: '' }]);
      texts[nothing + '.text'] = ['No encuentra nada. La ficha sigue ahí para volver a intentarlo.', 'Nothing is found. The token stays there to try again.'];
      texts[nothing + '.button1'] = GO_ON;
    }
    if (gives === 'item') sections.push([item, { starting: 'False', traits: 'common' }]);
    return { sections, texts, select: token, pieces: [token] };
  },
};

export const PERSON: Template = {
  id: 'PERSON',
  games: ['MoM'],
  group: 'game',
  stem: ['Testigo', 'Witness'],
  options: () => [
    { kind: 'choice', id: 'who', values: ['TokenWhiteMan', 'TokenGreyMan', 'TokenWhiteWoman', 'TokenPurpleWoman'] },
    { kind: 'choice', id: 'topics', values: ['2', '3', '4'] },
    APPEARS,
  ],
  make: ({ stem, at, opt, n }) => {
    const token = 'Token' + stem;
    const talk = 'Event' + stem + n('_hablar', '_talk');
    const count = Number(opt['topics'] ?? 2);
    const topics = Array.from({ length: count }, (_, i) => 'Event' + stem + n('_tema', '_topic') + (i + 1));
    const data: Record<string, string> = { buttons: String(count + 1), [`event${count + 1}`]: '' };
    const texts: Record<string, Say> = {
      [token + '.text']: ['Describe aquí a la persona con un gesto: qué hace con las manos, a dónde mira.', 'Describe the person here with a gesture: what the hands do, where the eyes go.'],
      [token + '.button1']: [act + 'Hablar', act + 'Talk'],
      [talk + '.text']: ['«¿Qué quieren saber?»', '“What do you want to know?”'],
      [`${talk}.button${count + 1}`]: ['Despedirse', 'Say goodbye'],
    };
    topics.forEach((topic, i) => {
      data[`event${i + 1}`] = topic;
      texts[`${talk}.button${i + 1}`] = [`Preguntar por… (${i + 1})`, `Ask about… (${i + 1})`];
      texts[topic + '.text'] = [`«Escribe aquí lo que cuenta sobre el tema ${i + 1}.»`, `“Write here what is said about topic ${i + 1}.”`];
      texts[topic + '.button1'] = ['Preguntar otra cosa', 'Ask something else'];
    });
    return {
      sections: [[token, { type: opt['who'] ?? 'TokenWhiteMan', ...on(at), buttons: '1', event1: talk }], [talk, data], ...topics.map((topic): Section => [topic, { buttons: '1', event1: talk }])],
      texts,
      select: talk,
      pieces: [token],
    };
  },
};

export const ENDINGS: Template = {
  id: 'ENDINGS',
  games: ['MoM'],
  group: 'game',
  stem: ['Final', 'Ending'],
  options: () => [{ kind: 'toggle', id: 'eliminated', on: eventOn('Eliminated') === undefined }],
  make: ({ stem, opt, n }) => {
    const e = 'Event' + stem;
    const won = e + n('_victoria', '_won');
    const lost = e + n('_derrota', '_lost');
    const gone = e + n('_eliminado', '_eliminated');
    const ending = { buttons: '1', event1: '', operations: '$end,=,1' };
    const END: Say = ['Terminar', 'The end'];
    return {
      sections: [[won, ending], [lost, ending], ...(opt['eliminated'] === '1' ? [[gone, { ...ending, trigger: 'Eliminated' }] as Section] : [])],
      texts: {
        [won + '.text']: ['<b>Epílogo</b>\n\nCuenta aquí cómo se salvan y qué queda sin explicar.\n\n<b>Habéis ganado.</b>', '<b>Epilogue</b>\n\nTell here how they are saved and what is left unexplained.\n\n<b>You have won.</b>'],
        [won + '.button1']: END,
        [lost + '.text']: ['<b>Epílogo</b>\n\nCuenta aquí qué ocurre porque no llegaron a tiempo.\n\n<b>Habéis perdido.</b>', '<b>Epilogue</b>\n\nTell here what happens because they were too late.\n\n<b>You have lost.</b>'],
        [lost + '.button1']: END,
        ...(opt['eliminated'] === '1' && {
          [gone + '.text']: ['<b>Epílogo</b>\n\nUno de los vuestros no volverá. Cuenta aquí lo que hacen los demás.\n\n<b>Habéis perdido.</b>', '<b>Epilogue</b>\n\nOne of you will not come back. Tell here what the others do.\n\n<b>You have lost.</b>'] as Say,
          [gone + '.button1']: END,
        }),
      },
      select: won,
    };
  },
};


export const START: Template = {
  id: 'START_MOM',
  games: ['MoM'],
  group: 'game',
  stem: ['Inicio', 'Start'],
  options: () => [{ kind: 'reveals', label: 'FIRST_TILES' }, { kind: 'choice', id: 'clues', values: ['2', '1', '0'] }],
  make: ({ stem, at, opt, reveals, n }) => {
    const e = 'Event' + stem;
    const [tiles, people, tokens] = [e + n('_modulo', '_tile'), e + n('_investigadores', '_investigators'), e + n('_fichas', '_tokens')];
    const token = 'Token' + stem;
    const { next, after } = becomesStart();
    const say = placing(reveals.filter((r) => r.startsWith('Tile')), 'MoM');
    const clues = opt['clues'] ?? '2';
    const begins: Say = clues === '0' ? ['Empezáis sin Pistas', 'You start with no Clues'] : [`Cada investigador comienza con ${clues}{clue}`, `Each investigator starts with ${clues}{clue}`];
    return {
      sections: [
        [e, { display: 'false', buttons: '1', event1: tiles, trigger: 'EventStart', operations: '$mythosFlavor,=,1 $mythosIndoors,=,1' }],
        [tiles, { ...on(at), buttons: '1', event1: people, add: reveals.join(' ') }],
        [token, { type: 'TokenInvestigators', ...on(at), display: 'false', buttons: '0' }],
        [people, { ...on(at), buttons: '1', event1: tokens, add: token }],
        [tokens, { ...on(at), buttons: '1', event1: next, remove: token }],
      ],
      ...(after !== undefined && { after }),
      select: tiles,
      texts: {
        [tiles + '.text']: ['Describe aquí el lugar al que llegan los investigadores.' + (say[0] || '\n\n' + place('Coloca el módulo inicial')), 'Describe here the place the investigators arrive at.' + (say[1] || '\n\n' + place('Place the starting tile'))],
        [tiles + '.button1']: GO_ON,
        [people + '.text']: [`Cuenta aquí qué saben ya y qué traen consigo.\n\n${place('Coloca a los investigadores en el lugar señalado')}\n${gain(begins[0])}`, `Tell here what they already know and what they bring.\n\n${place('Place the investigators as indicated')}\n${gain(begins[1])}`],
        [people + '.button1']: GO_ON,
        [tokens + '.text']: [place('Coloca las fichas en los lugares señalados'), place('Place the tokens as indicated')],
        [tokens + '.button1']: ['Empezar', 'Begin'],
      },
    };
  },
};

export const MYTHOS: Template = {
  id: 'MYTHOS',
  games: ['MoM'],
  group: 'game',
  stem: ['Mitos', 'Mythos'],
  options: () => [
    { kind: 'choice', id: 'time', values: ['120', '90', '180'] },
    { kind: 'toggle', id: 'defeat', on: true },
  ],
  make: ({ stem, opt, n }) => {
    const e = 'Event' + stem;
    const v = stem[0]!.toLowerCase() + stem.substring(1);
    const [level, minor, major, deadly, warned, last] = [v + n('Nivel', 'Level'), v + n('Menor', 'Minor'), v + n('Mayor', 'Major'), v + n('Mortal', 'Deadly'), v + n('Aviso', 'Warned'), v + n('Fin', 'End')];
    // The community guide's rounds: the deadly ones at 20 less the investigators in 2 or 3 hours, sooner in shorter games
    const rounds = { 90: 15, 120: 17, 180: 20 }[Number(opt['time'] ?? 120)] ?? 17;
    const { next, after } = becomesStart();
    const silent = { display: 'false', buttons: '0', trigger: 'EndRound' };
    const from = (round: string, under: number) => `VarOperation:#round,>=,${round} VarTestsLogicalOperator:AND VarOperation:${level},<,${under}`;
    const defeat = opt['defeat'] === '1';
    const [warning, over] = [e + n('_aviso', '_warning'), e + n('_derrota', '_defeat')];
    return {
      sections: [
        [
          e,
          {
            display: 'false',
            buttons: '1',
            event1: next,
            trigger: 'EventStart',
            operations:
              `$mythosFlavor,=,1 $mythosIndoors,=,1 ${deadly},=,${rounds} ${deadly},-,#heroes ${major},=,${deadly} ${major},/,2 ${minor},=,${major} ${minor},/,2` +
              (defeat ? ` ${last},=,${deadly} ${last},+,2` : ''),
          },
        ],
        [e + n('_menores', '_minor'), { ...silent, vartests: from(minor, 1), operations: `$mythosMinor,=,1 ${level},=,1` }],
        [e + n('_mayores', '_major'), { ...silent, vartests: from(major, 2), operations: `$mythosFlavor,=,0 $mythosMinor,=,0 $mythosMajor,=,1 ${level},=,2` }],
        [e + n('_mortales', '_deadly'), { ...silent, vartests: from(deadly, 3), operations: `$mythosFlavor,=,0 $mythosMinor,=,0 $mythosMajor,=,0 $mythosDeadly,=,1 ${level},=,3` }],
        ...(defeat
          ? ([
              [warning, { buttons: '1', event1: '', trigger: 'EndRound', vartests: `VarOperation:#round,>=,${deadly} VarTestsLogicalOperator:AND VarOperation:${warned},==,0`, operations: warned + ',=,1' }],
              // After the warning: the last of a trigger's events goes first
              [over, { buttons: '1', event1: '', trigger: 'EndRound', vartests: `VarOperation:#round,>=,${last}`, operations: '$end,=,1' }],
            ] as Section[])
          : []),
      ],
      ...(after !== undefined && { after }),
      select: defeat ? warning : e,
      texts: defeat
        ? {
            [warning + '.text']: ['Algo cambia: una luz, un ruido, el aire. Deja claro aquí que se acaba el tiempo.\n\n<color=#FF8C00>⚠ Quedan dos rondas ⚠</color>', 'Something changes: a light, a noise, the air. Make it clear here that time is running out.\n\n<color=#FF8C00>⚠ Two rounds left ⚠</color>'],
            [warning + '.button1']: GO_ON,
            [over + '.text']: ['<b>Epílogo</b>\n\nCuenta aquí lo que ocurre porque no llegaron a tiempo.\n\n<b>Habéis perdido.</b>', '<b>Epilogue</b>\n\nTell here what happens because they were too late.\n\n<b>You have lost.</b>'],
            [over + '.button1']: ['Terminar', 'The end'],
          }
        : {},
    };
  },
};

export const PUZZLE: Template = {
  id: 'PUZZLE_MOM',
  games: ['MoM'],
  group: 'game',
  stem: ['Mecanismo', 'Mechanism'],
  options: () => [{ kind: 'choice', id: 'puzzle', values: ['code', 'image', 'slide'] }, { kind: 'choice', id: 'skill', values: ['lore', 'observation', 'agility', 'influence', 'strength', 'will'] }, { kind: 'choice', id: 'gives', values: ['clue', 'item', 'nothing', ...keyVariables()] }, APPEARS],
  make: ({ stem, at, opt, n }) => {
    const token = 'Token' + stem;
    const e = 'Event' + stem;
    const puzzle = 'Puzzle' + stem;
    const solved = e + n('_resuelto', '_solved');
    const kind = opt['puzzle'] ?? 'code';
    const skill = `{${opt['skill'] ?? 'lore'}}`;
    const gives = opt['gives'] ?? 'clue';
    const item = 'QItem' + stem;
    const reward = rewardText(gives, item);
    const sizes: Record<string, Record<string, string>> = {
      code: { class: 'code', puzzlelevel: '3', puzzlealtlevel: '4' },
      image: { class: 'image', image: 'PuzzleOldJournal', puzzlelevel: '3', puzzlealtlevel: '3' },
      slide: { class: 'slide', puzzlelevel: '5' },
    };
    const called: Say = { code: ['Rompecabezas de código', 'Code puzzle'], image: ['Rompecabezas de mosaico', 'Tile puzzle'], slide: ['Rompecabezas de mecanismo', 'Lock puzzle'] }[kind as 'code' | 'image' | 'slide'] as unknown as Say;
    return {
      sections: [
        [token, { type: 'TokenInteract', ...on(at), buttons: '1', event1: e }],
        [e, { buttons: '1', event1: puzzle }],
        [puzzle, { ...sizes[kind], skill, buttons: '1', event1: solved, display: 'false' }],
        [solved, { buttons: '1', event1: '', remove: token, ...(gives === 'item' && { add: item }), ...(isKey(gives) && { operations: gives + ',=,1' }) }],
        ...(gives === 'item' ? [[item, { starting: 'False', traits: 'common' }] as Section] : []),
      ],
      texts: {
        [token + '.text']: ['Describe aquí el mecanismo, la caja o las notas rotas.', 'Describe the mechanism, the box or the torn notes here.'],
        [token + '.button1']: [act + 'Intentarlo', act + 'Try it'],
        [e + '.text']: [
          `Di aquí qué hay que conseguir.\n\n<i>${called[0]}:</i> tienes tantos pasos como tu ${skill}, más 1 por cada {clue} que gastes. Si te quedas sin pasos, pulsa Cerrar: lo hecho se guarda.`,
          `Say here what is to be achieved.\n\n<i>${called[1]}:</i> you have as many steps as your ${skill}, plus 1 for each {clue} you spend. When you run out, press Close: your progress is kept.`,
        ],
        [e + '.button1']: ['Empezar', 'Begin'],
        [puzzle + '.button1']: GO_ON,
        [solved + '.text']: ['Cuenta aquí lo que se abre, se mueve o se entiende.' + reward[0], 'Tell here what opens, moves or makes sense.' + reward[1]],
        [solved + '.button1']: GO_ON,
      },
      select: token,
      pieces: [token],
    };
  },
};

export const LAST_BOSS: Template = {
  id: 'BOSS_MOM',
  games: ['MoM'],
  group: 'game',
  stem: ['Criatura', 'Creature'],
  options: () => [{ kind: 'monsters', id: 'monster', none: false }, { kind: 'choice', id: 'vigour', values: ['3', '2', '4', '5'] }, { kind: 'toggle', id: 'ends', on: true }, FOLLOWS],
  make: ({ stem, said, at, opt, n }) => {
    const own = 'CustomMonster' + stem;
    const spawn = 'Spawn' + stem;
    const won = 'Event' + stem + n('_derrotada', '_defeated');
    const ends = opt['ends'] === '1';
    return {
      sections: [
        [own, { base: opt['monster'] ?? '', health: '2', healthperhero: opt['vigour'] ?? '3' }],
        [spawn, { monster: own, ...on(at), buttons: '1', event1: '' }],
        [won, { buttons: '1', event1: '', trigger: 'Defeated' + spawn, ...(ends && { operations: '$end,=,1' }) }],
      ],
      texts: {
        [own + '.monstername']: [said, said],
        [own + '.info']: ['Escribe aquí qué es y qué tiene de especial.', 'Write here what it is and what sets it apart.'],
        [spawn + '.text']: ['Describe aquí cómo aparece. Que se note que esto es el final.\n\n' + place('Coloca {type} en el lugar señalado'), 'Describe here how it appears. Let them feel this is the end.\n\n' + place('Place {type} as indicated')],
        [spawn + '.button1']: GO_ON,
        [won + '.text']: ends ? ['<b>Epílogo</b>\n\nCuenta aquí cómo cae y qué queda después.\n\n<b>Habéis ganado.</b>', '<b>Epilogue</b>\n\nTell here how it falls and what is left.\n\n<b>You have won.</b>'] : ['Cuenta aquí cómo cae y qué cambia.', 'Tell here how it falls and what changes.'],
        [won + '.button1']: ends ? ['Terminar', 'The end'] : GO_ON,
      },
      select: spawn,
      entry: spawn,
    };
  },
};

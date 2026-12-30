// The screens every game has: a prologue, a scene, a letter… Not in Valkyrie.
import { APPEARS, FOLLOWS, GO_ON, eventOn, events, group, num, on, place, templateGame, type Ask, type Made, type Placeholder, type Say, type Section, type Template } from './parts.ts';

const BACK = 'img/fondo_negro.png';

/** An element of the screen, measured in heights of it from its centre, so the same on every screen; all fit in 4:3. */
function ui(x: number, y: number, size: number, more: Record<string, string>): Record<string, string> {
  return { xposition: num(x), yposition: num(y), size: num(size), vunits: 'True', display: 'false', buttons: '0', ...more };
}

const button = (x: number, y: number, event: string, colour = '#E8C872') =>
  ui(x, y, 0.07, { buttons: '1', event1: event, textsize: '0.9', textaspect: '5', textcolor: colour, textbackgroundcolor: '#000000C0', border: 'True' });
const backdrop = { image: BACK, xposition: '0', yposition: '0', size: '1.35', display: 'false', buttons: '0' };
const black: Placeholder = { file: BACK, width: 160, height: 90, colour: '#0C0B0A', says: false };

/** The events that show a screen and take it away, and what comes before and after them. */
function shown(stem: string, elements: Section[], opt: Record<string, string>, n: Ask['n']): { sections: Section[]; after?: () => void; end: string } {
  const show = 'Event' + stem;
  const end = show + n('_fin', '_end');
  const all = elements.map(([name]) => name).join(' ');
  const start = opt['start'] === '1' ? eventOn('EventStart') : undefined;
  return {
    end,
    sections: [
      [show, { display: 'false', buttons: '0', add: all, ...(opt['start'] === '1' && { trigger: 'EventStart' }) }],
      ...elements,
      [end, { display: 'false', buttons: '1', event1: start?.sectionName ?? '', remove: all, ...(opt['ends'] === '1' && { operations: '$end,=,1' }) }],
    ],
    // What the scenario began with comes after the screen
    ...(start !== undefined && { after: () => void (start.trigger = '') }),
  };
}

export const PROLOGUE: Template = {
  id: 'PROLOGUE',
  games: ['MoM', 'D2E', 'DooM'],
  group: 'screens',
  stem: ['Prologo', 'Prologue'],
  options: () => [{ kind: 'toggle', id: 'start', on: true }],
  make: ({ stem, opt, n }) => {
    const u = 'UI' + stem;
    const file = `img/${stem}.png`;
    const elements: Section[] = [
      [u + n('_fondo', '_back'), backdrop],
      [u + n('_imagen', '_picture'), ui(-0.335, -0.02, 0.6, { image: file })],
      [u + n('_texto', '_text'), ui(0.33, -0.05, 0.62, { textsize: '0.85', textaspect: '1' })],
    ];
    const screen = shown(stem, [...elements, [u + n('_seguir', '_next'), button(0.33, 0.345, 'Event' + stem + n('_fin', '_end'))]], opt, n);
    return {
      ...screen,
      select: u + n('_texto', '_text'),
      pictures: [black, { file, width: 1000, height: 1000, colour: '#2A2723', says: true }],
      texts: {
        [u + n('_texto', '_text') + '.uitext']: [
          '<i>Un lugar, una fecha.</i>\n\nEscribe aquí cómo empieza la historia: dónde estáis, qué os ha traído y qué tiene de raro.\n\nDos o tres párrafos cortos bastan.',
          '<i>A place, a date.</i>\n\nWrite here how the story begins: where you are, what brought you and what is wrong with it.\n\nTwo or three short paragraphs are enough.',
        ],
        [u + n('_seguir', '_next') + '.uitext']: GO_ON,
      },
    };
  },
};

export const CUTSCENE: Template = {
  id: 'CUTSCENE',
  games: ['MoM', 'D2E', 'DooM'],
  group: 'screens',
  stem: ['Escena', 'Scene'],
  options: () => [
    { kind: 'toggle', id: 'start', on: false },
    { kind: 'toggle', id: 'ends', on: false },
    FOLLOWS,
  ],
  make: ({ stem, opt, n }) => {
    const u = 'UI' + stem;
    const file = `img/${stem}.png`;
    const elements: Section[] = [
      [u + n('_fondo', '_back'), backdrop],
      [u + n('_imagen', '_picture'), ui(0, 0, 1, { image: file })],
      [u + n('_texto', '_text'), ui(0, 0.2, 0.22, { textsize: '0.85', textaspect: '5.6', textbackgroundcolor: '#000000B0' })],
      [u + n('_seguir', '_next'), button(0, 0.36, 'Event' + stem + n('_fin', '_end'))],
    ];
    return {
      ...shown(stem, elements, opt, n),
      select: u + n('_texto', '_text'),
      ...(opt['start'] !== '1' && { entry: 'Event' + stem }),
      pictures: [black, { file, width: 1920, height: 1080, colour: '#2A2723', says: true }],
      texts: {
        [u + n('_texto', '_text') + '.uitext']:
          opt['ends'] === '1'
            ? ['<b>Epílogo</b>\n\nCuenta aquí cómo acaba todo y deja claro si han ganado o han perdido.', '<b>Epilogue</b>\n\nTell here how it all ends, and make it clear whether they won or lost.']
            : ['Escribe aquí lo que pasa en la escena. Tres o cuatro líneas, para que se vea la imagen.', 'Write here what happens in the scene. Three or four lines, so that the picture is seen.'],
        [u + n('_seguir', '_next') + '.uitext']: GO_ON,
      },
    };
  },
};

/** The token that opens a screen, if it has one; otherwise an event leads to it. */
function opens(stem: string, at: Ask['at'], opt: Ask['opt'], text: Say, label: Say): { sections: Section[]; texts: Record<string, Say>; link: Pick<Made, 'pieces' | 'entry'> } {
  if (opt['token'] !== '1') return { sections: [], texts: {}, link: { entry: 'Event' + stem } };
  const token = 'Token' + stem;
  const type = { MoM: 'TokenInteract', D2E: 'TokenObjectiveWhite', DooM: 'Token_DM1_Objective' }[templateGame()];
  return { sections: [[token, { type, ...on(at), buttons: '1', event1: 'Event' + stem }]], texts: { [token + '.text']: text, [token + '.button1']: label }, link: { pieces: [token] } };
}

export const LETTER: Template = {
  id: 'LETTER',
  games: ['MoM', 'D2E', 'DooM'],
  group: 'screens',
  stem: ['Carta', 'Letter'],
  options: () => [{ kind: 'toggle', id: 'token', on: true }, APPEARS, FOLLOWS],
  make: ({ stem, at, opt, n }) => {
    const u = 'UI' + stem;
    const file = `img/${stem}.png`;
    const screen = shown(
      stem,
      [
        [u + n('_papel', '_paper'), ui(0, -0.07, 0.78, { image: file })],
        [u + n('_texto', '_text'), ui(0, -0.05, 0.6, { textsize: '0.75', textaspect: '0.76', textcolor: '#2B2118' })],
        [u + n('_cerrar', '_close'), button(0, 0.365, 'Event' + stem + n('_fin', '_end'))],
      ],
      opt,
      n,
    );
    const opener = opens(stem, at, opt, ['Hay una carta doblada.', 'There is a folded letter.'], ['Leerla', 'Read it']);
    return {
      ...screen,
      ...opener.link,
      sections: [...opener.sections, ...screen.sections],
      select: u + n('_texto', '_text'),
      pictures: [{ file, width: 1000, height: 1400, colour: '#D9CBA8', says: true }],
      texts: {
        ...opener.texts,
        [u + n('_texto', '_text') + '.uitext']: [
          '<i>Muy señor mío:</i>\n\nEscribe aquí la carta, la página del diario o la nota.\n\n<i>Firma</i>',
          '<i>Dear sir,</i>\n\nWrite here the letter, the page of the diary or the note.\n\n<i>Signature</i>',
        ],
        [u + n('_cerrar', '_close') + '.uitext']: ['Cerrar', 'Close'],
      },
    };
  },
};


export const EXAMINE: Template = {
  id: 'EXAMINE',
  games: ['MoM', 'D2E', 'DooM'],
  group: 'screens',
  stem: ['Prueba', 'Evidence'],
  options: () => [{ kind: 'toggle', id: 'token', on: true }, APPEARS, FOLLOWS],
  make: ({ stem, at, opt, n }) => {
    const u = 'UI' + stem;
    const file = `img/${stem}.png`;
    const screen = shown(
      stem,
      [
        [u + n('_fondo', '_back'), backdrop],
        [u + n('_imagen', '_picture'), ui(0, -0.13, 0.6, { image: file })],
        [u + n('_texto', '_text'), ui(0, 0.24, 0.13, { textsize: '0.8', textaspect: '9' })],
        [u + n('_dejar', '_leave'), button(0, 0.36, 'Event' + stem + n('_fin', '_end'))],
      ],
      opt,
      n,
    );
    const opener = opens(stem, at, opt, ['Hay algo que merece mirarse de cerca.', 'There is something worth a closer look.'], ['Examinarlo', 'Examine it']);
    return {
      ...screen,
      ...opener.link,
      sections: [...opener.sections, ...screen.sections],
      select: u + n('_texto', '_text'),
      pictures: [black, { file, width: 1400, height: 1000, colour: '#2A2723', says: true }],
      texts: {
        ...opener.texts,
        [u + n('_texto', '_text') + '.uitext']: ['Escribe aquí lo que se ve en la foto, el mapa o el objeto. Lo importante, que lo encuentren ellos mirando.', 'Write here what the photo, the map or the object shows. Let them find what matters by looking.'],
        [u + n('_dejar', '_leave') + '.uitext']: ['Dejarlo', 'Put it back'],
      },
    };
  },
};

export const COVER: Template = {
  id: 'COVER',
  games: ['MoM', 'D2E', 'DooM'],
  group: 'screens',
  stem: ['Portada', 'Cover'],
  options: () => [
    { kind: 'toggle', id: 'difficulty', on: true },
    { kind: 'toggle', id: 'rules', on: true },
  ],
  make: ({ stem, opt, n }) => {
    const u = 'UI' + stem;
    const e = 'Event' + stem;
    const file = `img/${stem}.png`;
    const variable = n('dificil', 'hard');
    const [ask, normal, hard, rules] = [e + n('_dificultad', '_difficulty'), e + '_normal', e + n('_dificil', '_hard'), e + n('_reglas', '_rules')];
    const elements: Section[] = [
      [u + n('_fondo', '_back'), backdrop],
      [u + n('_imagen', '_picture'), ui(0, 0, 1, { image: file })],
      [u + n('_titulo', '_title'), ui(0, -0.2, 0.2, { textsize: '2.6', textaspect: '6', textcolor: '#F2E3BD' })],
      [u + n('_empezar', '_start'), button(0, 0.14, e + n('_fin', '_end'))],
    ];
    const texts: Record<string, Say> = {
      [u + n('_titulo', '_title') + '.uitext']: ['Título de la aventura', 'Title of the adventure'],
      [u + n('_empezar', '_start') + '.uitext']: ['Empezar', 'Start'],
    };
    const more: Section[] = [];
    if (opt['difficulty'] === '1') {
      elements.push([u + n('_dificultad', '_difficulty'), button(0, 0.23, ask)]);
      more.push(
        [ask, { buttons: '2', event1: normal, event2: hard }],
        [normal, { display: 'false', buttons: '1', event1: '', operations: variable + ',=,0' }],
        [hard, { display: 'false', buttons: '1', event1: '', operations: variable + ',=,1' }],
      );
      texts[u + n('_dificultad', '_difficulty') + '.uitext'] = ['Dificultad', 'Difficulty'];
      texts[ask + '.text'] = ['¿Cómo queréis jugar?\n\n<b>Normal</b>: la primera vez.\n<b>Difícil</b>: explica aquí qué cambia.', 'How do you want to play?\n\n<b>Normal</b>: the first time.\n<b>Hard</b>: say here what changes.'];
      texts[ask + '.button1'] = ['Normal', 'Normal'];
      texts[ask + '.button2'] = ['Difícil', 'Hard'];
    }
    if (opt['rules'] === '1') {
      elements.push([u + n('_reglas', '_rules'), button(0, opt['difficulty'] === '1' ? 0.32 : 0.23, rules)]);
      more.push([rules, { buttons: '1', event1: '' }]);
      texts[u + n('_reglas', '_rules') + '.uitext'] = ['Reglas', 'Rules'];
      texts[rules + '.text'] = ['Escribe aquí lo que esta aventura tiene de distinto: reglas propias, material que hace falta, cuánto dura.', 'Write here what is different in this adventure: its own rules, what it needs, how long it takes.'];
      texts[rules + '.button1'] = ['Volver', 'Back'];
    }
    const screen = shown(stem, elements, { start: '1' }, n);
    return { ...screen, sections: [...screen.sections, ...more], select: u + n('_titulo', '_title'), pictures: [black, { file, width: 1920, height: 1080, colour: '#2A2723', says: true }], texts };
  },
};

export const DIARY: Template = {
  id: 'DIARY',
  games: ['MoM', 'D2E', 'DooM'],
  group: 'screens',
  stem: ['Diario', 'Diary'],
  options: () => [{ kind: 'toggle', id: 'token', on: true }, APPEARS, FOLLOWS],
  make: ({ stem, at, opt, n }) => {
    const u = 'UI' + stem;
    const e = 'Event' + stem;
    const file = `img/${stem}.png`;
    const pages: { name: string; tab: Say; text: Say }[] = [
      { name: n('objetivo', 'goal'), tab: ['Objetivo', 'Goal'], text: ['<b>Objetivo</b>\n\nEscribe aquí qué hay que hacer ahora.', '<b>Goal</b>\n\nWrite here what is to be done now.'] },
      { name: n('pistas', 'clues'), tab: ['Pistas', 'Clues'], text: ['<b>Pistas</b>\n\n▪ Lo que ya se sabe.\n▪ Lo que falta por saber.', '<b>Clues</b>\n\n▪ What is known.\n▪ What is still to be known.'] },
      { name: n('personas', 'people'), tab: ['Personas', 'People'], text: ['<b>Personas</b>\n\n▪ <i>Nombre</i>: quién es y qué ha dicho.', '<b>People</b>\n\n▪ <i>Name</i>: who it is and what was said.'] },
    ];
    const page = (name: string) => `${u}_${name}`;
    const tab = (name: string) => u + n('_pestana_', '_tab_') + name;
    const first: Section[] = [
      [u + n('_papel', '_paper'), ui(0, -0.02, 0.68, { image: file })],
      ...pages.map(({ name }, i): Section => [tab(name), ui((i - 1) * 0.33, -0.4, 0.06, { buttons: '1', event1: `${e}_${name}`, textsize: '0.85', textaspect: '5', textcolor: '#E8C872', textbackgroundcolor: '#000000C0', border: 'True' })]),
      [u + n('_cerrar', '_close'), button(0, 0.365, e + n('_fin', '_end'))],
      [page(pages[0]!.name), ui(0, -0.02, 0.56, { textsize: '0.8', textaspect: '1.45', textcolor: '#2B2118' })],
    ];
    const screen = shown(stem, first, opt, n);
    const others = pages.slice(1).map(({ name }): Section => [page(name), ui(0, -0.02, 0.56, { textsize: '0.8', textaspect: '1.45', textcolor: '#2B2118' })]);
    // Closed from any page, all of them go
    const sections = screen.sections.map(([name, data]): Section => (name === screen.end ? [name, { ...data, remove: [data['remove'], ...others.map(([o]) => o)].join(' ') }] : [name, data]));
    const turns = pages.map(({ name }): Section => [`${e}_${name}`, { display: 'false', buttons: '0', remove: pages.filter((p) => p.name !== name).map((p) => page(p.name)).join(' '), add: page(name) }]);
    const opener = opens(stem, at, opt, ['El diario de la investigación, con lo que se sabe hasta ahora.', 'The diary of the investigation, with what is known so far.'], ['Abrirlo', 'Open it']);
    const texts: Record<string, Say> = { ...opener.texts, [u + n('_cerrar', '_close') + '.uitext']: ['Cerrar', 'Close'] };
    for (const p of pages) {
      texts[tab(p.name) + '.uitext'] = p.tab;
      texts[page(p.name) + '.uitext'] = p.text;
    }
    return { ...opener.link, sections: [...opener.sections, ...sections, ...others, ...turns], texts, select: page(pages[0]!.name), pictures: [{ file, width: 1500, height: 1000, colour: '#D9CBA8', says: true }] };
  },
};

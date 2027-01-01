// What the collection tells of each expansion, in Spanish (PackInfo.tsx): the app's own words, not the publisher's.
import type { PackTexts } from './types.ts';

export const texts: PackTexts = {
  parts: {
    investigators: 'investigadores (figura y carta)',
    heroFigures: 'figuras de héroe',
    monsters: 'monstruos (figura e indicador)',
    monsterFigures: 'figuras de monstruo',
    monsterGroups: 'grupos de monstruos con sus figuras',
    lieutenantFigures: ['figura de lugarteniente', 'figuras de lugarteniente'],
    investigatorFigures: 'figuras de investigador',
    tiles: 'losetas de doble cara',
    secretRoomTiles: 'loseta de sala secreta',
    dice: ['dado', 'dados'],
    heroSheets: ['hoja de héroe', 'hojas de héroe'],
    investigatorCards: 'cartas de investigador',
    monsterTokens: 'indicadores de monstruo',
    classCards: 'cartas de clase',
    shopCards: 'cartas de tienda',
    relicCards: 'reliquias',
    commonItems: 'objetos comunes',
    uniqueItems: ['objeto único', 'objetos únicos'],
    spells: 'hechizos',
    elixirs: 'elixires',
    agendas: 'cartas de plan',
    conditionCards: 'cartas de estado',
    damageCards: 'cartas de daño',
    horrorCards: 'cartas de horror',
    overlordCards: ['carta de señor supremo', 'cartas de señor supremo'],
    monsterCards: 'cartas de monstruo',
    lieutenantCards: 'cartas de lugarteniente',
    servantCards: 'carta de sirviente',
    plotCards: 'cartas de trama',
    agentCards: 'cartas de agente',
    travelCards: 'eventos de viaje',
    cityCards: 'eventos de ciudad',
    searchCards: ['carta de búsqueda', 'cartas de búsqueda'],
    secretRoomCards: 'cartas de sala secreta',
    rumorCards: ['carta de rumor', 'cartas de rumor'],
    questCards: ['carta de aventura', 'cartas de aventura'],
    allyCards: 'cartas de aliado',
    taintedCards: 'cartas de impureza',
    citizenCards: 'ciudadanos corruptos',
    referenceCards: 'cartas de referencia',
    personTokens: 'fichas de personaje',
    clueTokens: 'fichas de pista',
    keyTokens: 'fichas de llave',
    improvementTokens: 'fichas de mejora',
    restraintTokens: 'fichas de contención',
    riftTokens: 'fichas de grieta y agua',
    overgrowthTokens: 'fichas de maleza y escombros',
    fireTokens: 'fichas de fuego y oscuridad',
    wallTokens: 'fichas de pared y puerta',
    threatTokens: 'fichas de amenaza y fortuna',
    tokens: 'fichas de juego',
    booklets: ['reglamento', 'reglamento y guías'],
    tileSides: ['cara de loseta', 'caras de loseta'],
    dataItems: ['objeto', 'objetos'],
    dataTokens: ['tipo de ficha', 'tipos de ficha'],
  },
  packs: {
    MoMBase: {
      title: 'Las Mansiones de la Locura',
      hook: 'Entrad en la casa. Salir ya es otra historia.',
      story:
        'Arkham, años veinte. Desaparecidos, cartas sin remite y familias que guardan demasiado bien sus secretos. Sois un grupo de investigadores y la casa se va abriendo cuarto a cuarto: registráis, interrogáis, resolvéis rompecabezas y, cuando algo se mueve en la oscuridad, decidís si luchar o correr. Aguantar cuerdo cuenta tanto como aguantar vivo.',
      news: [
        'Cooperativo: la app lleva el mapa, los monstruos y los Mitos',
        'Rompecabezas que se resuelven en pantalla',
        'Heridos y locos siguen jugando, pero con otras reglas',
        'Incluye el kit para usar la primera edición',
      ],
      tales: [
        ['El ciclo de la eternidad', 'Desapariciones alrededor de una finca y de su club de astronomía. La partida para aprender.'],
        ['Huida de Innsmouth', 'El pueblo entero os busca. Hay que pasar la noche y salir de allí.'],
        ['Lazos inquebrantables', 'Algo ronda a los Bechman y lo que los protegía se ha roto.'],
        ['Marea creciente', 'Seis sospechosos, un ritual y poco tiempo. La más larga y la más detectivesca.'],
      ],
    },
    BtT: {
      title: 'Más Allá del Umbral',
      hook: 'Una casa que cambia de forma mientras la recorres.',
      story:
        'Hay puertas que no dan dos veces al mismo sitio. En esta caja la mansión se recoloca a vuestro alrededor, los objetos corrientes esconden algo y cualquiera de los presentes puede dejar de ser quien era. Detrás de todo está quien lo sabe todo, y el precio de preguntarle.',
      news: [
        'Losetas que se mueven, con todo lo que llevan encima',
        'Llaves que marcan un objeto: no se puede descartar',
        'Nuevas formas de volverse loco',
      ],
      tales: [
        ['La venganza está servida', 'Una cena de etiqueta, un anfitrión que teme por su vida y una mesa llena de culpables posibles.'],
        ['Las puertas de la mansión Silverwood', 'Un agente sigue a varios desaparecidos hasta una casa que no se está quieta.'],
      ],
    },
    SoA: {
      title: 'Calles de Arkham',
      hook: 'Bandas, tugurios y un museo con piezas que es mejor no tocar.',
      story:
        'La investigación sale a la calle. De los locales clandestinos a las aulas de Miskatonic, Arkham guarda las apariencias mientras por las alcantarillas pasa de todo. Aquí se trata con contrabandistas, se bebe lo que da un desconocido y se descubre que los de la pistola no eran lo peor de la noche.',
      news: [
        'Elixires: se beben sin saber qué hay en el reverso',
        'Mejoras permanentes de tus atributos',
        'Un rompecabezas nuevo, la torre',
      ],
      tales: [
        ['Alquimia astral', 'Bestias de más allá de las estrellas sueltas por los pasillos de la universidad.'],
        ['Guerra de bandas en Arkham', 'Un asesinato imposible, y dos familias listas para culparse.'],
        ['La exposición maldita', 'Se inaugura la muestra y empiezan los accidentes. ¿Qué pieza es?'],
      ],
    },
    SoT: {
      title: 'El Santuario del Crepúsculo',
      hook: 'Los más respetables de la ciudad se reúnen de noche.',
      story:
        'La Logia del Crepúsculo de Plata tiene dinero, modales y a medio Arkham en la lista de socios. También tiene sótanos. Esta caja pequeña va de sociedades secretas: fiestas a las que no estáis invitados, celdas de las que hay que salir y un desfile que esconde mucho más que carrozas.',
      news: [
        'Contención: sujeta a un monstruo para pasar a su lado',
        'Losetas que se montan unas sobre otras',
        'Carrozas que avanzan con vosotros encima',
      ],
      tales: [
        ['A puerta cerrada', 'Un paseo por el parque y despertáis encerrados en un sótano. No estáis solos.'],
        ['La Diadema del Crepúsculo', 'Una joven pide protección en plena feria. Hay que alcanzar el desfile.'],
      ],
    },
    HJ: {
      title: 'Viajes Escalofriantes',
      hook: 'Un tren, un dirigible y un transatlántico. Ninguno tiene salida.',
      story:
        'Por primera vez el horror viaja con vosotros. Los vagones van en fila, el dirigible cruza una tormenta y el barco hace agua, y en los tres hay pasajeros que no figuran en la lista. Si la realidad se rasga a mitad de camino, no hay estación donde bajarse.',
      news: [
        'Grietas que pueden dejarte perdido en el tiempo y el espacio',
        'Agua que frena a todos menos a lo que nada, vuela o atraviesa paredes',
        'Planes secretos: quizá alguien del grupo juega a otra cosa',
      ],
      tales: [
        ['Tren de las 10:50 a Arkham', 'Una compañera desaparece de su asiento con el tren en marcha.'],
        ['Asesinato en el Stargazer Majestic', 'Un muerto a bordo, una tormenta y nadie que pueda bajar.'],
        ['Profundidades ignotas', 'Una explosión bajo cubierta, el agua sube y no se sabe de quién fiarse.'],
      ],
    },
    PotS: {
      title: 'La Senda de la Serpiente',
      hook: 'La selva no está vacía. Está esperando.',
      story:
        'Machete, antorcha y un mapa a medias. La expedición deja Arkham por el Amazonas, donde los templos siguen en uso y la maleza se cierra a la espalda. Ruinas que se derrumban, guardianes de piedra y los hombres serpiente, que estaban antes que nadie y no han olvidado a su dios.',
      news: [
        'Maleza que puede hacerte perder cosas al salir de ella',
        'Escombros que no dejan buscar ni explorar hasta que los apartas',
        'Un rompecabezas de anillos',
      ],
      tales: [
        ['La selva ha despertado', 'Una fiesta elegante, unas reliquias robadas y un jardín que crece demasiado deprisa.'],
        ['Expedición a las tinieblas', 'Solo hay una norma: que no os pille la oscuridad.'],
        ['El templo perdido de Yig', 'Salas de piedra que cambian de una partida a otra, y un ritual en marcha.'],
      ],
    },
    RN: {
      title: 'Pesadillas Recurrentes',
      hook: 'Los clásicos de la primera edición vuelven con figura y loseta.',
      story:
        'Zombis, brujas, un shoggoth y el Sabueso de Tíndalos, con los ocho investigadores con los que empezó todo. Es una colección de plástico y losetas: sus cartas e indicadores ya venían en la caja base, en el kit de conversión. En Valkyrie, marcarla activa también los cuatro paquetes de la primera edición básica.',
      tales: [['Dearly Departed', 'Alguien vacía las tumbas recientes, y lo que había dentro camina. Muy difícil.']],
    },
    SM: {
      title: 'Recuerdos Reprimidos',
      hook: 'Laboratorios prohibidos y bosques de Dunwich.',
      story:
        'Reúne las figuras y losetas de dos expansiones de la primera edición: la de los experimentos que no debieron hacerse y la de los cultos del monte. Trae desde morgues hasta un puente cubierto, y una figura que impone: el Horror de Dunwich. Las cartas e indicadores están en el kit de la caja base.',
      tales: [['Cult of Sentinel Hill', 'Empezáis presos en lo alto de una colina, y el culto tiene prisa.']],
    },
    MoM1CK: {
      title: 'Kit de conversión',
      hook: 'Las cartas y fichas para jugar con figuras de la primera edición.',
      story:
        'Viene dentro de la caja base. Trae en formato de segunda edición a los 16 investigadores y 17 tipos de monstruo antiguos, pero ninguna figura. En Valkyrie, este paquete son sus fichas de personaje y sus dos objetos, entre ellos Duque, el mejor perro de Arkham.',
    },
    MoM1EI: {
      title: 'Investigadores de la 1ª edición',
      hook: 'Los ocho originales.',
      story: 'Los investigadores de la primera caja de Las Mansiones de la Locura, para quien conserva sus figuras o tiene Pesadillas Recurrentes.',
    },
    MoM1EM: {
      title: 'Monstruos de la 1ª edición',
      hook: 'De la bruja al shoggoth.',
      story: 'Los monstruos de la primera caja, con sus valores de segunda edición. Sirven las figuras antiguas y las de Pesadillas Recurrentes.',
    },
    MoM1ET: {
      title: 'Losetas de la 1ª edición',
      hook: 'Criptas, capillas y un laboratorio.',
      story: 'Quince losetas de doble cara de la primera caja: la cripta, la capilla, el laboratorio, el jardín, las cuevas… Son las mismas de Pesadillas Recurrentes.',
    },
    FAI: {
      title: 'Alquimia Prohibida: investigadores',
      hook: 'Una psicóloga, un fotógrafo, un mago y un médico.',
      story: 'Los cuatro investigadores de la expansión de 2011. Sus figuras también están en Recuerdos Reprimidos.',
    },
    FAM: {
      title: 'Alquimia Prohibida: monstruos',
      hook: 'Uno vuela y el otro se arrastra.',
      story: 'Las dos criaturas de la expansión de 2011. Sus figuras también están en Recuerdos Reprimidos.',
    },
    FAT: {
      title: 'Alquimia Prohibida: losetas',
      hook: 'Donde se hacían los experimentos.',
      story: 'Seis losetas de doble cara con el laboratorio oculto, la morgue, el quirófano, el invernadero o la azotea. También están en Recuerdos Reprimidos.',
    },
    CotWI: {
      title: 'La Llamada de lo Salvaje: investigadores',
      hook: 'Gente que se mete donde no debe.',
      story: 'Los cuatro investigadores de la expansión de 2013. Sus figuras también están en Recuerdos Reprimidos.',
    },
    CotWM: {
      title: 'La Llamada de lo Salvaje: monstruos',
      hook: 'Lo que baila alrededor de la hoguera.',
      story: 'Siete criaturas del monte, de los druidas oscuros al Horror de Dunwich. Sus figuras también están en Recuerdos Reprimidos.',
    },
    CotWT: {
      title: 'La Llamada de lo Salvaje: losetas',
      hook: 'Fuera de la casa también da miedo.',
      story: 'Once losetas de doble cara al aire libre: el bosque viejo, el granero, el pozo, el río, el lugar del ritual… También están en Recuerdos Reprimidos.',
    },

    D2EBase: {
      title: 'Descent: Viaje a las Tinieblas',
      hook: 'Cuatro héroes contra todo lo que vive bajo tierra.',
      story:
        'Terrinoth lleva años en calma, y eso nunca dura. Goblins más organizados de la cuenta, nobles que no dan la cara y un poder antiguo que cambia de manos. Elegís héroe y clase, y de aventura en aventura ganáis experiencia, oro y mejores armas, hasta que quien mueve los hilos deja de esconderse.',
      news: [
        'Combate por casillas con dados de colores',
        'Ocho clases con su propio mazo de habilidades',
        'Campaña en dos actos, con tienda y reliquias',
        'En Valkyrie no hace falta señor supremo: la app lleva a los monstruos',
      ],
      tales: [
        ['La Runa de las Sombras', 'La campaña de la caja: veinte aventuras, de las que se juegan nueve según quién vaya ganando.'],
        ['Herederos de Sangre', 'La segunda campaña, incluida en las cajas desde 2015.'],
      ],
    },
    LotW: {
      title: 'La Guarida de la Sierpe',
      hook: 'La Reina Sierpe ha despertado, y tiene hambre de oro.',
      story:
        'Valyndra dormía sobre su tesoro hasta que dejó de bastarle. Ahora manda a sus híbridos a quemar y saquear la comarca, y alguien tiene que subir a devolverla a su agujero. Es la primera expansión y va al grano: fuego, codicia y una dragona enorme al final del camino.',
      news: [
        'Salas secretas con desafíos y premio',
        'Rumores que abren aventuras por el camino',
        'Estado nuevo: en llamas',
        'Dos clases, una con piedras que pelean por ti',
      ],
      tales: [['Minicampaña de la Sierpe', 'Cinco aventuras para meter en otra campaña, o cuatro seguidas en una tarde larga.']],
    },
    LoR: {
      title: 'Laberinto de Perdición',
      hook: 'Una ciudad perdida y alguien empeñado en apagar el sol.',
      story:
        'En el borde de Terrinoth están las ruinas de Sudanya, y dentro anda Ariad, una hechicera a la que le sobra la luz. La expedición cruza selva, tumbas y trampas con compañeros de los que no se sabe todo. Es una caja grande, con campaña propia de principio a fin.',
      news: [
        'Aliados que luchan a vuestro lado',
        'El dado verde de poder',
        'Maleza y desniveles en el mapa',
        'Estado nuevo: maldito',
      ],
      tales: [['Laberinto de Perdición', 'Campaña de diecinueve aventuras, de las que se juegan nueve. Lo que elijáis decide quién os acompaña.']],
    },
    TT: {
      title: 'La Ciénaga del Troll',
      hook: 'Algo enferma el pantano, y no es el agua.',
      story:
        'Los pueblos del borde de la marisma se están quedando vacíos. Entre ruinas medio hundidas avanza una peste, y delante de ella va Bol’Goreth, un trol con más músculo que paciencia. Barro, gusanos y arpías para quien eche de menos el aire limpio de las mazmorras.',
      news: [
        'Infección que se acumula sobre los héroes',
        'Trampas que puede poner el acechador',
        'Salas secretas y rumores',
        'Estado nuevo: debilitado',
      ],
      tales: [['Minicampaña del pantano', 'Cinco aventuras, con dos finales según quién llegue con ventaja.']],
    },
    SoN: {
      title: 'La Sombra de Nerekhall',
      hook: 'La aventura se muda a la ciudad. La oscuridad también.',
      story:
        'Nerekhall ya cayó una vez, cuando un mago abrió una puerta al Reino Negro. Hoy presume de orden y de autómatas en cada esquina, pero hay un magistrado que lee lo que no debe y vecinos que no son quienes dicen. Calles, tejados y alcantarillas, y debajo, lo de siempre.',
      news: [
        'Campaña urbana, con eventos de ciudad',
        'Rastrillos y casillas de peligro',
        'Cambiantes que se hacen pasar por vecinos',
        'Estado nuevo: sangrando',
      ],
      tales: [['La Sombra de Nerekhall', 'Campaña completa de intriga y corrupción. Nadie está por encima de toda sospecha.']],
    },
    MoR: {
      title: 'La Mansión de los Cuervos',
      hook: 'El dueño ha muerto. La casa no se ha dado por enterada.',
      story:
        'Cerca de Greyhaven está la mansión de Ithyndrus, un gran mago que dejó demasiada magia entre sus paredes. Los bandidos han venido a saquearla y se han topado con Skarn, un guardián que se quedó con parte de la vida de su creador y quiere más. Espectros, reliquias y cuervos, muchos cuervos.',
      news: [
        'Reliquias que también pueden llevar los monstruos',
        'Una bandada de cuervos que actúa por su cuenta',
        'Estado nuevo: condenado',
        'Dos clases: alguacil y cazarrecompensas',
      ],
      tales: [['Minicampaña de la mansión', 'Seis aventuras entre bandidos y fantasmas, para intercalar o jugar de un tirón.']],
    },
    MoB: {
      title: 'Las Brumas de Castrohiel',
      hook: 'Aquí la niebla no se levanta, y los muertos sí.',
      story:
        'En las Tierras Brumosas manda quien ya no respira, y hay que cruzarlas antes de que el lugar se os meta dentro. Tres lugartenientes se reparten el reino de los no muertos: un vampiro que estudia, un general con siglos de guerra y algo antiguo que ha roto sus cadenas.',
      news: [
        'Impureza: más salud ahora, y un precio si caes',
        'Lodo, muros viejos y suelos que se desmoronan',
        'Estado nuevo: aterrorizado',
        'No trae héroes ni clases: es monstruos, mapa y campaña',
      ],
      tales: [['Las Brumas de Castrohiel', 'Campaña de un acto y cinco aventuras. Se puede enlazar con Las Cadenas del Óxido.']],
    },
    TCTR: {
      title: 'Las Cadenas del Óxido',
      hook: 'La niebla os ha marcado. Toca ir a por quien lo hizo.',
      story:
        'Continúa donde lo dejan Las Brumas de Castrohiel, aunque funciona sola. El mal que lleváis dentro tiene nombre y castillo, y la única cura es llegar hasta él. Colosos de huesos, sacerdotes que no deberían rezar y héroes que aprenden dos oficios para seguir vivos.',
      news: [
        'Clases híbridas: suma a tu héroe una clase de otro arquetipo',
        'El azote, un sirviente que reparte el daño',
        'Todo el terreno de las Tierras Brumosas',
      ],
      tales: [['Las Cadenas del Óxido', 'Campaña de un acto. Unida a la anterior, forma una completa de dos.']],
    },
    LL: {
      title: 'Leyendas Perdidas',
      hook: 'Diez clases nuevas en un mazo de cartas.',
      story:
        'La despedida de la segunda edición. No trae figuras ni losetas: es para quien ya tiene héroes favoritos y quiere volver a empezar con ellos de otra manera. Con las cuatro híbridas de Las Cadenas del Óxido quedan cubiertas todas las mezclas de arquetipos.',
      news: ['Dos clases normales: un mago de los elementos y un sanador que se alimenta de las almas', 'Ocho clases híbridas'],
    },
    OotO: {
      title: 'El Juramento de la Exiliada',
      hook: 'Arañas, alas cortantes y hombres bestia.',
      story: 'Cuatro héroes de la primera edición con figura nueva y tres grupos de monstruos clásicos para llenar de sobresaltos los bosques.',
      tales: [['Oath of the Outcast', 'Primer acto.'], ['Prison of Ice and Lies', 'Segundo acto.']],
    },
    CoD: {
      title: 'La Corona del Destino',
      hook: 'De los escarabajos a los gigantes.',
      story: 'Una colección de contrastes: bichos de lava que atacan en grupo, una bestia que cambia de forma y gigantes que barren la mesa.',
      tales: [['Burning Harvest', 'Primer acto.'], ['Crown of Destiny', 'Segundo acto.']],
    },
    CotF: {
      title: 'La Cruzada de los Olvidados',
      hook: 'Piedra que camina y miradas que petrifican.',
      story: 'Gólems, medusas y hechiceros, con cuatro héroes veteranos para plantarles cara.',
      tales: [['Crusade of the Forgotten', 'Primer acto.'], ['Shadowside Watch', 'Segundo acto.']],
    },
    GoD: {
      title: 'Guardianes de la Fortaleza Interior',
      hook: 'Lo que custodia las criptas.',
      story: 'Dragones de cripta, sacerdotes oscuros y el wendigo, para mazmorras frías y con poca luz.',
      tales: [['Guardians of Deephall', 'Primer acto.'], ['The Curse of Iona', 'Segundo acto.']],
    },
    VoD: {
      title: 'Visiones del Amanecer',
      hook: 'Si es grande y pega fuerte, está aquí.',
      story: 'Ogros, trols y mantícoras: la colección para quien echa en falta monstruos que ocupen sitio.',
      tales: [['Trucebreaker', 'Primer acto.'], ['Visions of Dawn', 'Segundo acto.']],
    },
    BotW: {
      title: 'Vínculos de la Naturaleza',
      hook: 'Doce kóbolds. Y eso solo para empezar.',
      story: 'Veintidós figuras, porque los kóbolds no paran de salir. Los acompañan sabuesos infernales y elfos de las profundidades, y entre los héroes hay quien tampoco viene solo.',
      tales: [['One Man’s Trash', 'Primer acto.'], ['Bonds of the Wild', 'Segundo acto.']],
    },
    ToC: {
      title: 'El Tratado de los Campeones',
      hook: 'Arqueros sin carne y un señor de los demonios.',
      story: 'Estrena monstruo: la bruja cuervo, que no estaba en la primera edición. La acompañan esqueletos arqueros y los demonios más temidos de Terrinoth.',
      tales: [['Sindaea’s Secret', 'Primer acto.'], ['Treaty of Champions', 'Segundo acto.']],
    },
    SotS: {
      title: 'Senescales del Secreto',
      hook: 'Garras, colmillos y escamas.',
      story: 'Simios de sangre, ferrox y nagas, con cuatro héroes entre los que hay una pareja inseparable: Okaluk y Rakash.',
      tales: [['Stewards of the Secret', 'Primer acto.'], ['Bloodspire of Devis', 'Segundo acto.']],
    },
    SoE: {
      title: 'Esquirlas de Sombra Eterna',
      hook: 'Hielo, sombra y un minotauro nuevo.',
      story: 'La última colección, con tres guerreros entre sus héroes. El minotauro oscuro es inédito; las sierpes de hielo y las sombras vuelven de la primera edición.',
      tales: [['Shards of Everdark', 'Primer acto.'], ['Host of Everdark', 'Segundo acto.']],
    },
    DJ09: { title: 'Splig', hook: 'Rey de todos los goblins. Según él.', story: 'La figura de Splig para cambiar su ficha de cartón de la caja base, y un mazo de trama para levantar a los goblins.' },
    DJ10: { title: 'Belthir', hook: 'Media sangre de dragón y lealtad entera.', story: 'El híbrido de la caja base en plástico, con una trama sobre a quién sirven los suyos.' },
    DJ11: { title: 'Barón Zachareth', hook: 'Un noble con ambición de sobra.', story: 'La figura del barón de la caja base y un mazo de trama hecho de traiciones.' },
    DJ12: { title: 'Sir Alric Farrow', hook: 'El caballero negro.', story: 'El guerrero de los Farrow de la caja base en plástico, con la élite caída a sus órdenes.' },
    DJ13: { title: 'Lord Merick Farrow', hook: 'El nigromante de la familia.', story: 'El mago de los Farrow de la caja base en plástico. Su trama va del precio del poder.' },
    DJ14: { title: 'Lady Eliza Farrow', hook: 'Encantadora hasta que tiene sed.', story: 'La vampira de los Farrow de la caja base en plástico. Su trama no se sacia nunca.' },
    DJ15: { title: 'Valyndra', hook: 'La Reina Sierpe a su tamaño.', story: 'La dragona de La Guarida de la Sierpe por fin con figura, y es enorme. Su trama va de oro, claro.' },
    DJ16: { title: 'Raythen', hook: 'Ladrón, aliado o problema.', story: 'El enano de Laberinto de Perdición, con dos figuras: una para cuando está de vuestro lado y otra para cuando no. También se puede jugar como héroe.' },
    DJ17: { title: 'Serena', hook: 'Protege en silencio. ¿A quién?', story: 'La sanadora de Laberinto de Perdición, con dos figuras, la buena y la otra. También se puede jugar como heroína.' },
    DJ18: { title: 'Ariad', hook: 'La hechicera que odia la luz.', story: 'La villana de Laberinto de Perdición en plástico, con una trama de ilusiones.' },
    DJ19: { title: 'Reina Ariad', hook: 'Ocho patas y el mismo carácter.', story: 'La otra forma de Ariad, de Laberinto de Perdición, con cuerpo de araña. Su trama es una red.' },
    DJ20: { title: 'Bol’Goreth', hook: 'El trol que trae la peste.', story: 'El azote de La Ciénaga del Troll en plástico y a su tamaño, con una trama contagiosa.' },
    DJ22: { title: 'Rylan Olliven', hook: 'Un magistrado muy respetado.', story: 'El funcionario de La Sombra de Nerekhall en plástico. Su trama corrompe desde dentro.' },
    DJ23: { title: 'Verminous', hook: 'El Rey Rata de las alcantarillas.', story: 'De La Sombra de Nerekhall, en plástico y con legiones que no se ven venir.' },
    DJ24: { title: 'Tristayne Olliven', hook: 'Se escapó de la muerte. No entero.', story: 'El mago de La Sombra de Nerekhall en plástico, con una trama de magia inestable.' },
    DJ25: { title: 'Gargan Mirklace', hook: 'El que abrió la puerta al Reino Negro.', story: 'El gran nombre de La Sombra de Nerekhall en plástico, demonio grande incluido.' },
    DJ35: { title: 'Skarn', hook: 'Un guardián que se niega a apagarse.', story: 'El constructo de La Mansión de los Cuervos en plástico, con un alma que no es suya.' },
    DJ41: { title: 'Kyndrithul', hook: 'Vampiro, noble y estudioso.', story: 'El señor de la casa Dalibor, de Las Brumas de Castrohiel, en plástico. Su trama se alimenta de vosotros.' },
    DJ42: { title: 'Zarihell', hook: 'Muy antigua, y ya sin cadenas.', story: 'La dama de los espíritus de Las Brumas de Castrohiel en plástico, con una agonía que no acaba.' },
    DJ43: { title: 'Ardus Ix’Erebus', hook: 'Siglos dirigiendo a los muertos.', story: 'El general de Las Brumas de Castrohiel en plástico, al frente de la primera legión.' },
    CKD1E: {
      title: 'Descent, 1ª edición',
      hook: 'Desempolva la caja de 2005.',
      story: 'Del kit de conversión: las hojas y cartas para usar en la segunda edición las figuras de la primera caja. El kit no trae figuras. Muchos de estos héroes y monstruos volvieron luego en las colecciones.',
    },
    CKWoD: { title: 'El Pozo de las Tinieblas', hook: 'Gólems, kóbolds y ferrox.', story: 'Del kit de conversión: hojas y cartas para las figuras de Well of Darkness, expansión de la primera edición. El kit no trae figuras.' },
    CKAoD: { title: 'El Altar de la Desesperación', hook: 'Trols, simios y sacerdotes oscuros.', story: 'Del kit de conversión: hojas y cartas para las figuras de Altar of Despair, expansión de la primera edición. El kit no trae figuras.' },
    CKToI: { title: 'Tumba de Hielo', hook: 'Lo que vive bajo el glaciar.', story: 'Del kit de conversión: hojas y cartas para las figuras de Tomb of Ice, expansión de la primera edición. El kit no trae figuras.' },
    CKDQ: { title: 'Héroes de DungeonQuest', hook: 'Seis visitantes de otra mazmorra.', story: 'Del kit de conversión: hojas para usar en Descent a los seis héroes de DungeonQuest. El kit no trae figuras.' },
    CKPromo: { title: 'Héroes promocionales', hook: 'Los que se regalaban.', story: 'Del kit de conversión: hojas para los cuatro héroes promocionales de la primera edición. El kit no trae figuras.' },
  },
};

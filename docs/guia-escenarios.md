# Guía de escenarios, Igor y Gorm

La guía es lo que la app sabe de cada escenario de la tienda de Valkyrie, además de lo que dice la propia tienda: de qué tipo es, cuánto dura de verdad, si lleva mucho combate, si es para principiantes… La usan el **filtro por tipo de aventura** de la lista, el **aviso +18** de las tarjetas **Igor**, el mayordomo que recomienda aventuras en Mansiones, y **Gorm**, el enano que las recomienda en Descent. Hay una guía de Mansiones (`MoM.json`) y otra de Descent (`D2E.json`, al final de este documento); DooM no tiene.

Se hizo el 23 de octubre de 2026 con los 169 escenarios de la tienda. Cuando lleguen escenarios nuevos hay que repetir el proceso con ellos, así que aquí queda cómo se hizo.

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| La guía, que lee la app | `packages/app/src/guide/MoM.json` y `D2E.json` |
| Cómo la lee la app (tipos, etiquetas finales, categorías del filtro) | `packages/app/src/guide/guide.ts` |
| Script que la actualiza desde la tienda y los paquetes | `herramientas/guia-escenarios/actualizar.py` |
| Script que la pasa a Excel para revisarla, y la vuelve a leer | `herramientas/guia-escenarios/excel.py` |
| Igor: su ventana, su lógica, sus frases y sus noticias | `packages/app/src/igor/` (`Igor.tsx`, `recommend.ts`, `lines.ts` y `lines/`, `news.json`) |
| Quién atiende cada juego (imágenes, frases, noticias y reglas) | `packages/app/src/igor/hosts.ts` |
| Gorm: sus frases y sus noticias | `packages/app/src/igor/gorm/` |
| Imágenes de Igor y de Gorm | `packages/app/src/assets/igor/` y `assets/gorm/` |
| Pruebas | `packages/app/tests/igor.test.ts`, `gorm.test.ts` y `gorm.spec.ts` |
| Copias de trabajo (el Excel, datos sueltos; no se suben a git) | `referencias/_etiquetas/` |

## Formato de `MoM.json`

Un objeto por escenario, con la clave de la tienda (la sección de `manifestDownload.ini`, como `Possessed`). Cada uno tiene cinco partes. Las tres primeras las rellena el script; las dos últimas, una persona:

| Parte | Quién | Qué lleva |
| --- | --- | --- |
| `store` | script | De la tienda: nombres y sinopsis (español e inglés), autor, jugadores (`[mín, máx]`; si el escenario no lo dice, 2–5 como Valkyrie), duración del autor (`authorLength`), duración media real, partidas, valoración, % de victorias, dificultad del autor, expansiones necesarias (`packs`), fecha y portada (`url` + `image`) |
| `files` | script | Del paquete descargado: idiomas, número de aventuras (`quests`), eventos, losetas, apariciones de monstruos (`spawns`), puzles y palabras del texto |
| `computed` | script | Etiquetas por reglas (tabla de abajo) |
| `judged` | persona | `setting` (ambiente), `tags` (etiquetas de criterio), `remove` (etiquetas por regla que el revisor quitó), `idealPlayers` (lo que recomienda el autor) y `notes` (notas para el revisor; **no** salen en la app) |
| `review` | persona | `reviewed` (si alguien lo ha revisado) y `comments` (comentarios del revisor) |

Las etiquetas que usa la app son las de `computed` más las de `judged.tags`, menos las de `judged.remove`.

### Etiquetas por reglas (`computed`)

| Etiqueta | En el Excel | Regla |
| --- | --- | --- |
| `solo` | Admite solitario | Mínimo de jugadores = 1 |
| `sixPlus` | 6 o más jugadores | Máximo de jugadores ≥ 6 |
| `short` | Duración reducida | Menos de 90 min: la media real si hay 10 partidas o más; si no, el máximo del autor |
| `long` | Largo | Más de 180 min, con el mismo criterio (el mínimo del autor) |
| `hard` | Difícil | Menos del 50 % de victorias con 20 partidas o más |
| `combat` | Combate | 25 apariciones de monstruos o más, o el autor lo anuncia (`judged.tags` con `combat`) |
| `littleCombat` | Poco combate | 3 apariciones o menos |
| `puzzles` | Puzles | 5 puzles o más, o el autor los anuncia |
| `narrative` | Narrativo | 18.000 palabras o más en su idioma principal (no en los generados por partes: Pruebas, Faraón, Hielo) |

### Etiquetas de criterio (`judged.tags`)

`beginners` (para principiantes: solo si el autor lo dice), `deduction` (al final hay que señalar a alguien), `replayable`, `timer` (contrarreloj), `campaign` (campaña o serie), `chooseDifficulty`, `multipleEndings`, `hiddenRoles`, `competitive`, `escapeRoom`, `humour`, `fixedInvestigator` (para jugar solo con un investigador concreto) y `adult` (contenido adulto: solo si el autor lo avisa; da el +18 de la tarjeta).

Ambientes (`setting`): `mansion`, `city`, `town`, `building` (manicomio, museo, hotel, iglesia…), `coast`, `ship`, `forest`, `jungle`, `train`, `otherWorld`, `various`, o `null` si la ficha no lo dice.

### La regla de los spoilers

Las etiquetas y los ambientes dicen **qué tipo de partida es, nunca qué pasa**. «Deducción» dice que al final hay que señalar a alguien, no a quién. Si algo es una sorpresa de la historia (una traición, un final), **no** se etiqueta, aunque esté en los ficheros: se avisa en `notes` con «REVISAR» para que decida el revisor. Por ejemplo, *Drácula* y *Artefactos robados*.

## Cómo se hizo (23 de octubre de 2026)

1. **Datos**: `actualizar.py` leyó la tienda (`referencias/valkyrie-store`) y los 169 paquetes (`referencias/descargas`).
2. **Criterio**: Claude leyó la sinopsis y la descripción de cada escenario, en español o en inglés, y buscó en sus textos señales de roles ocultos (pasa el dispositivo, en secreto, traidor…), de azar, de finales y de contrarreloj. Revisó a mano cada escenario donde saltaba alguna señal: casi todas eran ambientación. Con eso puso ambiente, etiquetas de criterio y notas.
3. **Revisión**: el Excel (`excel.py exportar`) va a alguien que conozca los escenarios. Lo que corrija vuelve a la guía con `excel.py importar`.

## Cuando lleguen escenarios nuevos

1. Bajar la tienda y los paquetes al día: `node referencias/clonar.mjs` y `node referencias/descargar-escenarios.mjs`.
2. `py -3 herramientas\guia-escenarios\actualizar.py`. Refresca los datos y las reglas de todos, conserva lo escrito a mano y lista los **nuevos**, que entran con `judged` vacío y `review.reviewed` en `false`.
3. Rellenar el `judged` de los nuevos: a mano, en el JSON, o pidiéndoselo a Claude («lee los escenarios nuevos de la guía y ponles ambiente, etiquetas y notas como dice `docs/guia-escenarios.md`»), con el mismo vocabulario y la regla de los spoilers.
4. Si hay revisor: `py -3 herramientas\guia-escenarios\excel.py exportar`, se le pasa el Excel de `referencias/_etiquetas/` y, cuando lo devuelva, `py -3 herramientas\guia-escenarios\excel.py importar ruta\al\excel.xlsx`.
5. Subir `packages/app/src/guide/MoM.json` y `D2E.json`.

`actualizar.py` rehace las dos guías; con `--game MoM` o `--game D2E`, solo una. `excel.py` trabaja con la de Mansiones, y con `--descent` al final, con la de Descent.

Un escenario que ya no está en la tienda sale de la guía (el script lo avisa). Uno que la guía no conoce (más nuevo que ella, o uno que añadió el jugador) no tiene etiquetas: el filtro por tipo lo oculta mientras haya tipos marcados, e Igor no lo recomienda.

## Igor

Igor es una prueba para Halloween de 2026: un mayordomo de castillo, entre Lovecraft y *El jovencito Frankenstein*, que habla con frases fijas elegidas al azar, todavía sin IA. Sale abajo a la derecha del menú de Mansiones. Saluda (con frases de Halloween entre el 20 de octubre y el 2 de noviembre), comenta las noticias y recomienda tres aventuras tras **tres preguntas como mucho**:

- Siempre pregunta primero cuántos juegan, porque es lo que más descarta.
- Después elige, entre experiencia, tiempo, estilo y saga, la pregunta cuyas respuestas mejor reparten lo que queda. Así cada respuesta cuenta, y cambia un poco el orden de una vez a otra.
- Nunca ofrece escenarios que el jugador haya marcado como jugados, ni los que piden expansiones que no tiene en su colección.
- Puntúa por valoración, partidas, lo que encaja con las respuestas y si está en el idioma del jugador. Prefiere la primera parte de una saga (lo deduce de las notas) y no repite autor ni ambiente entre las tres si puede evitarlo.
- «Llévame a ella» abre la ficha si el escenario ya está descargado. Si no, lleva a su tarjeta en la lista y la ilumina, para que el jugador decida si la baja.

**Sus frases** están en `packages/app/src/igor/lines/`, un fichero por cada uno de los 13 idiomas de Valkyrie. `lines.ts` dice para qué es cada tipo de frase. Las escribió Claude en español e inglés y las tradujo a los demás manteniendo el tono, así que conviene que las repase un nativo. Cada tipo de frase tiene varias; para darle más variedad, basta añadir líneas a las listas de cada idioma (no hace falta que tengan las mismas en todos). Un test (`igor.test.ts`) comprueba que ningún idioma se deja un tipo de frase ni una respuesta.

**Noticias y promociones**: en `packages/app/src/igor/news.json`. Cada noticia tiene:

```json
{
  "id": "2026-11-nueva-aventura",
  "scenario": "ClaveDeLaTienda",
  "from": "2026-11-01",
  "until": "2026-11-15",
  "text": { "Spanish": "Ha llegado una historia nueva y escalofriante: …", "English": "A new, chilling tale has arrived: …" }
}
```

- `id`: único. Igor saluda con la noticia más reciente que el jugador no haya visto y la recuerda en `config.ini` (`[Universalis] igorSeen`), para no repetirla en el saludo.
- `scenario`: la clave de la tienda, como en `MoM.json`. Si se pone, Igor enseña su tarjeta con «Llévame a ella». Puede faltar en un aviso sin aventura.
- `from` / `until`: fechas en que se muestra, las dos incluidas.
- `text`: por idioma de Valkyrie; sin el del jugador, se usa el inglés. Conviene ponerla en los 13.

Mientras haya una noticia sin ver, el retrato de Igor lleva una brasa encendida. Para promocionar algo basta con decirle a Claude qué escenario, qué decir y entre qué fechas.

## La guía de Descent (`D2E.json`)

Se hizo el 2 de enero de 2027 con las 48 aventuras de Descent de la tienda (las misiones de DooM quedan fuera). Claude leyó la ficha, la introducción y las reglas de cada una; **ninguna está revisada todavía por alguien que la haya jugado** (`review.reviewed` en `false`). Mismo formato que la de Mansiones, con estas diferencias:

- **`store`**: si la aventura no dice el máximo de jugadores, 4. La media real de tiempo se descarta cuando no cabe en lo que dice el autor (menos de 0,6 veces su mínimo o más de 2,5 veces su máximo): en Descent hay pocas partidas y muchas dejadas a medias.
- **`files.story`**: palabras de ambientación (lo que va en cursiva) del idioma principal.
- **`judged.pitch`**: la frase con la que Gorm la presenta, en español e inglés, sin destripar nada. Sustituye a la sinopsis en su ventana, porque muchas solo dicen «adaptación digital de la aventura…».
- **`judged.needsAny`**: pide una de estas expansiones, aunque la tienda no lo diga (*Las cadenas de Castrohiel*: `MoB` o `TCTR`).
- Ambientes propios: `castle`, `cave`, `crypt`, `desert`, `island`, `mountain`, `prison`, `ruins`, `swamp`, `temple`, `village`.
- Etiquetas de criterio propias: `twoParts` (las parejas de Acto I y Acto II) e `investigation`. `campaign` es solo una campaña de verdad, y `replayable`, las aventuras de encuentros al azar.

| Etiqueta por reglas | Regla en Descent |
| --- | --- |
| `short` | 100 min o menos: la media real si es creíble y hay 10 partidas o más; si no, el máximo del autor |
| `long` | 180 min o más: con el mismo criterio, o el punto medio entre el mínimo y el máximo del autor |
| `hard` | Menos del 65 % de victorias con 7 partidas o más, o dificultad del autor de 0,9 o más |
| `beginners` | Dificultad del autor de 0,3 o menos, salvo las de un solo héroe |
| `combat` | 45 apariciones de monstruos o más, menos en las campañas |
| `narrative` | 3.500 palabras de ambientación o más, o una campaña; no en las de encuentros al azar |

Por revisar: *Senescales del Secreto* tiene un 22 % de victorias, pero con 5 minutos de media por partida, así que se le quitó `hard`.

## Gorm

Gorm Medio Barril, un enano veterano acodado en un barril, atiende el menú de Descent desde el 2 de enero de 2027. Las imágenes son de kozka. Usa la ventana de Igor, con esto distinto (`hosts.ts`, `lively`):

- **Cada frase lleva su imagen**: en `gorm/Spanish.ts` y `English.ts`, lo que va antes de `|` es el nombre de la imagen (`laugh|¡Ja!…`). Sus frases salen una detrás de otra, y la imagen cambia con ellas.
- **La jarra**: pulsar su imagen es tocarle la jarra (`jug`, en orden, y `jugEmpty` cuando se acaba).
- **Se duerme** a los 40 segundos sin respuesta (`asleep`) y se despierta al pulsar algo (`awake`).
- **Frases raras** (`rare`, las de la estatua): un 12 % de las veces, en lugar de la charla.
- **Cómo elige** (`GORM_RULES` en `recommend.ts`): pregunta cuántos sois, después si una partida o una campaña, que es un límite y no un gusto, y una tercera cosa. A quien juega solo le ofrece también las de dos héroes. Las notas de pocas partidas pesan menos.
- **Idiomas**: español e inglés; los otros 11 leen el inglés hasta que kozka apruebe el español. El botón sí está en los 13.
- **Noticias**: `gorm/news.json`, vacío, con el mismo formato que las de Igor.

Para cambiar una imagen, WebP de 540×720 en `assets/gorm/gorm-<nombre>.webp`. El botón, `gorm-button.webp` (195×260, óvalo), es un recorte de la cara de `barrel`. En las diez se cambió el dibujo del broche de la capa por uno liso: el nudo original, inclinado y en pequeño, recordaba a una esvástica.

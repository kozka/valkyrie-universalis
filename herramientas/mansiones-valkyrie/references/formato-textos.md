# Formato de los textos: colores, marcas y fórmulas

Cada clase de cosa que dice un texto lleva siempre el mismo formato, para que la mesa vea de un
vistazo qué tiene que hacer: una tirada, lo que gana, lo que pierde, qué colocar o una nota de
reglas. La narración va sin color; el color es para el juego. Sale del trabajo de formato de
*La bruma maldita 2* (EGG, tienda de Valkyrie), que lo usa en todo el escenario.

Lo que se dice, en cambio, son las **fórmulas de la app oficial**, las mismas que repiten casi todos
los escenarios de la tienda (§3): la mesa las conoce y las lee sin pensar. Y nada de explicar lo que
la app ya enseña.

Las marcas son el texto enriquecido de Unity que lee Valkyrie (`formato-escenario.md` §17): `<b>`,
`<i>` y `<color=#RRGGBB>…</color>`. Los colores están pensados para el fondo oscuro de las ventanas
de Valkyrie y de Valkyrie Universalis.

## Índice

1. [La paleta](#1-la-paleta)
2. [Cómo se monta una ventana](#2-cómo-se-monta-una-ventana)
3. [Las fórmulas de siempre](#3-las-fórmulas-de-siempre)
4. [Plantillas para copiar](#4-plantillas-para-copiar)
5. [La descripción del escenario](#5-la-descripción-del-escenario)
6. [Reglas de escritura de las marcas](#6-reglas-de-escritura-de-las-marcas)

## 1. La paleta

| Qué es | Formato | Ejemplo |
|---|---|---|
| **Narración** y diálogo | Sin color; lo que dice un personaje, entre «» | Margaret retuerce un pañuelo. «Por favor, encuéntrenlo.» |
| Cartas, diarios, voces | `<i>…</i>` | `<i>«14 de octubre. El Horologium no miente.»</i>` |
| **Nombre propio** de un personaje | `<b>…</b>`, la primera vez en cada ventana | `<b>Margaret Thorne</b> os espera con un candil.` |
| Título de sala, capítulo o epílogo | `<b>…</b>` en su propia línea, arriba | `<b>El taller</b>` |
| **Investigador al azar** y apodos de partida | Cian `#00FFFF` | `<color=#00FFFF>{rnd:hero}</color>`, `<color=#00FFFF>el Infectado</color>` |
| **Separador** entre la narración y el juego | Caqui `#BDB76B` | `<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>` |
| **Tirada**: el atributo | Azul `#00BFFF` y negrita; los éxitos que hacen falta, detrás con dos puntos | `<color=#00BFFF><b>{lore}</b></color>:2` |
| Atributo que anula Daño u Horror | El mismo azul | `(anulado por <color=#00BFFF><b>{agility}</b></color>)` |
| **Acción** que cuesta | Violeta `#7B68EE`, en los botones y donde se gasta | `<color=#7B68EE>{action}</color> Buscar` |
| **Lo que se gana**: Pistas, descartar Daño u Horror, objetos, estados buenos, acciones de más, entrar en la zona explorada | Verde `#7CFC00`, entre «» | `<color=#7CFC00>«Ganas 1{clue}»</color>` |
| **Lo que se pierde**: Daño, Horror, Pistas, objetos, estados malos, muertes | Carmesí `#DC143C`, entre «» y con ⚠ | `<color=#DC143C>«⚠ Sufres 1 de Horror»</color>` |
| **Colocar** (instrucción de montaje del tablero) | Oro `#FFD700`, entre ⪻ ⪼ | `<color=#FFD700>⪻Coloca el módulo {c:TileTaller}⪼</color>` |
| **Nota** que aclara una regla | Gris azulado `#7D90A6`, empieza por «Nota:» | `<color=#7D90A6>Nota: la llave sirve para las dos puertas.</color>` |
| **Aviso importante** | Naranja `#FF8C00`, entre ⚠ | `<color=#FF8C00>⚠ Queda muy poco tiempo ⚠</color>` |
| **Reglas** nuevas del escenario | Almendra `#FFEBCD`, «Reglas:» y una línea con ▪ por regla | `<color=#FFEBCD>Reglas:\n▪ …\n▪ …</color>` |
| Recurso o mecánica propia (la Corrupción de *La bruma*) | Aguamarina `#66CDAA`, siempre el mismo nombre | `<color=#66CDAA>1 carta de Corrupción</color>` |
| **Mitos** propios: marca al principio del texto | Morado `#800080`, negrita | `<color=#800080><b>✦</b></color> La niebla se espesa…` |

- **Un color, un significado**, en todo el escenario. Lo bueno siempre verde, lo malo siempre
  carmesí, aunque el texto sea corto.
- Los estados del juego (Aturdido, Concentrado, Envenenado…) llevan el color de lo que suponen:
  `<color=#DC143C>«⚠ Quedas Aturdido»</color>`, `<color=#7CFC00>«Quedas Concentrado»</color>`.
- *La bruma maldita 2* marca los Mitos con ✡; aquí se usa ✦, que no es un símbolo religioso.
- Lo que se gana y lo que se pierde se escribe con los términos oficiales (`reglas-mom.md` §17):
  «Sufres 2 de Daño», «Sufres 1 de Horror boca abajo», «Ganas 1{clue}» (o «Ganas 1 Pista»), «Ganas
  el Objeto único {c:QItemLlave}».

## 2. Cómo se monta una ventana

Primero lo que se ve; después, tras el separador y cada cosa en su línea, lo que hay que hacer:

```text
EventPlanos.text,"Círculos dentro de círculos y cálculos en latín. Alguien ha rodeado una fecha: el 3 de noviembre.\n<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>\n<color=#00BFFF><b>{lore}</b></color>:2"
EventPlanos.button1,Éxito
EventPlanos.button2,Fallo
EventPlanosExito.text,"No es un reloj: es un calendario que cuenta hacia atrás.\n\n<color=#7CFC00>«Ganas 1{clue}»</color>"
EventPlanosFallo.text,"Las ecuaciones se retuercen ante tus ojos.\n\n<color=#DC143C>«⚠ Sufres 1 de Horror boca abajo»</color>"
```

- **Tirada**: el atributo en azul y, detrás, los éxitos que hacen falta (`:2`), en su propia línea
  tras el separador, como en *La bruma maldita 2*. Sin número si se acumulan (lo dice la nota).
- **Exploración**: la cadena que revela una zona termina con la frase de la app oficial, en verde
  (`patrones.md` §2): `<color=#7CFC00>«Tienes la oportunidad de moverte 1 espacio hacia la zona explorada»</color>`
- **Montaje**: lo que hay que poner va en oro, al final, después de la descripción de la sala; el
  módulo, por su nombre oficial (§3):
  `<color=#FFD700>⪻Coloca el módulo {c:TileTaller} y una ficha de Pared en el lugar señalado⪼</color>`.
- **Pistas iniciales**: al colocar a los investigadores, tras el oro, en verde y con el número:
  `<color=#7CFC00>«Cada investigador comienza con 2{clue}»</color>` (`patrones.md` §1).
- **Monstruos**: su texto de aparición termina con
  `<color=#FFD700>⪻Coloca un Sectario en el lugar señalado⪼</color>`; sus ataques propios dicen el
  daño en carmesí con el atributo que lo anula en azul.
- **Varios efectos**: una línea cada uno, en el orden en que se aplican.
- **Botones**: `<color=#7B68EE>{action}</color>` delante de lo que cuesta una acción; las opciones
  gratis de una ficha o de una elección, con un guion delante, como en *La bruma maldita 2*
  (`– Leer`, `– Ignorar`); «Continuar» y «Cerrar», tal cual. Nada más de color en el botón (las
  etiquetas cortas se leen mejor). Los de resultado de una tirada se llaman «Éxito» y «Fallo», sin
  color.

## 3. Las fórmulas de siempre

Lo que se repite en cada escenario se dice con las palabras de la app oficial, que son las que usa
casi toda la tienda: la mesa las reconoce sin leerlas dos veces. Recuento en los 154 escenarios de la
tienda con textos en español y los 97 con textos en inglés (diciembre de 2026):

| Para | En español | En la tienda | En inglés |
|---|---|---|---|
| Colocar un módulo | `Coloca el módulo {c:TileTaller}`; varios: `Coloca los módulos {c:TileA} y {c:TileB}` | «Coloca el módulo», 133 de 154 | `Place the {c:TileTaller} tile` |
| Colocar fichas, figuras y monstruos | `Coloca una ficha de Búsqueda en el lugar señalado`; varias: `en los lugares señalados` | «en el lugar señalado», 132 | `Place a Search token as indicated` |
| Colocar a los investigadores | `Coloca a los investigadores en el lugar señalado` | 45 (y 18 con «las miniaturas de») | `Place the investigators as indicated` |
| Pistas iniciales | `Cada investigador comienza con 2{clue}` | «comienza con», 41; «empieza con», 11 | `Each investigator starts with 2{clue}` |
| Entrar en la zona tras explorar | `Tienes la oportunidad de moverte 1 espacio hacia la zona explorada` | 55, y 58 con «avanzar»; también *La bruma maldita 2* | `You may move 1 space into the explored area` |
| Botones de una tirada | `Éxito` y `Fallo` | botones «Éxito», 61, y «Fallo», 84 (los demás nombres, menos de 10) | `Pass` y `Fail` |
| Ficha de Búsqueda | `{action} Buscar`, o un verbo concreto: `{action} Examinar el escritorio` | botón «{action} Buscar», 78 | `{action} Search` |
| Ficha de Exploración | `{action} Explorar`, o `{action} Abrir la puerta` | botón «{action} Explorar», 68 | `{action} Explore` |

- **El módulo, siempre por su nombre.** Valkyrie cambia `{c:TileTaller}` por el nombre oficial del
  módulo en el idioma de cada jugador («Callejón 1», «Alley 1»), el que la mesa busca entre las
  piezas. El nombre de la historia («el vestíbulo de la obra») va en la narración, no en la
  instrucción: «Coloca la loseta del vestíbulo» no dice qué pieza coger.
- **Nada de explicar lo que la app ya enseña.** Dónde va cada cosa lo dibuja el mapa: sobran «como
  se ve en la app», «como se muestra en la pantalla», «junto al aparcamiento», «al fondo». Con
  «Coloca el módulo {c:…}» o «… en el lugar señalado» basta.
- **Sin fórmulas propias para lo de siempre.** Una frase nueva para moverse tras explorar o para las
  Pistas iniciales obliga a leerla con atención cada vez; la de siempre se reconoce de un vistazo. Lo
  propio del escenario va en la narración.
- La palabra oficial es **módulo** (`reglas-mom.md` §17.7): «loseta» vale al diseñar, pero no en los
  textos que lee la mesa.
- `validar.py` y el editor de Valkyrie Universalis avisan de los módulos que no nombra ningún texto y
  de las frases que remiten a lo que se ve en la app.

## 4. Plantillas para copiar

En español:

```text
<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>
<color=#00BFFF><b>{observation}</b></color>:2
<color=#FFD700>⪻Coloca el módulo {c:TileTaller}⪼</color>
<color=#FFD700>⪻Coloca una ficha de Búsqueda en el lugar señalado⪼</color>
<color=#FFD700>⪻Coloca a los investigadores en el lugar señalado⪼</color>
<color=#FFD700>⪻Coloca un Profundo en el lugar señalado⪼</color>
<color=#7CFC00>«Cada investigador comienza con 2{clue}»</color>
<color=#7CFC00>«Tienes la oportunidad de moverte 1 espacio hacia la zona explorada»</color>
<color=#7CFC00>«Ganas 1{clue}»</color>
<color=#7CFC00>«Descarta 2 cartas de Daño»</color>
<color=#7CFC00>«Descarta 1 carta de Horror boca abajo»</color>
<color=#7CFC00>«Ganas el Objeto único {c:QItemLlave}»</color>
<color=#7CFC00>«Puedes realizar otra acción»</color>
<color=#DC143C>«⚠ Sufres 1 de Horror»</color>
<color=#DC143C>«⚠ Sufres 3 de Daño (anulado por <color=#00BFFF><b>{agility}</b></color>)»</color>
<color=#DC143C>«⚠ Pierdes 1{clue}»</color>
<color=#DC143C>«⚠ Quedas Aturdido»</color>
<color=#7D90A6>Nota: los éxitos se acumulan entre intentos.</color>
<color=#FF8C00>⚠ Queda muy poco tiempo ⚠</color>
<color=#FFEBCD>Reglas:\n▪ \n▪ </color>
<color=#800080><b>✦</b></color> 
<color=#00FFFF>{rnd:hero}</color>
<color=#7B68EE>{action}</color> 
```

En inglés, las mismas marcas con las fórmulas de §3: `<color=#00BFFF><b>{lore}</b></color>:2`,
`<color=#FFD700>⪻Place the {c:TileTaller} tile⪼</color>`, `<color=#FFD700>⪻Place a Deep One as indicated⪼</color>`,
`<color=#7CFC00>«Each investigator starts with 2{clue}»</color>`,
`<color=#7CFC00>«You may move 1 space into the explored area»</color>`, `<color=#7CFC00>«You gain 1{clue}»</color>`,
`<color=#DC143C>«⚠ You suffer 1 Horror»</color>`, `<color=#7D90A6>Note: …</color>`.

En el editor de escenarios de **Valkyrie Universalis**, el botón **Estilos** de las herramientas de cada
texto pone estos formatos: alrededor de lo seleccionado o, sin nada seleccionado, escribe el ejemplo donde
está el cursor, seleccionado para escribir encima. En un evento que coloca módulos ofrece además **Colocar
el módulo**, que escribe la frase con sus nombres (`{c:…}`). Sus comprobaciones avisan de lo mismo que
`validar.py`: etiquetas mal cerradas, colores que Valkyrie no conoce, exploraciones que no dicen que se
puede entrar en la zona nueva, arranques que no dicen con cuántas Pistas se empieza, módulos que no
nombra ningún texto y frases que remiten a lo que se ve en la app.

## 5. La descripción del escenario

`quest.description` se ve en la lista y en los detalles del escenario. *La bruma maldita 2* la ordena
así, y queda bien:

```text
<color=#FFD700>✧･ﾟ</color> <b>LA CASA DEL RELOJERO</b> <color=#FFD700>･ﾟ✧</color>
<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>
Sinopsis en dos o tres frases, sin destripar nada.
<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>
<color=#FF8C00>⚠ AVISO ⚠</color> Lo que conviene saber antes de empezar (mucho texto, se juega en dos sesiones…).
<color=#BDB76B>⊱⋆⊰</color> <b>VALORACIÓN</b> <color=#BDB76B>⊱⋆⊰</color>
<color=#FFD700>Duración:</color> ★★★☆☆ <i>「Media」</i>
<color=#FFD700>Combate:</color> ★★☆☆☆ <i>「Ligero」</i>
<color=#FFD700>Enigmas:</color> ★★★★☆ <i>「Desafiante」</i>
```

## 6. Reglas de escritura de las marcas

- **Cierra cada etiqueta**, en orden inverso al de apertura: `<color=#00BFFF><b>{lore}</b></color>`.
  Una etiqueta de cierre que no tiene apertura se ve tal cual en la ventana, y una sin cerrar colorea
  hasta el final del texto. `validar.py` avisa de las dos y de los colores que Valkyrie no conoce.
- Colores como `#RRGGBB` (o los nombres de Unity: `red`, `green`, `blue`, `yellow`, `orange`,
  `purple`, `cyan`, `white`…). Sin comillas.
- Nunca partas una marca de Valkyrie con una etiqueta (`{c:QItem<b>Llave</b>}` no funciona): la
  etiqueta va fuera, `<b>{c:QItemLlave}</b>`.
- `<size>` no: las ventanas tienen tamaños distintos en cada pantalla.
- **Traducciones**: las mismas etiquetas en cada `Localization.<Idioma>.txt`; se traduce lo de dentro.
- **Símbolos**: ⚠, ━, ⊱, ⋆, ⊰, ⪻, ⪼, ▪, ✦ y ★ se ven en Valkyrie de escritorio y en Valkyrie
  Universalis. Si en algún dispositivo uno sale como un cuadrado, quítalo: el color basta. Evita los
  emojis de colores (☠️, ⚔️), que cada sistema dibuja a su manera.
- El formato no sustituye a escribir claro: la frase tiene que entenderse sin colores (quien juega
  con la voz del lector los oye sin ellos).

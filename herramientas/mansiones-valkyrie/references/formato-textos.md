# Formato de los textos: colores y marcas

Cada clase de cosa que dice un texto lleva siempre el mismo formato, para que la mesa vea de un
vistazo qué tiene que hacer: una tirada, lo que gana, lo que pierde, dónde poner una figura o una
nota de reglas. La narración va sin color; el color es para el juego. Sale del trabajo de formato de
*La bruma maldita 2* (EGG, tienda de Valkyrie), que lo usa en todo el escenario.

Las marcas son el texto enriquecido de Unity que lee Valkyrie (`formato-escenario.md` §17): `<b>`,
`<i>` y `<color=#RRGGBB>…</color>`. Los colores están pensados para el fondo oscuro de las ventanas
de Valkyrie y de Valkyrie Universalis.

## Índice

1. [La paleta](#1-la-paleta)
2. [Cómo se monta una ventana](#2-cómo-se-monta-una-ventana)
3. [Plantillas para copiar](#3-plantillas-para-copiar)
4. [La descripción del escenario](#4-la-descripción-del-escenario)
5. [Reglas de escritura de las marcas](#5-reglas-de-escritura-de-las-marcas)

## 1. La paleta

| Qué es | Formato | Ejemplo |
|---|---|---|
| **Narración** y diálogo | Sin color; lo que dice un personaje, entre «» | Margaret retuerce un pañuelo. «Por favor, encuéntrenlo.» |
| Cartas, diarios, voces | `<i>…</i>` | `<i>«14 de octubre. El Horologium no miente.»</i>` |
| **Nombre propio** de un personaje | `<b>…</b>`, la primera vez en cada ventana | `<b>Margaret Thorne</b> os espera con un candil.` |
| Título de sala, capítulo o epílogo | `<b>…</b>` en su propia línea, arriba | `<b>El taller</b>` |
| **Investigador al azar** y apodos de partida | Cian `#00FFFF` | `<color=#00FFFF>{rnd:hero}</color>`, `<color=#00FFFF>el Infectado</color>` |
| **Separador** entre la narración y el juego | Caqui `#BDB76B` | `<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>` |
| **Tirada**: el atributo | Azul `#00BFFF` y negrita; los éxitos que hacen falta, detrás entre paréntesis | `Realiza una tirada de <color=#00BFFF><b>{lore}</b></color> (2).` |
| Atributo que anula Daño u Horror | El mismo azul | `(anulado por <color=#00BFFF><b>{agility}</b></color>)` |
| **Acción** que cuesta | Violeta `#7B68EE`, en los botones y donde se gasta | `<color=#7B68EE>{action}</color> Registrar el escritorio` |
| **Lo que se gana**: Pistas, descartar Daño u Horror, objetos, estados buenos, acciones de más, moverse gratis | Verde `#7CFC00`, entre «» | `<color=#7CFC00>«Ganas 1{clue}»</color>` |
| **Lo que se pierde**: Daño, Horror, Pistas, objetos, estados malos, muertes | Carmesí `#DC143C`, entre «» y con ⚠ | `<color=#DC143C>«⚠ Sufres 1 de Horror»</color>` |
| **Colocar** (instrucción de montaje del tablero) | Oro `#FFD700`, entre ⪻ ⪼ | `<color=#FFD700>⪻Coloca un Fantasma aquí⪼</color>` |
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
EventPlanos.text,"Círculos dentro de círculos y cálculos en latín. Alguien ha rodeado una fecha: el 3 de noviembre.\n<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>\nRealiza una tirada de <color=#00BFFF><b>{lore}</b></color> (2)."
EventPlanosExito.text,"No es un reloj: es un calendario que cuenta hacia atrás.\n\n<color=#7CFC00>«Ganas 1{clue}»</color>"
EventPlanosFallo.text,"Las ecuaciones se retuercen ante tus ojos.\n\n<color=#DC143C>«⚠ Sufres 1 de Horror boca abajo»</color>"
```

- **Exploración**: la ventana que revela la zona termina siempre con la misma frase, en verde
  (la app oficial deja entrar a quien explora; `patrones.md` §2):
  `<color=#7CFC00>«Quien ha explorado puede moverse gratis 1 espacio a la zona que acaba de revelar»</color>`
- **Montaje**: lo que hay que poner va en oro, al final, después de la descripción de la sala:
  `<color=#FFD700>⪻Coloca {c:TileTaller} y una ficha de Pared donde se indica⪼</color>`.
- **Pistas iniciales**: al colocar a los investigadores, tras el oro, en verde y con el número:
  `<color=#7CFC00>«Cada investigador empieza con 2{clue}»</color>` (`patrones.md` §1).
- **Monstruos**: su texto de aparición termina con `<color=#FFD700>⪻Coloca un Sectario aquí⪼</color>`;
  sus ataques propios dicen el daño en carmesí con el atributo que lo anula en azul.
- **Varios efectos**: una línea cada uno, en el orden en que se aplican.
- **Botones**: `<color=#7B68EE>{action}</color>` delante de lo que cuesta una acción; nada más de
  color en el botón (las etiquetas cortas se leen mejor). Los de resultado de una tirada se llaman
  «Superada» y «Fallada», sin color.

## 3. Plantillas para copiar

En español:

```text
<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>
Realiza una tirada de <color=#00BFFF><b>{observation}</b></color> (2).
<color=#7CFC00>«Cada investigador empieza con 2{clue}»</color>
<color=#7CFC00>«Ganas 1{clue}»</color>
<color=#7CFC00>«Descarta 2 cartas de Daño»</color>
<color=#7CFC00>«Descarta 1 carta de Horror boca abajo»</color>
<color=#7CFC00>«Ganas el Objeto único {c:QItemLlave}»</color>
<color=#7CFC00>«Puedes realizar otra acción»</color>
<color=#7CFC00>«Quien ha explorado puede moverse gratis 1 espacio a la zona que acaba de revelar»</color>
<color=#DC143C>«⚠ Sufres 1 de Horror»</color>
<color=#DC143C>«⚠ Sufres 3 de Daño (anulado por <color=#00BFFF><b>{agility}</b></color>)»</color>
<color=#DC143C>«⚠ Pierdes 1{clue}»</color>
<color=#DC143C>«⚠ Quedas Aturdido»</color>
<color=#FFD700>⪻Coloca un Profundo aquí⪼</color>
<color=#7D90A6>Nota: los éxitos se acumulan entre intentos.</color>
<color=#FF8C00>⚠ Queda muy poco tiempo ⚠</color>
<color=#FFEBCD>Reglas:\n▪ \n▪ </color>
<color=#800080><b>✦</b></color> 
<color=#00FFFF>{rnd:hero}</color>
<color=#7B68EE>{action}</color> 
```

En inglés, las mismas marcas: `Make a <color=#00BFFF><b>{lore}</b></color> test (2).`,
`<color=#7CFC00>«Each investigator starts with 2{clue}»</color>`, `<color=#7CFC00>«You gain 1{clue}»</color>`, `<color=#DC143C>«⚠ You suffer 1 Horror»</color>`,
`<color=#FFD700>⪻Place a Deep One here⪼</color>`, `<color=#7D90A6>Note: …</color>`,
`<color=#7CFC00>«The investigator who explored may move 1 space into the revealed area for free»</color>`.

En el editor de escenarios de **Valkyrie Universalis**, el botón **Estilos** de las herramientas de cada
texto pone estos formatos: alrededor de lo seleccionado o, sin nada seleccionado, escribe el ejemplo donde
está el cursor, seleccionado para escribir encima. Sus comprobaciones avisan de lo mismo que `validar.py`:
etiquetas mal cerradas, colores que Valkyrie no conoce, exploraciones que no dicen que se puede entrar en
la zona nueva y arranques que no dicen con cuántas Pistas se empieza.

## 4. La descripción del escenario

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

## 5. Reglas de escritura de las marcas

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

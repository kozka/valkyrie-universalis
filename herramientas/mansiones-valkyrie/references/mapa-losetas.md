# Mapa: coordenadas, losetas y colocación de fichas

Cómo colocar losetas, fichas y monstruos en Valkyrie sin que queden descolocadas. Todo verificado
en `Quest.cs` (dibujo de losetas y fichas) y comprobado con los escenarios publicados.

## 1. Sistema de coordenadas

- La unidad es el "cuadrado" de Descent: **1 espacio de MoM = 3,5 unidades** (1024 px de arte).
- **x crece hacia la derecha (este) e y crece hacia ARRIBA (norte)**, como en matemáticas.
  Hacia abajo en la pantalla las y son negativas.
- El editor ajusta (snap) las losetas a múltiplos de **3,5** y los objetos a múltiplos de **1,75**
  (centro o borde de un espacio). En el `.ini` se puede escribir cualquier posición y Valkyrie la
  respeta (una loseta desplazada medio espacio, 1,75, es válida y a veces necesaria con bordes
  abiertos), pero en el editor no se podrá arrastrar a ese sitio. `mapa.py --colocar` marca esos
  candidatos como "media rejilla".

## 2. Losetas

Una loseta en `(xposition, yposition)` con `rotation=0` tiene su **esquina superior izquierda** en ese
punto y ocupa `[x, x+W] × [y−H, y]`. `rotation` la gira en sentido **antihorario** alrededor de esa
misma esquina:

| rotation | Rectángulo que ocupa (W = ancho, H = alto a rotación 0) |
|---|---|
| 0 | x ∈ [x, x+W], y ∈ [y−H, y] |
| 90 | x ∈ [x, x+H], y ∈ [y, y+W] |
| 180 | x ∈ [x−W, x], y ∈ [y, y+H] |
| 270 | x ∈ [x−H, x], y ∈ [y−W, y] |

Tamaños (a rotación 0, ver `catalogo.md`):

| Rasgo de la loseta | Tamaño | Espacios |
|---|---|---|
| `small` | 7 × 3,5 | 2 × 1 |
| `medium` | 7 × 7 | 2 × 2 |
| `big` | 10,5 × 7 | 3 × 2 |

Las losetas con **`customImage`** (imagen propia del escenario, formato 21) se colocan distinto: la
imagen se **centra** en `(xposition, yposition)` y mide `ancho_px / 292,57 × alto_px / 292,57`
unidades (292,57 = 1024/3,5 px por unidad en escritorio). Si llevan `top`/`left`, esos píxeles de la
imagen son los que caen en el punto (como el borde de las losetas oficiales). También giran en
sentido antihorario alrededor del punto. Ojo: en Android Valkyrie usa 512/3,5 px por unidad, así que
allí las imágenes propias de losetas, fichas con `tokensize=Original` y MPlace se ven al doble de
tamaño; si importa, prueba en Android.

Ejemplo real (*Exotic Material*): `TileTownSquare` en (0,0) ocupa x 0..7, y −7..0;
`TileStorefront` (7×7) en (7,0) con rotation=180 ocupa x 0..7, y 0..7 (queda al norte); su puerta
sur cae en (5,25 ; 0), y ahí está la ficha `TokenExploreShop`.

### Aberturas (puertas y bordes abiertos)

`assets/geometria_losetas.json` tiene, para las 237 caras oficiales (174 de 2ª edición y 63 de 1ª
edición del kit de conversión: `ck/mom1e-tiles`, `ck/cotw-tiles` y `ck/fa-tiles`), las aberturas de
cada lado a rotación 0 (`P` = puerta de ~1 unidad, `A` = borde abierto). En N y S se miden desde el
extremo oeste; en E y O desde el extremo norte. Solo las losetas de packs de la comunidad (TLE) no
tienen estos datos.

Cómo se leen en el arte (así se revisaron todas las caras, una a una, en diciembre de 2026):

- **Pared**: el marco marrón del borde. **Puerta**: un hueco oscuro en el marco, casi siempre de 1,04
  unidades centrado a 1,75 o 5,25 del extremo (también a 3,5, o a 8,75 en las grandes).
- **Borde abierto**: donde no hay marco y el suelo sigue (calles, jardines, pasillos, agua, simas).
  Suele llevar una línea clara pegada al borde; en las losetas de 1ª edición, un trazo gris con un punto
  en cada extremo, a veces un poco hacia dentro (Chasm).
- **No son aberturas**: ventanas y claraboyas dibujadas sobre el marco (los coches de tren y las salas
  de *Horrific Journeys*), la balaustrada de piedra del balcón (TileSideBalcony) ni el vacío negro
  alrededor del pasadizo de TileSideSecretPassage.
- **Coches de tren**: cada extremo es una puerta o un borde abierto; dos coches seguidos casan siempre
  (puerta↔puerta, puerta↔abierto o abierto↔abierto).
- El agua y las simas que llegan al borde (Pier, Ravine, RopeBridge, River…) cuentan como borde
  abierto: la loseta de al lado sigue el paisaje, aunque nadie pueda cruzarlo andando.

Paso de un punto de la loseta a coordenadas del mundo: en coordenadas locales (u, v) la loseta
ocupa u ∈ [0, W], v ∈ [−H, 0]; un punto del lado N está en (d, 0), del S en (d, −H), del O en
(0, −d), del E en (W, −d). Se gira (u, v) por `rotation` en sentido antihorario y se suma
(xposition, yposition).

**No hagas estas cuentas a mano**: usa el script.

```bash
python scripts/mapa.py --info TileSideKitchen          # tamaño y aberturas de una cara
python scripts/mapa.py MiEscenario                       # informe: dónde está cada loseta, solapes,
                                                         # puertas y a qué llevan, fichas fuera
python scripts/mapa.py MiEscenario --png mapa.png        # dibujo esquemático para revisar
python scripts/mapa.py MiEscenario --colocar TileSideKitchen --junto-a TileVestibulo --lado E
                                                         # xposition/yposition/rotation candidatos
```

## 3. Fichas, monstruos y eventos

- Se **centran** en su posición. Las fichas estándar miden 1×1 unidad.
- **Búsqueda / Interacción / personajes**: dentro de una zona, nunca en una pared ni pisando la
  línea entre dos zonas. Mejor aún: la Búsqueda encima del dibujo que representa (un escritorio, un
  cadáver) y la persona en el centro libre de su zona, sin tapar otra ficha. `losetas.py colocar`
  da esos puntos ya girados (sección 6).
- **Exploración**: en el centro de la puerta que lleva a la zona sin revelar (el informe de
  `mapa.py` da ese punto como "puerta … → fuera del mapa"). En un **borde abierto** (calles,
  muelles, jardines), en el centro del lado de un espacio de ese borde: el informe lo propone
  ("Exploración en (x,y)").
- **Paredes y puertas** (`TokenWallInside`, `TokenDoorInside`…): en el centro de la puerta, sobre el
  borde, con el giro que toca al lado de la puerta en el tablero:

  | Lado de la puerta | `rotation` de la Pared | `rotation` de la Puerta |
  |---|---|---|
  | norte | 0 | 180 |
  | este | 270 | 90 |
  | sur | 180 | 0 |
  | oeste | 90 | 270 |

  El dibujo de estas fichas solo ocupa la mitad de abajo de su imagen (129×154 px a 100 px por
  espacio): con `rotation=0` cuelga 0,77 espacios por debajo de su punto, y Valkyrie gira la ficha
  sobre su centro en sentido antihorario. La Pared va hacia dentro de la loseta que tiene la puerta y
  la Puerta hacia fuera: así lo hacen los escenarios publicados (de 2.293 Paredes y 3.715 Puertas en
  una puerta de una sola loseta, todas menos 5). Con otro giro el dibujo queda al lado de la puerta,
  fuera de la loseta o sobre el suelo de la vecina, y `validar.py` avisa. En una puerta que tienen las
  dos losetas vale el giro de cualquiera de ellas. `Inside` en interiores y `Outside` en calles y
  exteriores. Que las añada el mismo evento que coloca la loseta (la segunda, si la puerta da a otra).
  `nuevo_escenario.py` ya tapa así las puertas que sobran en la loseta inicial. Qué hacen los autores
  con cada puerta, en la sección 7.
- **TokenInvestigators**: marca dónde empiezan los investigadores; se añade y se retira con un
  evento silencioso (patrón en `patrones.md`).
- **Spawn**: la posición es donde se dibuja la miniatura del monstruo (centro del espacio).
- **Eventos con posición**: al dispararse la cámara va ahí. Pon el evento que dice "Coloca la loseta"
  sobre la loseta y el que dice "Coloca una ficha" sobre la ficha.

## 4. Planificar el mapa físico

- Cada loseta física tiene dos caras (`reverse` en el catálogo): **no uses las dos caras en la misma
  partida** salvo que una se retire antes de que aparezca la otra.
- Hay pocas fichas de pared y puerta en la caja (8 paredes y 4 puertas en el base): elige y gira las
  losetas para que sus puertas casen entre sí y queden pocas que tapar (`mapa.py --colocar` busca
  puerta con puerta), en vez de llenar el mapa de fichas.
- Empieza con 1-3 losetas visibles y revela el resto con fichas de Exploración.
- El tamaño del mapa debe ir con la duración: 4-6 losetas para 60-90 min, 6-8 para 90-120 y 8-12
  para 2-3 horas (`diseno-escenarios.md` §5); más alarga la partida sin aportar (crítica habitual a
  los escenarios de la comunidad).
- Las losetas exteriores (muelles, calles, jardines) tienen bordes abiertos en varios lados. Las
  zonas de `losetas.py ver` dicen qué hay en cada parte (agua, valla, orilla) y qué salidas del borde
  dan a cada zona; aun así, mira el arte en Valkyrie y tapa con fichas de pared lo que no deba
  cruzarse. Para puertas y bordes manda la geometría (`mapa.py --info`); si al probar no coincide
  con el arte, corrígelo a mano.
- Si usas losetas de expansiones, declara la expansión en `packs=`.
- Limita la cámara con eventos `mincam`/`maxcam` si el mapa es grande.

## 5. Flujo recomendado al construir el mapa

1. Coloca la primera loseta en (0,0).
2. Para cada loseta nueva, `mapa.py --colocar …` y elige un candidato "OK" (sin solapes).
3. `mapa.py MiEscenario` → pon las fichas de Exploración en los centros de puerta "→ fuera del mapa"
   por donde siga la historia, y tapa con Pared las demás: el informe acaba con la lista de las que
   faltan («Puertas que no llevan a ninguna loseta»), con su punto, su giro y el evento donde añadirlas.
   No des el mapa por bueno mientras quede alguna «⚠ sin tapar» o «⚠ sin ficha».
4. `mapa.py MiEscenario --png mapa.png` y míralo.
5. Coloca Búsquedas, personas y monstruos con `losetas.py colocar` y revisa con `losetas.py donde` y
   `mapa.py MiEscenario --png mapa.png --zonas`.
6. `validar.py` avisa de solapes, fichas fuera de losetas o metidas en una pared, caras de loseta
   usadas a la vez y puertas sin tapar (a una pared o a ninguna loseta).

## 6. Zonas y objetos dibujados en cada loseta

`assets/contenido_losetas.json` (de ValkyrieMCP, licencia MIT, anotado a mano sobre el arte, con
traducción al español) describe las 174 caras de 2ª edición:

- `desc` / `desc_es`: qué se ve en la loseta.
- `roomTypes` y `tags`: tipo de sala (cocina, cripta, muelle…) y ambiente (oscuro, lujoso, agua…).
- `spaces`: zonas de movimiento. Cada una con `label`/`label_es`, `outline` (polígono), `anchor`
  (mejor punto libre para una ficha), `spots` (más puntos libres), `links` (con qué zona comunica:
  `line` = línea blanca, paso libre; `door` = puerta interior; `barrier` = línea de color, mira las
  reglas) y `openings` (qué aberturas del borde, de `geometria_losetas.json`, dan a esa zona).
- `features`: objetos dibujados, con `kind` (vocabulario controlado: `bookcase`, `fireplace`,
  `altar`…, nombres en español en `vocabulario.tipos`), `label`/`label_es`, zona (`space`),
  posición `at`, caja `box` y `affords` (pista de uso: registrar, interactuar, esconderse, trepar,
  iluminar).

**Puertas interiores**: las que unen dos zonas de la misma loseta no están en `geometria_losetas.json`
(que solo tiene los bordes) ni tienen posición: son los `links` con `door` de cada zona; donde dos zonas
se tocan sin enlace hay pared. `losetas.py ver` las da como «Comunica con: s2 (puerta)». El 6 de
diciembre de 2026 se revisaron sobre el arte las 169 caras con más de una zona: faltaba la puerta entre
el almacén y el puente de TileSideBridge, y la entrada del invernadero de TileSideConservatory figuraba
como barrera. Las caras de 1ª edición no tienen zonas, así que de ellas solo se conocen los bordes.

**Coordenadas locales**: unidades de tablero en la cara **sin girar**, x hacia el este desde el
borde oeste e **y hacia el sur** desde el borde norte; el origen es el punto `xposition/yposition` de
la loseta. Al tablero: `(u, v) = (lx, −ly)`, se gira (u, v) por `rotation` en sentido antihorario y se
suma `(xposition, yposition)`. Comprobado con las 7.889 fichas de los 168 escenarios publicados que
caen en losetas anotadas: el 97 % cae dentro de una zona en las cuatro rotaciones (con el giro al
revés, 0 % a 90° y 270°), y dos tercios de las Búsquedas están encima de un objeto anotado.

```bash
python scripts/losetas.py ver TileSideKitchen                  # zonas, salidas, objetos y usos
python scripts/losetas.py buscar bañera                        # caras que la tienen (español o inglés)
python scripts/losetas.py buscar biblioteca chimenea --pack MoMBase
python scripts/losetas.py colocar MiEscenario Tile_cocina:fogón   # xposition/yposition sobre el objeto
python scripts/losetas.py colocar MiEscenario Tile_cocina:s2 --n 3   # 3 puntos libres en la zona s2
python scripts/losetas.py donde MiEscenario                    # zona y objeto de cada ficha
python scripts/losetas.py punto MiEscenario 8.75 -1.75         # qué hay en ese punto
python scripts/mapa.py MiEscenario --png mapa.png --zonas      # dibujo con zonas y objetos
```

Lo dibujado orienta, no limita: la historia puede convertir un armario en la entrada de un pasadizo.
Las losetas de 1ª edición y las de `customImage` no tienen zonas.

### Contrastado con los escenarios publicados

`scripts/revisar_contenido.py` compara zonas y objetos con las fichas de 159 paquetes publicados:
ninguna cara tiene muchas fichas fuera de sus zonas, y se anotaron seis objetos que faltaban
(`"fuente": "corpus"`: cuadros del salón interior, ventanas del salón de baile y del salón, armarios
de dos pasillos). Antes de fiarte de la posición de los objetos, mira la imagen en estas caras, donde
las Búsquedas de los autores encajan mejor con la anotación girada o en espejo (con pocos paquetes,
puede ser casualidad): TileSideBasementStorage, TileSideDock2, TileSideExhibit3,
TileSideInnerSanctum, TileSideJungleRuins1, TileSidePoolChamber y TileSideSewer1. Las demás Búsquedas
sin objeto cerca son casi siempre cosas de la historia en el suelo (un maletín, una botella, un
cuerpo); quizá falten la ventana de la hornacina de TileSideLounge (0,5; 3,3), un cuadro en
TileSideInteriorHall (5,1; 0,5) y la ventanilla de la cocina en TileSideDiningRoom (5,0; 3,5).

## 7. Puertas que dan a una pared o a ninguna parte

Las aberturas de `geometria_losetas.json` salieron de escanear el arte (ValkyrieMCP), que confunde con
aberturas todo lo que corta el marco. En diciembre de 2026 se miraron las 237 caras sobre su arte, una a
una, y se corrigieron 13 de 2ª edición: ventanas tomadas por bordes abiertos en TileSideBridge,
TileSideDiningCar1, TileSidePassengerCar1 y TileSideViewingRoom1, 2 y 3; la balaustrada de
TileSideBalcony; tres puertas que no existen en el este de TileSideHallChamber1; puertas o cortes falsos
en bordes abiertos de TileSideCrumblingPlaza, TileSideTempleStairs, TileSideRopeBridge y
TileSideParkPond; y la puerta oeste de TileSideRuinedHut, que figuraba como borde abierto. Las 63 caras de
1ª edición se midieron sobre su arte y se revisaron igual.

Contrastado después con 1.621 escenarios publicados de 164 paquetes (`scripts/construir_aberturas.py`):
el 99,6 % de las 25.917 fichas de Exploración, Puerta y Obstrucción puestas en la unión de dos losetas cae
en una abertura de los datos, y el 98,2 % de las 605 de la orilla de una loseta sola; ningún sitio sin
abertura reúne fichas de dos paquetes, y en las caras de 8 paquetes o más no hay ninguna puerta en la que
nadie ponga una ficha. Esa cuenta solo dice que los autores ponen fichas donde hay aberturas; una
abertura de más (una ventana) no la descubre, por eso se miró el arte.

Lo que hay que cuidar al montar el mapa es el otro lado de cada puerta:

| La puerta da a… | Qué hacen los autores | Qué hacer |
|---|---|---|
| otra puerta (o un borde abierto) | Exploración (93 %) | Exploración, nada más |
| la **pared** de otra loseta | Exploración + **ficha de Puerta** (52 %) o Pared (46 %); dejarla sin nada, 1 % | Tápala con una Pared; si se pasa por ahí, pon una ficha de Puerta en ese punto |
| ninguna loseta (borde del mapa) | 79 paquetes la tapan con Pared y 68 la dejan | **Tápala con una Pared**, salvo que la historia siga por ahí (entonces, Exploración) |

`mapa.py <escenario>` dice de cada puerta si da a otra puerta, a una pared («⚠ sin ficha…») o a ninguna
loseta («⚠ sin tapar»), y al final lista las fichas de Pared que faltan: punto, giro y el evento que
coloca la loseta, donde hay que añadirlas. `validar.py` avisa de las dos clases. Una puerta con
cualquier ficha encima (una Exploración, una interacción como una escalera) cuenta como usada. La ficha
de Pared que propone es `TokenWallOutside` en losetas de exterior y `TokenWallInside` en el resto; va
en el centro de la puerta, con el giro de la tabla de la sección 3 (0 norte, 270 este, 180 sur, 90 oeste),
y la añade el evento que coloca la loseta, para que no quede flotando antes de tiempo.

`mapa.py --info` dice en cuántos paquetes publicados sale cada cara («Sale en 65 paquetes»): las muy
usadas ya las conoce la mesa; una poco vista sorprende más.

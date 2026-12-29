# Calibración del análisis de escenarios

Primero Mansiones; Descent y DooM, al final.

A 8 de noviembre de 2026. El análisis del editor (`packages/app/src/editor/analysis/`) juega un escenario de Mansiones con investigadores inventados. Para saber cuánto se parece a una mesa de verdad, se compara con las cifras que la lista de la tienda de Valkyrie trae de cada escenario: partidas jugadas (`play_count`), minutos de media (`duration`) y parte de victorias (`win_ratio`).

## Cómo se repite

1. En el PC, con `referencias/descargas` y `referencias/valkyrie-store`: `node tools/analysis-calibration-data.mjs <carpeta>` (por defecto, los escenarios con 40 partidas o más; `--games N` cambia el mínimo). Escribe en la carpeta los `.ini` y `.txt` de cada escenario y `stats.tsv`.
2. `CALIB=<carpeta> npx vitest run analysis-calibration` (con `CALIB_RUNS=10` partidas por número de investigadores, unos 2 minutos para los 127). Imprime una línea por escenario y deja `calibration.json` en la carpeta: minutos de verdad, simulados y estimados, victorias de verdad, y cómo acabaron las simuladas (`end`, `eliminated`, `stuck`, `rounds`), con dónde se paró el camino al final.

## Resultados con 127 escenarios

| | Antes | Ahora | Jugadores |
| --- | --- | --- | --- |
| Partidas que acaban | 34 % | 58 % | 76 % ganadas |
| Eliminados | 26 % | 12 % | |
| Atascadas | 26 % | 17 % | |
| Sin acabar tras el límite de rondas | 12 % | 11 % | |
| *La bruma maldita 1*, victorias | 57 % | 95 % | 94 % |

Las partidas que acaban incluyen las derrotas por tiempo, que el análisis no sabe distinguir de una victoria (las dos ponen `$end`).

## La duración

| Qué predice los minutos de verdad | Dos de cada tres, dentro de | A menos del 25 % |
| --- | --- | --- |
| La duración que pone el autor (media de mínimo y máximo) | ×1,26 | 70 % |
| Palabras del escenario + minutos simulados (lo que enseña el editor) | ×1,32 | 58 % |
| Las palabras solas | ×1,43 | 50 % |
| Los minutos simulados solos | ×1,45 | 43 % |

La estimación es `ln(minutos) = 0,26 ln(1 + palabras) + 0,19 ln(1 + minutos simulados) + 1,59` (`ESTIMATE` en `analyze.ts`; validación dejando cada escenario fuera: ×1,34). Las palabras son las de todos los textos del escenario en su idioma. Si el simulador cambia mucho, hay que volver a ajustarla con la calibración.

## Lo que falta

- La mesa simulada juega más rondas que una de verdad (unas 20–30 donde una mesa juega 10–15): sus rondas no predicen nada.
- Escenarios que aún no acaba: contadores que se suben con varios intentos (forzar una puerta), llaves que no consigue, límites de tiempo del propio escenario, historias por capítulos.

## Descent y DooM (29 de diciembre de 2026)

El análisis juega también Descent y DooM, con una mesa propia (`simulateDescent.ts`, sobre las casillas de `squares.ts`): héroes con los dados de la caja básica (o marines), grupos de monstruos que se juntan como en Valkyrie, moral, `NoMorale`, peligros y refuerzos. La Vida y el ataque de los monstruos van por su tamaño. Lo que no se juega (habilidades, cartas, tienda, línea de visión, lo que los textos hacen sufrir) son tres números: `POWER` (corazones de más en cada golpe de un héroe), `GUARD` y `MARINE_GUARD` (los que pierde cada golpe a un héroe o a un marine).

Para repetirlo: `node tools/analysis-calibration-data.mjs <carpeta> --games 1 --game D2E` (deja fuera las campañas, porque el análisis juega una aventura cada vez) y `CALIB=<carpeta> CALIB_GAME=D2E npx vitest run analysis-calibration`.

Las nueve aventuras con 20 partidas o más, con 30 partidas simuladas por número de héroes:

| Aventura | Partidas | Minutos de verdad | Estimados | Victorias de verdad | Simuladas |
| --- | --- | --- | --- | --- | --- |
| *IlGranodiTorlomeke* | 111 | 81 | 100 | 95 % | 96 % |
| *affairsofwizards* | 70 | 94 | 123 | 67 % | 90 % |
| *LaFortalezadelaMuerte* | 69 | 90 | 92 | 77 % | 90 % |
| *Goblin_Raid* | 54 | 112 | 138 | 81 % | 54 % |
| *BowBeforeTheKing* | 40 | 86 | 73 | 80 % | 77 % |
| *GuardiansofDeephall* | 26 | 121 | 132 | 88 % | 87 % |
| *xghonol-beta* | 24 | 151 | 108 | 92 % | 100 % |
| *CityOfTheDead* | 23 | 245 | 200 | 83 % | 0 % |
| *RegresoFortalezadelaMuerte* | 20 | 153 | 126 | 90 % | 100 % |

En las 41 aventuras y misiones sueltas de la tienda acaban sin derrota el 68 % de las partidas de Descent y el 79 % de las de DooM; se atasca el 1 % y el 3 %.

La duración se predice peor que en Mansiones: `ln(minutos) = 0,65 ln(1 + minutos simulados) + 1,44`, ajustada con esas nueve; dos de cada tres de las 26 con cinco partidas o más caen dentro de ×1,63. Las palabras del texto no ayudan.

Lo que falta: los objetivos que solo están en el texto (llevar algo a un sitio, proteger a alguien) no se entienden, y ahí la mesa simulada no acaba (*City of the Dead*, *Oath of the Outcast*); los monstruos grandes ocupan una casilla.

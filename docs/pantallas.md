# Otras pantallas: la tele y lo que venga

La partida en otra pantalla que la dibuja ella misma, sin mandarle vídeo. Hecho: la tele por Google Cast (falta darla de alta y probarla en un aparato) y otra ventana del mismo navegador, que sirve para un proyector o un segundo monitor. No es de Valkyrie.

## Cómo está hecho

- **Un aparato lleva la partida** y las pantallas solo dibujan. El motor y las reglas no saben que existen.
- `src/tv/messages.ts`: los mensajes. Cada uno dice para quién es (`to`); hoy solo hay teles, pero un proyector o el móvil de un jugador caben sin cambiarlos. Llevan versión (`PROTOCOL`) y número de orden; si falta uno, la pantalla lo pide todo otra vez. Los largos se parten, porque Cast admite 64 KB.
- `src/tv/links.ts`: por dónde van, Google Cast u otra ventana (`BroadcastChannel`). Solo llevan texto: una sala por internet sería otro más.
- `src/tv/host.ts`: mira la partida unas 15 veces por segundo y manda lo que ha cambiado.
- `src/tv/mirror.ts`: las ventanas, los monstruos y las UI del escenario van como una copia de la página, sin lo que es solo de quien lleva el aparato (`PRIVATE`: menú, notas, registro, botones de la barra). Así salen todas las ventanas, puzles y tiendas de los tres juegos. **Una ventana nueva que no deba verse en la tele se añade a `PRIVATE`.**
- `src/tv/assets.ts`: las imágenes. La tele no tiene ni la importación ni el escenario, así que las pide y se le mandan reducidas a lo que puede enseñar. No pasan por ningún servidor.
- `src/audio/speakers.ts`, `src/tv/sounds.ts` y `src/tv/view/sound.ts`: el sonido. Los efectos, la música y las voces en línea suenan en la tele, y el aparato sigue tocándolos en silencio, para que una pieza acabe y empiece la siguiente a su tiempo. Los sonidos del escenario se mandan por adelantado, cuando no hay nada más que mandar; un efecto que llega más de 1,5 s tarde ya no suena, y la música entra por donde va. Si la tele no puede sonar o se desconecta, vuelve a sonar el aparato.
- `tv.html` y `src/tv/view/`: la página de la tele, de unos 17 KB, sin el motor ni PixiJS. Dibuja el tablero con WebGL y, si no lo hay, con el 3D de la página (`painter.ts`), porque Google no promete WebGL en sus receptores. Tiene cámara propia: centra lo mismo que el aparato según sus propias ventanas.
- Se compila aparte (`televisionPage` en `vite.config.ts`): si compartiera trozos con la app cambiaría el orden de sus estilos, y además va para navegadores más viejos.

## Dar de alta la tele

1. En la [consola de Google Cast](https://cast.google.com/publish), registrarse (5 dólares, una vez).
2. *Add new application → Custom Receiver*, con la dirección `https://kozka.github.io/valkyrie-universalis/tv.html`.
3. *Add new device*, con el número de serie de la tele o del Chromecast. Tarda unos 15 minutos; luego hay que reiniciarlo.
4. El identificador que da la consola va en `CAST_APP_ID` (`src/tv/castApp.ts`). Mientras está vacío, la app solo ofrece la otra ventana.
5. Cuando vaya bien, publicarla en la consola: hasta entonces solo funciona en los aparatos del paso 3.

El identificador va con esa dirección: si la app se muda, hay que cambiarla en la consola.

## Límites

- Cast desde la web funciona en Chrome de ordenador y de Android; no en iPhone ni iPad.
- La voz del navegador sigue en el aparato, porque no da su audio; las voces en línea sí van a la tele. El clic de los botones y la música de los menús también se quedan en el aparato.
- En otra ventana, el navegador pide pulsarla una vez para que suene.
- La selección de héroes no se ve en la tele: dice que espera la partida.
- Con un puzle, la tele enseña el dibujo pero se resuelve en el aparato.

## Lo siguiente

1. Probar en teles de verdad: fluidez, memoria con mapas grandes y lo que tardan las imágenes y la música.
2. Proyector: solo el tablero, visto desde arriba y a tamaño real; y solo efectos, sobre fondo negro.
3. Móviles: mensajes secretos y acciones. Necesitan una sala que junte los aparatos, o sea, un servidor pequeño: está por decidir.

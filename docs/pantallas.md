# Otras pantallas: la tele y lo que venga

La partida en otra pantalla que la dibuja ella misma, sin mandarle vídeo. Hecho: la tele por un código, sin registrarse en ningún sitio (falta probarla en una tele de verdad); la tele por Google Cast (falta darla de alta y probarla); y otra ventana del mismo navegador, que sirve para un proyector o un segundo monitor. No es de Valkyrie.

## Cómo está hecho

- **Un aparato lleva la partida** y las pantallas solo dibujan. El motor y las reglas no saben que existen.
- `src/tv/messages.ts`: los mensajes. Cada uno dice para quién es (`to`); hoy solo hay teles, pero un proyector o el móvil de un jugador caben sin cambiarlos. Llevan versión (`PROTOCOL`) y número de orden; si falta uno, la pantalla lo pide todo otra vez. Los largos se parten, porque Cast admite 64 KB.
- `src/tv/links.ts`: por dónde van, Google Cast u otra ventana (`BroadcastChannel`); y `src/tv/codeLink.ts`, por el código. Solo llevan texto: una sala por internet sería otro más.
- `src/tv/host.ts`: mira la partida unas 15 veces por segundo y manda lo que ha cambiado.
- `src/tv/mirror.ts`: las ventanas, los monstruos y las UI del escenario van como una copia de la página, sin lo que es solo de quien lleva el aparato (`PRIVATE`: menú, notas, registro, botones de la barra). Así salen todas las ventanas, puzles y tiendas de los tres juegos. **Una ventana nueva que no deba verse en la tele se añade a `PRIVATE`.**
- `src/tv/assets.ts`: las imágenes. La tele no tiene ni la importación ni el escenario, así que las pide y se le mandan reducidas a lo que puede enseñar. No pasan por ningún servidor.
- `src/audio/speakers.ts`, `src/tv/sounds.ts` y `src/tv/view/sound.ts`: el sonido. Los efectos, la música y las voces en línea suenan en la tele, y el aparato sigue tocándolos en silencio, para que una pieza acabe y empiece la siguiente a su tiempo. Los sonidos del escenario se mandan por adelantado, cuando no hay nada más que mandar; un efecto que llega más de 1,5 s tarde ya no suena, y la música entra por donde va. Si la tele no puede sonar o se desconecta, vuelve a sonar el aparato.
- `tv.html` y `src/tv/view/`: la página de la tele, de unos 17 KB, sin el motor ni PixiJS. Dibuja el tablero con WebGL y, si no lo hay, con el 3D de la página (`painter.ts`), porque Google no promete WebGL en sus receptores. Tiene cámara propia: centra lo mismo que el aparato según sus propias ventanas.
- Se compila aparte (`televisionPage` en `vite.config.ts`): si compartiera trozos con la app cambiaría el orden de sus estilos, y además va para navegadores más viejos.

## La tele por un código

La tele abre `tv.html` en su navegador (en GitHub Pages vale `…/valkyrie-universalis/tv`), enseña un código de seis letras y números, y se escribe en «Enviar a la tele». Los dos recuerdan el código: la próxima vez basta con abrir la página y pulsar Conectar.

- **Quién ve qué.** [PeerJS](https://peerjs.com) (MIT, 1.5.5) presenta los dos aparatos por su servidor público, `0.peerjs.com`, y luego los mensajes van de uno a otro por WebRTC, cifrados. Por ese servidor no pasan la partida ni las imágenes; sí ve el código y las direcciones de red de los dos. Los servidores STUN de Google y Cloudflare ven la dirección pública de cada uno.
- `src/tv/pairing.ts`: lo común (código, nombre en el servidor, opciones). `src/tv/codeLink.ts`: el aparato. `src/tv/view/codeLink.ts` y `pairingPage.ts`: la tele y su texto, en el idioma de su navegador.
- **La tele manda en el código** y muestra un aparato a la vez: a otro le contesta que está ocupada. El que vuelve se reconoce por una clave suya.
- **Si se corta**, el aparato vuelve solo (doce intentos, unos dos minutos) y la tele lo pide todo otra vez. Mientras, el sonido vuelve al aparato y la tele enseña el código. Con la partida en marcha, que caiga el servidor de PeerJS no la corta.

Lo que hay que saber de PeerJS, mirado en su código y en sus incidencias el 31 de diciembre de 2026:

- Sus opciones por defecto llevan servidores de paso (TURN) [cerrados en diciembre de 2023](https://github.com/orgs/peers/discussions/1172). Por eso `PEER_OPTIONS` pone solo STUN. Sin TURN, dos aparatos en redes distintas a veces no se encuentran; en la misma wifi no hace falta.
- El servidor público es gratis y sin garantía, y a veces no contesta ni da error ([#1350](https://github.com/peers/peerjs/issues/1350)): cada espera lleva su límite.
- No se llama a `connect` antes de `open`: lo que se envía antes se pierde ([#1373](https://github.com/peers/peerjs/issues/1373)).
- Que el código no exista llega al `Peer` (`peer-unavailable`), no a la conexión ([#1281](https://github.com/peers/peerjs/issues/1281)).
- `disconnect()` conserva las conexiones; `destroy()` las cierra. Con la partida en marcha, la tele solo hace lo primero.
- Volver con el mismo nombre exige el mismo `token`, que por defecto es al azar: se guarda con el código. Si el servidor aún no notó la salida, deja volver pero no manda `OPEN` ([#1289](https://github.com/peers/peerjs/issues/1289)).
- Se usa la serialización `raw` con `reliable`: `json` no pasa de 16 KB y la normal no es fiable. PeerJS no avisa de que el canal va lleno: `send` espera a `bufferedamountlow`, para que un texto no se quede detrás de cien imágenes.
- Si crece el uso, PeerJS pide montar un servidor propio: bastaría con `host` en `PEER_OPTIONS`.

`tests/tvCode.spec.ts` usa dos navegadores con WebRTC de verdad y un servidor de PeerJS dentro de la prueba (`fixtures/peerServer.ts`). Además se probó a mano con el servidor auténtico (paquete `peer` 1.0.2) en local, la versión compilada y un Chrome 92 de tele, sin WebGL. **Sin probar**: `0.peerjs.com` y una tele de verdad.

## Dar de alta la tele en Google Cast

1. En la [consola de Google Cast](https://cast.google.com/publish), registrarse (5 dólares, una vez).
2. *Add new application → Custom Receiver*, con la dirección `https://kozka.github.io/valkyrie-universalis/tv.html`.
3. *Add new device*, con el número de serie de la tele o del Chromecast. Tarda unos 15 minutos; luego hay que reiniciarlo.
4. El identificador que da la consola va en `CAST_APP_ID` (`src/tv/castApp.ts`). Mientras está vacío, la app ofrece el código y la otra ventana.
5. Cuando vaya bien, publicarla en la consola: hasta entonces solo funciona en los aparatos del paso 3.

El identificador va con esa dirección: si la app se muda, hay que cambiarla en la consola.

## Límites

- Cast desde la web funciona en Chrome de ordenador y de Android; no en iPhone ni iPad.
- Por código hace falta que la tele tenga navegador con WebRTC, y `tv.html` se compila para Chrome 79 o posterior: más o menos, Samsung desde 2022 y LG desde 2021. Un Chromecast no tiene navegador.
- La voz del navegador no se puede mandar, porque no da su audio. Si el navegador de la tele tiene voces para el idioma, lee ella (`view/reader.ts`); si no, o si no empieza en 5 s, lee el aparato, y se avisa la primera vez que pasa (`ui/voiceTip.ts`) y en «Enviar a la tele», con Deepgram como salida: tiene voces para los 13 idiomas y da crédito al registrarse. El de LG no da ninguna, y en Samsung no se intenta: hay páginas que se cierran al usarlas. Las voces en línea sí van a la tele. El clic de los botones y la música de los menús también se quedan en el aparato.
- En otra ventana y en el navegador de la tele hay que pulsar una vez para que suene.
- La selección de héroes no se ve en la tele: dice que espera la partida.
- Con un puzle, la tele enseña el dibujo pero se resuelve en el aparato.

## Lo siguiente

1. Probar en teles de verdad: fluidez, memoria con mapas grandes y lo que tardan las imágenes y la música.
2. Proyector: solo el tablero, visto desde arriba y a tamaño real; y solo efectos, sobre fondo negro.
3. Móviles: mensajes secretos y acciones. Pueden ir por el mismo camino que la tele por código, con otro papel (`Role`).

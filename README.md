# ¡Eres muuu Ceporro! · Versión manchega

Juego de fiesta para móviles: cada jugador dibuja con el dedo su respuesta a una pregunta en 30 segundos,
se vota quién no ha coincidido con la mayoría y el primero en llenar su marcador es **el Ceporro del pueblo**.

Ideado, producido y mezclado por **Mochilo**.

## Cómo se juega
1. Un móvil crea la sala (hace de servidor en la wifi) y los demás se unen.
2. Sale una pregunta: todos escriben o dibujan su respuesta con el dedo.
3. Se votan las respuestas que no coinciden con la mayoría: más de la mitad de votos, o dejarla en blanco, es un **punto de ceporro**.
4. Quien llega al límite de puntos es el Ceporro, y los demás tienen 60 segundos para reírse.

## Descarga
**En el iPhone o en cualquier navegador** se juega por internet, sin instalar nada: https://ceporro.pcmelectronica2-0.workers.dev

La APK de Android está en [Releases](../../releases). Hay que permitir «instalar aplicaciones desconocidas».

## Estructura
- `assets/` — el juego (HTML, CSS, JS, preguntas, avatares, iconos e ilustraciones)
- `assets/arbitro.js` — las reglas de la partida; las usan tanto el móvil anfitrión (wifi) como el servidor
- `online/worker.js`, `wrangler.jsonc` — servidor de partidas por internet y web del juego (Cloudflare Workers + Durable Objects, `npx wrangler deploy`)
- `src/` — envoltorio Android (WebView + red local TCP/UDP)
- `res/`, `AndroidManifest.xml` — recursos e icono de la app
- `build.ps1` — compila y firma la APK con el SDK de Android (necesita `ceporro.keystore`, que no está en el repositorio)

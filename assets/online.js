'use strict';
/* Dónde está el servidor de partidas por internet (online/worker.js).
 *   url:  dirección que usa la app de Android. Vacía = todavía no hay online en la app.
 *   page: true cuando el juego se ha abierto desde esa misma web (iPhone, o cualquiera con el enlace). */
const ONLINE = { url: '', page: location.protocol === 'https:' };
if (ONLINE.page) ONLINE.url = location.origin;

/* «¡Agua va!»: minijuego al estilo Game & Watch. Desde el alero de la cooperativa tiran barriles, boinas y gorrinos.
   Tocar la mitad izquierda o derecha = un salto a ese lado. Cada 30 esquivados se sube de nivel, y no hay último; si te da uno, pierdes y repites ese nivel.
   El de arriba aprende un truco por nivel, pero antes de soltar nada comprueba que quede una salida (haySalida): nunca es imposible.

   PARA CAMBIAR LA DIFICULTAD: la tabla NIVELES. REACCION y ZANCADA son lo que se le concede al jugador (más alto = más fácil). LOS DIBUJOS: img/av-*.webp. */
const AguaVa = (function () {
  const META = 30, REACCION = 0.3, ZANCADA = 0.2;
  /* caida y ritmo: segundos, del primer objeto del nivel al último · punteria: cuántas veces apunta a donde estás · listo: cuántas veces elige lo que más
     te aprieta · dos, tres: cuántas veces tira varios a la vez · amago: hace que tira y no tira · carrera: tira seguido de punta a punta */
  const NIVELES = [
    { n: 'Calentando', caida: [1.75, 1.0], ritmo: [1.25, 0.64], punteria: 0.5, listo: 0 },
    { n: 'Ya te ha calao', caida: [1.45, 1.0], ritmo: [1.0, 0.64], punteria: 0.6, listo: 0.35 },
    { n: 'De dos en dos', caida: [1.45, 1.05], ritmo: [1.15, 0.78], punteria: 0.6, listo: 0.35, dos: 0.35 },
    { n: 'Cuidao, que amaga', caida: [1.35, 1.0], ritmo: [1.0, 0.7], punteria: 0.6, listo: 0.45, dos: 0.25, amago: 0.25 },
    { n: 'A la carrerilla', caida: [1.3, 0.98], ritmo: [0.98, 0.68], punteria: 0.6, listo: 0.5, dos: 0.3, amago: 0.15, carrera: 0.14 },
    { n: 'Se le ha ido la olla', caida: [1.25, 0.95], ritmo: [0.95, 0.66], punteria: 0.6, listo: 0.6, dos: 0.3, tres: 0.15, amago: 0.2, carrera: 0.14 }
  ];
  /* del séptimo en adelante: todo a la vez y un pelín más deprisa cada vez, con tope */
  const nivelDe = n => { const b = NIVELES[Math.min(n, NIVELES.length) - 1], x = Math.min(8, Math.max(0, n - NIVELES.length)); return x ? { ...b, n: '¡Más madera!', caida: b.caida.map(v => v - 0.015 * x), ritmo: b.ritmo.map(v => v - 0.012 * x), listo: b.listo + 0.03 * x } : b; };
  /* Medidas en puntos del fondo (912 x 1724) */
  const AN = 912, AL = 1724, ALERO = 512, SITIOS = [130, 293, 456, 619, 782], PASO = 0.12, SUELTA = 0.3;
  const COSAS = {
    // malo = posturas (ancho, alto, centro de los pies x e y) · mano = de los pies al objeto al soltarlo
    barril: { malo: [[471, 619, 174, 614], [464, 614, 171, 576], [462, 574, 170, 570]], mano: 153, an: 104, al: 139, giro: 2.5, da: '¡Barrilazo!', adj: 'un barril' },
    boina: { malo: [[378, 555, 139, 548], [485, 502, 169, 497], [448, 500, 170, 495]], mano: 232, an: 142, al: 90, giro: 5, da: '¡Boinazo!', adj: 'una boina' },
    gorrino: { malo: [[357, 560, 141, 554], [445, 508, 134, 501], [454, 506, 142, 500]], mano: 219, an: 140, al: 112, giro: 0, da: '¡Gorrinazo!', adj: 'un gorrino' }
  };
  const YO = [[362, 628, 182, 619], [375, 612, 180, 604], [386, 611, 207, 603], [461, 488, 231, 479]];   // quieto, izquierda, derecha, susto
  const TIPOS = Object.keys(COSAS), EM = 0.345;                       // tamaño del de arriba
  const $1 = s => document.querySelector(s);
  const lienzo = $1('#av-lienzo'), g = lienzo.getContext('2d'), panel = $1('#av-panel'), marcador = $1('#av-puntos');
  const fotos = {};
  const foto = n => { let i = fotos[n]; if (!i) { i = fotos[n] = new Image(); i.src = 'img/av-' + n + '.webp'; } return i.complete && i.naturalWidth ? i : null; };
  const mezcla = (a, b, u) => a + (b - a) * u, az = (a, b) => a + Math.random() * (b - a);

  const tumbao = window.matchMedia('(orientation:landscape) and (max-height:500px)');   // se juega de pie
  let vivo = false, antes = 0, W = 1, H = 1, e = 1, x0 = 0, y0 = 0, fondo = AL, alto = 230, pies = 250;
  let fase = 'espera', puntos = 0, tirados = 0, mejor = 0, objs = [], motas = [], letras = [], temblor = 0, tf = 0;
  let yo, malo, nivel = 1, N = NIVELES[0], fallos = 0;

  function limpia() {
    yo = { s: 2, x: SITIOS[2], de: SITIOS[2], t: 9, lado: 1 }; malo = { x: SITIOS[0], de: SITIOS[0], a: SITIOS[0], t: 0, dura: 1, mira: 1, tipo: 'gorrino', sitio: 2, soltao: true, anda: 0, cola: [], amaga: false };
    objs = []; motas = []; letras = []; puntos = tirados = (nivel - 1) * META; N = nivelDe(nivel); temblor = tf = 0; marca();
  }
  function marca() { marcador.textContent = (fase === 'sube' ? META : puntos - (nivel - 1) * META) + '/' + META; $1('#av-nivel').textContent = 'Nivel ' + nivel; }
  const tope = () => nivel * META, dif = () => Math.min(1, Math.max(0, (tirados - (nivel - 1) * META) / (META - 1)));
  const calma = () => 1 + Math.min(0.15, fallos * 0.05);               // si se te atraganta un nivel, afloja un poco
  const caida = () => mezcla(N.caida[0], N.caida[1], dif()) * calma(), ritmo = () => mezcla(N.ritmo[0], N.ritmo[1], dif()) * calma();

  /* ----- ¿queda salida? Recorre lo que podría hacer una persona normal (REACCION, y ZANCADA por salto) con lo que ya cae y lo que se quiere tirar.
     Devuelve cuánto sitio libre le queda: 0 = no hay escapatoria. ----- */
  function haySalida(nuevos, dura) {
    const D = 0.04, T = 56, u0 = Math.pow((suelo() - alto * 0.8 - ALERO - 10) / (suelo() - ALERO - 10), 1 / 1.55), mal = SITIOS.map(() => new Uint8Array(T + 8));
    const tapa = (s, a, b) => { for (let i = Math.max(0, Math.floor((a - 0.05) / D)); i <= Math.min(T + 7, Math.ceil((b + 0.03) / D)); i++) mal[s][i] = 1; };
    for (const o of objs) if (!o.ido) tapa(o.s, o.dura * u0 - o.t, o.dura - o.t); for (const s of nuevos) tapa(s, dura * u0, dura);
    const Z = Math.round(ZANCADA / D), ok = SITIOS.map(() => new Uint8Array(T + 1)); ok[yo.s][0] = 1; let libre = 0;
    for (let i = 0; i < T; i++) for (let s = 0; s < SITIOS.length; s++) {
      if (!ok[s][i]) continue; if (!mal[s][i + 1]) ok[s][i + 1] = 1; if (i * D < REACCION || i + Z > T) continue;
      for (const v of [s - 1, s + 1]) { if (v < 0 || v >= SITIOS.length) continue; let bien = true; for (let k = i; k <= i + Z; k++) if (mal[s][k] || mal[v][k]) { bien = false; break; } if (bien) ok[v][i + Z] = 1; }
    }
    for (let i = T - 20; i <= T; i++) for (let s = 0; s < SITIOS.length; s++) libre += ok[s][i];
    let fin = 0; for (let s = 0; s < SITIOS.length; s++) fin += ok[s][T]; return fin ? libre : 0;
  }

  /* ----- el de arriba: elige objeto y sitio, anda hasta allí y lo suelta ----- */
  const cual = () => { const l = yo.s + (N.listo && yo.t < 0.5 && Math.random() < N.listo ? yo.lado : 0); return l < 0 || l >= SITIOS.length ? yo.s : l; };   // desde el nivel 2 se adelanta a donde vas
  function prepara() {
    let dura = ritmo(), s, amaga = false; const quedan = tope() - tirados;
    if (malo.cola.length) { s = malo.cola.shift(); dura = 0.46 * calma(); if (!malo.cola.length) malo.sofoco = 0.55; }
    else {
      s = Math.random() < N.punteria ? cual() : Math.floor(Math.random() * SITIOS.length);
      if (malo.sofoco) { dura += malo.sofoco; malo.sofoco = 0; }                   // después de una carrerilla, coge aire
      else if (Math.random() < (N.carrera || 0) && quedan >= 5) { const l = malo.x < AN / 2 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0]; s = l[0]; malo.cola = l.slice(1, 3 + Math.floor(Math.random() * 3)); }
      else if (!malo.amaga && Math.random() < (N.amago || 0)) amaga = true;
    }
    const tipo = TIPOS[Math.floor(Math.random() * TIPOS.length)], mano = COSAS[tipo].mano * EM;
    // de cara al sitio; en las esquinas, siempre hacia fuera, para no salirse del tejao
    let mira = SITIOS[s] >= malo.x ? 1 : -1; if (s === 0) mira = -1; if (s === SITIOS.length - 1) mira = 1;
    Object.assign(malo, { de: malo.x, a: SITIOS[s] - mira * mano, t: 0, dura, mira, tipo, sitio: s, soltao: false, amaga });
  }
  /* justo al soltar: decide cuántos y a dónde, siempre dejando salida */
  function suelta() {
    const dura = caida(), quedan = tope() - tirados, x = malo.x + malo.mira * COSAS[malo.tipo].mano * EM, todos = SITIOS.map((_, i) => i);
    const r = Math.random(), serie = malo.cola.length || malo.sofoco; let n = serie ? 1 : r < (N.tres || 0) ? 3 : r < (N.tres || 0) + (N.dos || 0) ? 2 : 1; n = Math.min(n, quedan);
    const listo = !serie && Math.random() < N.listo; let van = null;
    for (; n > 0 && !van; n--) {
      let ops = [];
      const junta = (l, i) => { if (l.length === n) { const v = haySalida(l, dura); if (v) ops.push([l, v]); return; } for (let k = i; k < todos.length; k++) junta(l.concat(todos[k]), k + 1); };
      if (n === 1 && !listo) { const v = haySalida([malo.sitio], dura); if (v) ops = [[[malo.sitio], v]]; } else junta([], 0);
      if (!ops.length) continue;
      const cerca = ops.filter(o => o[0].some(s => Math.abs(s - malo.sitio) < (listo ? 2 : 1))); if (cerca.length) ops = cerca;
      if (listo) { ops.sort((a, b) => a[1] - b[1]); ops = ops.slice(0, Math.max(1, Math.ceil(ops.length * 0.3))); }
      van = ops[Math.floor(Math.random() * ops.length)][0];
    }
    if (!van) return false;
    for (const s of van) { const tipo = s === van[0] ? malo.tipo : TIPOS[Math.floor(Math.random() * TIPOS.length)]; objs.push({ tipo, s, x, x0: x, t: 0, dura, mira: SITIOS[s] >= x ? 1 : -1 }); tirados++; }
    SON.toca('desmarca'); return true;
  }
  function mueveMalo(d) {
    malo.t += d; const anda = Math.max(0.15, malo.dura - SUELTA), u = Math.min(1, malo.t / anda);
    malo.x = mezcla(malo.de, malo.a, u * u * (3 - 2 * u)); malo.anda = u < 1 ? Math.abs(malo.a - malo.de) : 0;
    if (!malo.soltao && malo.t >= malo.dura - 0.12 && tirados < tope()) {
      if (malo.amaga) { malo.soltao = true; malo.t = malo.dura; letras.push({ x: malo.x, y: ALERO - 215, t: 0, txt: '¡Je!' }); }
      else if (suelta()) malo.soltao = true;
      else if (malo.cola.length || malo.sofoco) malo.soltao = true;                // en la carrerilla, si no cabe, se la salta
      else malo.dura += 0.12;                                                      // aún no: espera a que haya hueco
    }
    if (malo.t >= malo.dura && tirados < tope()) { const era = malo.amaga; prepara(); if (era) malo.dura = Math.max(0.5, malo.dura * 0.75); }
  }
  const suelo = () => fondo - pies;                                     // se corre justo por encima de los botones
  const altura = o => mezcla(ALERO + 10, suelo(), Math.pow(o.t / o.dura, 1.55));      // pies del objeto
  const escala = o => mezcla(0.62, 1, Math.min(1, o.t / o.dura));
  function paso(d) {
    tf += d; if (temblor > 0) temblor -= d;
    yo.t += d; yo.x = mezcla(yo.de, SITIOS[yo.s], Math.min(1, yo.t / PASO));
    if (fase === 'juega') {
      mueveMalo(d);
      for (const o of objs) {
        if (o.ido) continue; o.t += d; const b = altura(o), c = COSAS[o.tipo], v = Math.min(1, o.t / o.dura / 0.6); o.x = mezcla(o.x0, SITIOS[o.s], v * (2 - v));
        if (b > suelo() - alto * 0.8 && Math.abs(o.x - yo.x) < 84) { pega(o); break; }
        if (o.t >= o.dura) { o.ido = 1; puntos++; marca(); SON.toca('moneda'); letras.push({ x: o.x, y: suelo() - 120, t: 0 }); cae(o, c); if (puntos >= tope()) { sube(); break; } }
      }
      objs = objs.filter(o => !o.ido);
    }
    if (fase === 'sube' && tf > 2.5) { nivel++; N = nivelDe(nivel); fallos = 0; if (nivel > (store.get('aguava_nivel', 1) || 1)) store.set('aguava_nivel', nivel); fase = 'juega'; marca(); malo.cola = []; malo.sofoco = 0; malo.amaga = false; prepara(); malo.dura += 0.4; }
    for (const m of motas) { m.t += d; m.x += m.vx * d; m.y += m.vy * d; m.vy += m.g * d; if (m.tipo === 'gorrino' && m.y > suelo()) { m.y = suelo(); m.vy = -330; } }
    motas = motas.filter(m => m.t < m.dura); for (const l of letras) l.t += d; letras = letras.filter(l => l.t < 0.8);
  }
  function cae(o) {                                                   // en el suelo: el barril se rompe, la boina levanta polvo y el gorrino sale corriendo
    const y = suelo();
    for (let i = 0; i < 6; i++) motas.push({ tipo: 'polvo', x: o.x + az(-50, 50), y, vx: az(-150, 150), vy: az(-150, -30), g: 160, r: az(12, 24), t: 0, dura: az(0.3, 0.55) });
    if (o.tipo === 'barril') { SON.toca('marca'); for (let i = 0; i < 7; i++) motas.push({ tipo: 'tabla', x: o.x + az(-30, 30), y: y - az(10, 90), vx: az(-330, 330), vy: az(-620, -250), g: 1900, r: az(24, 40), t: 0, dura: 0.7, giro: az(-12, 12), c: i % 4 ? '#b97a3d' : '#55525c' }); }
    else if (o.tipo === 'gorrino') { const l = o.x > yo.x ? 1 : o.x < yo.x ? -1 : o.mira; motas.push({ tipo: 'gorrino', x: o.x, y, vx: l * 900, vy: -330, g: 1700, t: 0, dura: 1.1, mira: l }); }
    else motas.push({ tipo: 'boina', x: o.x, y, vx: 0, vy: 0, g: 0, t: 0, dura: 0.5 });
  }
  function guardaRecord() { if (puntos > mejor) { mejor = puntos; store.set('aguava', mejor); } marca(); }
  function pega(o) {
    fase = 'perdio'; fallos++; tf = 0; temblor = 0.4; o.ido = 1; guardaRecord(); SON.toca('ceporro'); buzz([80, 40, 160]);
    for (let i = 0; i < 9; i++) motas.push({ tipo: 'estrella', x: yo.x, y: suelo() - alto * 0.85, vx: az(-380, 380), vy: az(-620, -200), g: 1100, r: az(16, 27), t: 0, dura: 1, giro: 6, c: '#ffd23d' });
    motas.push({ tipo: o.tipo === 'gorrino' ? 'gorrino' : o.tipo === 'boina' ? 'vuela' : 'nada', x: o.x, y: suelo() - alto * 0.8, vx: (yo.s > 2 ? -1 : 1) * 420, vy: -500, g: 1700, t: 0, dura: 1.2, mira: yo.s > 2 ? -1 : 1 });
    if (o.tipo === 'barril') { o.x = yo.x; for (let i = 0; i < 9; i++) motas.push({ tipo: 'tabla', x: o.x, y: suelo() - alto * 0.8, vx: az(-420, 420), vy: az(-600, -150), g: 1900, r: az(24, 40), t: 0, dura: 0.9, giro: az(-12, 12), c: i % 4 ? '#b97a3d' : '#55525c' }); }
    const n = puntos - (nivel - 1) * META, c = COSAS[o.tipo];
    setTimeout(() => { if (vivo && fase === 'perdio') cartel(c.da, `T'ha caío ${c.adj} encima. ${nivel > 1 ? 'Nivel ' + nivel + ', ' + n + ' de ' + META + '.' : n ? 'Has esquivao ' + n + '.' : 'Y a la primera, ceporro.'}${mejor > puntos ? ' Tu récord: ' + mejor + '.' : ''}`, nivel > 1 ? 'Repetir' : 'Otra vez'); }, 1100);
  }
  function sube() {                                                    // nivel superado: un respiro, confeti y el aviso del siguiente
    fase = 'sube'; tf = 0; objs = []; guardaRecord(); SON.toca('jota'); buzz([60, 40, 60]);
    const col = ['#bf0d22', '#ffd23d', '#5e9a2a', '#fff6e0', '#23609f', '#f28a1c'];
    for (let i = 0; i < 45; i++) motas.push({ tipo: 'papel', x: az(0, AN), y: y0 - az(0, 300), vx: az(-60, 60), vy: az(300, 620), g: 60, r: az(12, 20), t: 0, dura: az(1.8, 2.8), giro: az(4, 11), c: col[i % 6] });
  }
  function cartel(t, p, b) { panel.querySelector('b').textContent = t; panel.querySelector('p').textContent = p; $1('#av-ya').textContent = b; $1('#av-uno').classList.toggle('hidden', nivel < 2); panel.classList.remove('hidden'); }
  function empieza(n) { if (n) { if (n !== nivel) fallos = 0; nivel = n; } panel.classList.add('hidden'); fase = 'juega'; limpia(); SON.toca('toque'); prepara(); malo.dura += 0.5; }
  function mueve(l) {
    if (fase !== 'juega' || tumbao.matches) return; const s = yo.s + l; yo.lado = l;
    const b = $1(l < 0 ? '#av-izq' : '#av-der'); b.classList.add('dale'); setTimeout(() => b.classList.remove('dale'), 110);
    if (s < 0 || s >= SITIOS.length) return;
    yo.de = yo.x; yo.s = s; yo.t = 0; SON.toca('toque');
  }

  /* ----- pintar ----- */
  const L = '#17100b';
  function sprite(n, m, x, y, al, mira = 1, aplasta = 1, gira = 0) {   // m = [ancho, alto, pie x, pie y]
    const im = foto(n); if (!im) return; g.save(); g.translate(x, y); g.rotate(gira); g.scale(mira * al * (2 - aplasta), al * aplasta); g.drawImage(im, -m[2], -m[3], m[0], m[1]); g.restore();
  }
  function cosa(tipo, x, y, s, gira, mira = 1) { const im = foto(tipo), c = COSAS[tipo]; if (!im) return; g.save(); g.translate(x, y - c.al * s / 2); g.rotate(gira); g.scale(mira * s, s); g.drawImage(im, -c.an / 2, -c.al / 2, c.an, c.al); g.restore(); }
  function sombra(x, y, an, v) { g.fillStyle = `rgba(40,22,8,${v})`; g.beginPath(); g.ellipse(x, y, an, an * 0.2, 0, 0, 7); g.fill(); }
  function pinta() {
    g.setTransform(e, 0, 0, e, -x0 * e, -y0 * e); g.fillStyle = '#0098fd'; g.fillRect(0, y0, AN, fondo - y0);
    if (temblor > 0) g.translate(az(-9, 9) * temblor * 2.5, az(-9, 9) * temblor * 2.5);
    const im = foto('fondo'); if (im) g.drawImage(im, 0, 0, AN, AL);
    const ys = suelo();
    /* arriba */
    const c = COSAS[malo.tipo], falta = malo.dura - malo.t, k = fase !== 'juega' ? (fase === 'espera' || fase === 'sube' ? 0 : 2) : malo.soltao ? 2 : falta < SUELTA - 0.02 ? 1 : 0;
    const bota = malo.anda > 12 && k === 0 ? Math.abs(Math.sin(malo.t * 17)) * 9 : fase === 'perdio' ? Math.abs(Math.sin(tf * 9)) * 16 : 0;
    sprite(`${malo.tipo}-${k + 1}`, c.malo[k], malo.x, ALERO - bota, EM, malo.mira);
    /* sombras que avisan de dónde cae cada cosa */
    for (const o of objs) { const u = o.t / o.dura; sombra(o.x, ys + 6, 30 + 48 * u, 0.14 + 0.3 * u); }
    /* abajo */
    const anda = yo.t < PASO + 0.07, k2 = fase === 'perdio' ? 3 : anda ? (yo.lado < 0 ? 1 : 2) : 0, sy = alto / 628;
    sombra(yo.x, ys + 4, alto * 0.3, 0.32);
    const salta = fase === 'sube' ? Math.abs(Math.sin(tf * 7)) * 45 : anda ? Math.sin(Math.min(1, yo.t / (PASO + 0.07)) * Math.PI) * 14 : 0;
    sprite('yo-' + (k2 + 1), YO[k2], yo.x, ys - salta, sy, 1, fase === 'perdio' && tf < 0.25 ? 0.8 + tf * 0.8 : 1);
    for (const o of objs) { const cc = COSAS[o.tipo]; cosa(o.tipo, o.x, altura(o), escala(o), o.tipo === 'gorrino' ? Math.sin(o.t * 14) * 0.22 : o.t * cc.giro * o.mira, o.mira); }
    for (const m of motas) {
      const v = 1 - m.t / m.dura; g.save(); g.globalAlpha = Math.min(1, v * 3);
      if (m.tipo === 'gorrino') cosa('gorrino', m.x, m.y, 1, Math.sin(m.t * 18) * 0.12, m.mira);
      else if (m.tipo === 'boina') cosa('boina', m.x, m.y, 1, 0); else if (m.tipo === 'vuela') cosa('boina', m.x, m.y, 1, m.t * 9);
      else if (m.tipo === 'polvo') { g.globalAlpha = v * 0.8; g.fillStyle = '#efdcc0'; g.beginPath(); g.arc(m.x, m.y, m.r * (1.7 - v), 0, 7); g.fill(); }
      else if (m.tipo !== 'nada') {
        g.translate(m.x, m.y); g.rotate(m.t * m.giro); g.fillStyle = m.c; g.strokeStyle = L; g.lineWidth = 5;
        if (m.tipo === 'papel') { g.scale(1, Math.cos(m.t * m.giro)); g.fillRect(-m.r, -m.r * 0.6, m.r * 2, m.r * 1.2); }
        else if (m.tipo === 'tabla') { g.beginPath(); g.rect(-m.r, -9, m.r * 2, 18); g.fill(); g.stroke(); }
        else { g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? m.r * 0.45 : m.r; g.lineTo(Math.cos(i * 0.6283) * q, Math.sin(i * 0.6283) * q); } g.closePath(); g.fill(); g.stroke(); }
      }
      g.restore();
    }
    g.font = '900 58px "Arial Black",Impact,sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
    for (const l of letras) { g.globalAlpha = Math.min(1, (0.8 - l.t) * 4); g.lineWidth = 14; g.strokeStyle = L; g.fillStyle = '#ffd23d'; const y = l.y - l.t * 110; const q = l.txt || '+1'; g.strokeText(q, l.x, y); g.fillText(q, l.x, y); } g.globalAlpha = 1;
    if (fase === 'sube' && tf > 0.35) rotulo('¡Nivel ' + (nivel + 1) + '!', nivelDe(nivel + 1).n);
  }
  function rotulo(a, b) {
    const k = Math.min(1, (tf - 0.35) / 0.18), y = mezcla(ALERO, suelo(), 0.36); g.save(); g.translate(AN / 2, y); g.scale(k * (1.25 - 0.25 * k), k * (1.25 - 0.25 * k));
    g.lineWidth = 9; g.strokeStyle = L; g.fillStyle = '#fdeccb'; g.beginPath(); g.rect(-350, -118, 700, 232); g.lineJoin = 'round'; g.stroke(); g.fill();
    g.fillStyle = '#b3122a'; g.font = '900 104px "Arial Black",Impact,sans-serif'; g.fillText(a, 0, 8); g.fillStyle = L; g.font = '900 50px "Arial Black",Impact,sans-serif'; g.fillText(b, 0, 82, 650); g.restore();
  }
  function mide() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w || !h) return;
    const a = Math.round(w * d), b = Math.round(h * d); if (lienzo.width !== a || lienzo.height !== b) { lienzo.width = a; lienzo.height = b; }
    W = a; H = b; /* si sobra alto, primero se recortan los lados (los sitios caben en 822) y luego se añade cielo */
    e = Math.max(W / AN, Math.min(H / AL, W / 822)); const v = H / e; x0 = (AN - W / e) / 2; y0 = Math.min(150, AL - v); fondo = y0 + v; alto = Math.max(200, Math.min(275, v * 0.225));
    pies = (h - $1('#av-izq').offsetTop + 14) * d / e;
  }
  function tic(t) { if (!vivo) return; let d = Math.min(0.1, (t - antes) / 1000 || 0); antes = t; if (tumbao.matches) d = 0; mide(); for (; d > 0; d -= 1 / 60) paso(Math.min(d, 1 / 60)); pinta(); requestAnimationFrame(tic); }
  function abre() {
    if (vivo) return; vivo = true; giro(true); mejor = store.get('aguava', 0) || 0; fase = 'espera'; fallos = 0; nivel = Math.max(1, store.get('aguava_nivel', 1) || 1); limpia();
    ['fondo'].concat(TIPOS, ...TIPOS.map(t => [1, 2, 3].map(i => t + '-' + i)), [1, 2, 3, 4].map(i => 'yo-' + i)).forEach(foto);
    cartel('¡Agua va!', nivel > 1 ? `Vas por el nivel ${nivel}: ${N.n.toLowerCase().replace(/[¡!]/g, '')}. Cada ${META} esquivaos, subes otro.` : `Toca a la izquierda o a la derecha. Cada ${META} cosas que esquives, subes de nivel y él se vuelve más pillo.`, nivel > 1 ? 'Seguir' : '¡Dale!');
    antes = performance.now(); requestAnimationFrame(tic);
  }
  const giro = si => { try { if (window.Android && Android.vertical) Android.vertical(si); } catch (err) {} };
  function cierra() { if (vivo) giro(false); vivo = false; fase = 'espera'; }

  $1('#av-ya').onclick = () => empieza(); $1('#av-uno').onclick = () => empieza(1); $1('#av-salir').onclick = () => show('minis');
  $1('#s-aguava').addEventListener('pointerdown', ev => { if (ev.target.closest('.av-cartel')) return; ev.preventDefault(); mueve(ev.clientX < window.innerWidth / 2 ? -1 : 1); });
  $1('#s-aguava').addEventListener('contextmenu', ev => ev.preventDefault());
  window.addEventListener('keydown', ev => { if (!vivo) return; if (ev.code === 'ArrowLeft') mueve(-1); else if (ev.code === 'ArrowRight') mueve(1); });
  return { abre, cierra, _: { paso, pinta, mide, mueve, empieza, haySalida, SITIOS, pon: o => { if (o.puntos != null) { puntos = o.puntos; tirados = o.puntos + objs.length; marca(); } }, para: () => { vivo = false; }, altura,
    get est() { return { fase, nivel, N, fallos, puntos, tirados, objs, yo, malo, suelo: suelo(), alto, y0, fondo }; } } };   // para las pruebas
})();

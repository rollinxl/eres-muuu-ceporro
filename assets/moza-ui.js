/* «A por la moza»: el zagal corre a Minaya a por su moza y los forzuos del pueblo le sueltan guantás desde los lados.
   Tres sitios (izquierda, centro, derecha), tres vidas y un camino en perspectiva. Los dibujos: img/mz-*.webp y el zagal, img/av-yo-*.webp.

   PARA CAMBIAR LA DIFICULTAD: en NIVELES, av (aviso) y pa (pausa), en segundos, del principio al final del camino. DURA y GOLPE valen para todos.
   Siempre queda un sitio libre, y no siempre el mismo. Cada uno puede dar CORTO (su orilla), CENTRO (solo el medio), LARGO (su orilla y el medio)
   LA GALERA (carro) ocupa dos sitios y deja libre una orilla: VC, lo que corre hacia ti; CARRO, lo que tarda en pasar; cuántas salen, en apunta().
   LAS MONEDICAS se guardan (store 'monedas') y se gastan en convidar a la moza (RONDA: una vida más en la siguiente) o en TRAJES (img/mz-yo-*.webp).
   o CRUZAO (pasa el brazo por encima de su orilla y da en el medio y en la otra: el hueco está a su lado) o LEJANO (por encima de todo, solo en la otra orilla). */
const Moza = (function () {
  const DURA = 60, GOLPE = 0.3, VIDAS = 3, LIBRA = 1.3, PASO = 0.13, VC = 1.15, CARRO = 0.42, RONDA = 25;
  const VEL = 1.7, ZG = 1.62, R = 1.6;                  // velocidad del camino · a qué distancia está el forzuo cuando pega · medio ancho del camino (1 = un sitio)
  const q = s => document.querySelector(s), az = (a, b) => a + Math.random() * (b - a), mezcla = (a, b, u) => a + (b - a) * u, tope = (v, a, b) => Math.min(b, Math.max(a, v));
  const lienzo = q('#mz-lienzo'), g = lienzo.getContext('2d'), panel = q('#mz-panel'), L = '#17100b', PIEL = '#f3a662', fotos = {};
  const foto = n => { let i = fotos[n]; if (!i) { i = fotos[n] = new Image(); i.src = 'img/' + n + '.webp'; } return i.complete && i.naturalWidth ? i : null; };
  /* los que pegan · p: cada postura (ancho, alto y centro en el dibujo original) · h: de dónde sale el brazo en la postura 3 · w: medio grueso del brazo */
  const MALOS = [
    { n: 'forzuo', p: [[410, 314, 205], [464, 437, 255], [485, 439, 250], [467, 434, 245]], h: [330, 157], w: 62 },
    { n: 'tia', p: [[403, 347, 204], [474, 471, 284], [503, 471, 297], [484, 471, 298]], h: [352, 173], w: 56 },
    { n: 'viejo', p: [[408, 381, 243], [452, 524, 286], [453, 517, 294], [462, 516, 298]], h: [359, 191], w: 27 },
    { n: 'mozo', p: [[408, 361, 201], [426, 483, 213], [449, 477, 223], [461, 477, 228]], h: [313, 158], w: 58 }];
  const NIVELES = [
    { n: 'De día', cielo: 'mz-cielo', aire: '#25a4fd', campo: '#f9c437', raya: '#c98a1b', via: '#fcae4b', trigo: 1, av: [0.98, 0.66], pa: [1.15, 0.42] },
    { n: 'Al atardecer', cielo: 'mz-cielo-tarde', aire: '#f0705f', campo: '#e98a3c', raya: '#a8501a', via: '#fdac47', tinte: 'rgba(150,45,80,.3)', luz: '#ffb692', av: [0.94, 0.63], pa: [1.05, 0.38] },
    { n: 'De noche', cielo: 'mz-cielo-noche', pueblo: 'mz-pueblo-noche', aire: '#001d8a', campo: '#f09c48', raya: '#a85f22', via: '#fdb254', tinte: 'rgba(12,20,95,.42)', luz: '#6478cf', av: [0.9, 0.61], pa: [0.96, 0.35] },
    { n: 'Lloviendo', cielo: 'mz-cielo-lluvia', aire: '#6a8a9e', campo: '#da914f', raya: '#94551f', via: '#f6a85b', tinte: 'rgba(60,80,100,.32)', luz: '#a3b6c6', agua: 1, av: [0.86, 0.58], pa: [0.9, 0.32] },
    { n: 'Al amanecer', cielo: 'mz-cielo-alba', aire: '#fbb0a8', campo: '#e2a45f', raya: '#a3652c', via: '#feb45b', tinte: 'rgba(255,150,130,.22)', luz: '#ffd3c6', av: [0.82, 0.56], pa: [0.84, 0.3] }];
  const TRAJES = [{ k: '', n: 'El de diario', c: 0 }, { k: 'feria', n: 'De feria', c: 60 }, { k: 'vina', n: 'De vendimia', c: 120 }, { k: 'domingo', n: 'De domingo', c: 200 }, { k: 'quijote', n: 'De Quijote', c: 350 }, { k: 'oro', n: 'De oro', c: 600 }];
  const TAPA = { corto: l => [l], centro: () => [0], largo: l => [l, 0], cruzao: l => [0, -l], lejano: l => [-l] };
  const YO = [[362, 628, 182, 619], [375, 612, 180, 604], [386, 611, 207, 603], [461, 488, 231, 479]];

  let vivo = false, antes = 0, W = 1, H = 1, cx = 0, hor = 0, pie = 0, U = 90, K = 90, alto = 160;
  let fase = 'nada', tf = 0, t = 0, dist = 0, vidas = VIDAS, libra = 0, yo, golpes = [], sig = 0, motas = [], tiembla = 0, mejor = 0, nivel = 0, N = NIVELES[0], saco = [], ultimo = '', dale = null;
  let monedas = [], bolsa = 0, cogidas = 0, vmax = VIDAS, antesCarro = false, libre = 1.1, traje = '', brindis = 0, comoFue = '';

  /* ----- el camino: marcas, piedras y lo de los lados, repartido al azar una vez ----- */
  const rayas = [], LARGO = 12;
  for (let i = 0; i < 84; i++) rayas.push({ x: az(-R * 0.96, R * 0.96), z: i / 84 * LARGO, l: az(0.1, 0.42), c: az(-0.05, 0.05) });
  for (let i = 0; i < 15; i++) rayas.push({ x: az(-R * 0.9, R * 0.9), z: (i + az(0, 0.8)) / 15 * LARGO, r: az(0.05, 0.12) });
  const campo = []; for (let i = 0; i < 70; i++) campo.push({ x: (i & 1 ? 1 : -1) * az(R + 0.8, 9), z: i / 70 * LARGO, l: az(0.3, 0.9) });
  const LADOS = ['vina', 'olivo', 'muro', 'vina', 'olivo', 'vina', 'muro', 'olivo'], MIDE = { vina: 1.5, olivo: 3.3, muro: 0.95 };
  const charcos = [], gotas = []; for (let i = 0; i < 6; i++) charcos.push({ x: az(-0.9, 0.9), z: (i + az(0, 0.6)) * 2, r: az(0.22, 0.4) }); for (let i = 0; i < 70; i++) gotas.push({ x: Math.random(), y: Math.random(), v: az(1.1, 1.7), l: az(12, 26) });
  let espiga = null, tenido = {};
  function haceEspiga() {                               // la mata de trigo se dibuja una vez y se repite
    const c = document.createElement('canvas'); c.width = 90; c.height = 120; const e = c.getContext('2d'); e.lineJoin = e.lineCap = 'round'; e.strokeStyle = L;
    for (const [x, y, a] of [[28, 44, -0.16], [66, 52, 0.2], [46, 28, 0.02]]) {
      e.lineWidth = 4; e.beginPath(); e.moveTo(46, 118); e.quadraticCurveTo(mezcla(46, x, 0.6), 90, x, y + 20); e.stroke(); e.save(); e.translate(x, y); e.rotate(a); e.fillStyle = '#ffd23d'; e.lineWidth = 3;
      for (const [u, v] of [[0, -20], [-7, -8], [7, -8], [-7, 6], [7, 6], [0, 17]]) { e.beginPath(); e.ellipse(u, v, 6, 9, u * 0.05, 0, 7); e.fill(); e.stroke(); } e.restore();
    }
    e.lineWidth = 3.5; for (const x of [12, 30, 62, 80]) { e.beginPath(); e.moveTo(46 + (x - 46) * 0.5, 118); e.lineTo(x, 88); e.stroke(); } return c;
  }

  /* ----- los forzuos ----- */
  const prog = () => tope(t / DURA, 0, 1), aviso = p => mezcla(N.av[0], N.av[1], p), pausa = p => mezcla(N.pa[0], N.pa[1], p) * az(0.75, 1.3);
  function malo() { if (!saco.length) { saco = [0, 1, 2, 3].sort(() => Math.random() - 0.5); } return MALOS[saco.pop()]; }      // salen todos antes de repetir
  function apunta() {                                   // se apuntan con tiempo, para verlos venir de lejos; hasta el aviso no deciden a dónde pegan
    while (sig < t + 6 && sig < DURA - 0.6) {
      const p = sig / DURA, dos = (nivel || p > 0.22) && Math.random() < mezcla(0.2, 0.55, p), l = Math.random() < 0.5 ? -1 : 1;
      const carro = !antesCarro && sig > (nivel ? 7 : 12) && Math.random() < 0.2 + 0.03 * nivel; antesCarro = carro;
      if (carro) golpes.push({ T: sig, av: aviso(p), p, carro: 1, hueco: l, tapa: [0, -l], lados: [], hecho: false });
      else golpes.push({ T: sig, av: aviso(p), p, lados: dos ? [l, -l] : [l], quien: { [l]: malo(), [-l]: malo() }, da: null, tapa: null, hecho: false });
      siembra(libre, sig - 0.12, carro ? l : Math.floor(Math.random() * 3) - 1, carro); libre = sig + (carro ? CARRO : GOLPE) + 0.15; sig = libre - 0.15 + pausa(p) + aviso(Math.min(1, p + 0.03));
    }
  }
  function siembra(a, b, s, carro) {                     // una ristra de monedicas en el rato que hay entre dos golpes; delante de la galera señalan el hueco
    if (!carro && Math.random() > 0.5) return; const n = Math.min(3 + Math.floor(Math.random() * 3), Math.floor((b - a) / 0.15)); if (n < 2) return; const u = carro ? b - (n - 1) * 0.15 : a + Math.random() * (b - a - (n - 1) * 0.15);
    for (let i = 0; i < n; i++) monedas.push({ T: u + i * 0.15, s });
  }
  function coge(m) { m.ya = true; bolsa++; cogidas++; store.set('monedas', bolsa); q('#mz-mon b').textContent = bolsa; SON.toca('moneda'); motas.push({ k: 'moneda', x: X(m.s, 1), y: pie - alto * 0.45, vx: 0, vy: -alto * 2.2, g: alto * 3, t: 0, dura: 0.4, giro: 0, r: 1 }); }
  /* elige entre lo que puede hacer; casi siempre algo que te obligue a moverte, y sin repetir hueco. da: {lado: 'corto' | 'centro' | 'largo' | 'cruzao'} */
  function decide(o) {
    let ops = []; const mete = da => ops.push({ da, tapa: [...new Set(Object.keys(da).flatMap(l => TAPA[da[l]](+l)))] });
    for (const l of o.lados) { mete({ [l]: 'corto' }); mete({ [l]: 'centro' }); if (nivel || o.p > 0.1) { for (const x of ['largo', 'largo', 'cruzao', 'cruzao', 'lejano']) mete({ [l]: x }); }      // así el hueco cae igual de veces a su lado que en la otra punta
    }
    if (o.lados.length > 1) for (let i = 0; i < 2; i++) { mete({ '-1': 'corto', 1: 'corto' }); mete({ '-1': 'corto', 1: 'centro' }); mete({ '-1': 'centro', 1: 'corto' }); }
    const queda = f => { const x = ops.filter(f); if (x.length) ops = x; };
    if (o.av < 0.72) queda(x => [-1, 0, 1].some(s => !x.tapa.includes(s) && Math.abs(s - yo.s) < 2));      // cruzar el camino entero pide dos toques: con el aviso corto no se obliga a eso
    if (Math.random() < 0.8) queda(x => x.tapa.includes(yo.s));
    queda(x => x.tapa.slice().sort().join() !== ultimo); Object.assign(o, ops[Math.floor(Math.random() * ops.length)]); ultimo = o.tapa.slice().sort().join(); SON.toca('desmarca');
  }
  const lejania = o => o.z != null ? o.z : o.carro ? 1 + (o.T - t) * VC : ZG + (o.T - t) * VEL;      // a qué distancia está; al perder se queda clavado
  function limpia() { N = NIVELES[nivel]; ultimo = ''; foto(N.cielo); foto('mz-cepa'); if (N.pueblo) foto(N.pueblo); q('#mz-nivel').textContent = `Nivel ${nivel + 1} · ${N.n}`; t = 0; dist = 0; vmax = VIDAS; vidas = vmax; monedas = []; cogidas = 0; antesCarro = false; libre = 1.1; brindis = 0; libra = 0; yo = { s: 0, x: 0, de: 0, t: 9, lado: 1 }; golpes = []; sig = 3; motas = []; tiembla = 0; hud(); }
  function hud() { q('#mz-mon b').textContent = bolsa; q('#mz-vidas').innerHTML = [0, 1, 2, 3].slice(0, vmax).map(i => `<svg viewBox="0 0 40 36" class="${i < vidas ? '' : 'no'}"><path d="M20 33C6 23 3 16 3 11 3 2 15 0 20 9 25 0 37 2 37 11 37 16 34 23 20 33Z"/></svg>`).join(''); q('#mz-vidas').setAttribute('aria-label', vidas + ' vidas'); }

  function paso(d) {
    tf += d; if (tiembla > 0) tiembla -= d; yo.t += d; yo.x = mezcla(yo.de, yo.s, Math.min(1, yo.t / PASO)); if (libra > 0) libra -= d;
    if (fase === 'corre') {
      t += d; dist += VEL * d; apunta(); const x = yo.t < PASO ? Math.round(yo.x) : yo.s;
      for (const o of golpes) {
        const u = t - o.T; if (!o.carro && !o.da && u >= -o.av) decide(o);
        if (u >= (o.carro ? -1.5 : 0) && !o.suena) { o.suena = 1; SON.toca(o.carro ? '🐴' : 'salto'); }
        if (u >= (o.carro ? 0 : 0.05) && u <= (o.carro ? CARRO : GOLPE) && !o.hecho && libra <= 0 && o.tapa.includes(x)) { o.hecho = true; o.ay = t; pega(o); if (fase !== 'corre') break; }
      }
      for (const m of monedas) if (!m.ya && Math.abs(t - m.T) < 0.06 && x === m.s) coge(m);
      monedas = monedas.filter(m => !m.ya && t - m.T < 0.4); golpes = golpes.filter(o => t - o.T < 1.1); q('#mz-va').style.width = prog() * 100 + '%';
      if (t >= DURA && fase === 'corre') llega();
    } else if (fase === 'espera') dist += VEL * 0.5 * d;
    else if (fase === 'pierde') for (const o of golpes) if (o.T <= t) o.T -= d;      // que recojan el brazo
    for (const m of motas) { m.t += d; m.x += m.vx * d; m.y += m.vy * d; m.vy += m.g * d; } motas = motas.filter(m => m.t < m.dura);
  }
  function pega(q4) {
    vidas--; hud(); libra = LIBRA; tiembla = 0.35; SON.toca('marca'); buzz([80, 40, 120]); const X = cx + yo.x * U, Y = pie - alto * 0.8;
    for (let i = 0; i < 8; i++) motas.push({ k: 'estrella', x: X, y: Y, vx: az(-1, 1) * alto * 1.5, vy: -az(0.6, 2) * alto, g: alto * 5, r: az(0.05, 0.09) * alto, t: 0, dura: 0.8, giro: az(-8, 8) });
    if (vidas > 0) return;
    for (const o of golpes) o.z = lejania(o); fase = 'pierde'; tf = 0; const p = Math.round(prog() * 100); if (!nivel && p > mejor) { mejor = p; store.set('moza', p); } SON.toca('ceporro');
    setTimeout(() => { if (vivo && fase === 'pierde') cartel(q4.carro ? '¡Te has comío la galera!' : '¡Vaya guantá!', q4.carro ? `Ni los burros se lo creen. Mira qué orilla deja libre y tira pa' ella. Has hecho el ${p}\u00a0% del camino.` : p >= 80 ? `Ya olías el puchero de Minaya: te has quedao al ${p} % del camino.` : `Los forzuos te han puesto la cara como un pan. Has hecho el ${p}\u00a0% del camino.`, '¡Otra pieza!', empieza); }, 1300);
  }
  function llega() {
    fase = 'llega'; tf = 0; golpes = []; libra = 0; mejor = 100; store.set('moza', 100); if (nivel < NIVELES.length - 1 && nivel + 1 > guardao()) store.set('moza_nivel', nivel + 1); SON.toca('jota'); buzz([60, 40, 60]); q('#mz-hud').classList.add('hidden'); q('#s-moza').classList.add('fin');
    setTimeout(() => { if (vivo && fase === 'llega') {
      const como = vidas === vmax ? 'Has llegao a Minaya sin un rasguño.' : vidas === 1 ? 'Has llegao calentico a guantás, pero has llegao.' : 'Has llegao a Minaya.';
      if (nivel < NIVELES.length - 1) cartel('¿Otro restregón debajo el carro?', como + ' ¡La moza quiere más!', '¡Venga otro!', () => { nivel++; empieza(); }, 0, 1);
      else cartel('¡Ole tu garbo!', como + ' Te ha dao el día, la noche y vuelta a amanecer: la moza ya no te suelta y los forzuos se han rendío.', 'Otra vez', () => { nivel = 0; empieza(); }, 0, 1);
    } }, 3600);
  }
  const guardao = () => Math.min(NIVELES.length - 1, store.get('moza_nivel', 0) || (mejor === 100 ? 1 : 0));      // el nivel más alto al que se ha llegado
  function cartel(a, b, c, f, otro, ronda) { bolsillo(); q('#mz-ronda').classList.toggle('hidden', !ronda || !!store.get('moza_trago', 0)); q('#mz-ronda').disabled = bolsa < RONDA; panel.querySelector('b').textContent = a; panel.querySelector('p').textContent = b; q('#mz-ya').textContent = c; dale = f; q('#mz-otro').classList.toggle('hidden', !otro); panel.classList.remove('hidden'); }
  const bolsillo = () => { q('#mz-bolsa').innerHTML = `<img src="img/mz-moneda.webp" alt="">${bolsa} ${bolsa === 1 ? 'monedica' : 'monedicas'}${cogidas ? ` <i>+${cogidas}</i>` : ''}`; };
  function convida() {                                   // unos tragos pa la moza: te devuelve el favor con una vida más en la siguiente
    if (bolsa < RONDA || store.get('moza_trago', 0)) return; bolsa -= RONDA; store.set('monedas', bolsa); store.set('moza_trago', 1); brindis = tf; cogidas = 0; bolsillo(); q('#mz-ronda').classList.add('hidden');
    panel.querySelector('b').textContent = '¡A su salud!'; panel.querySelector('p').textContent = 'La moza se ha bebío el vino de un trago y te ha dao un beso. En la próxima sales con una vida más.'; SON.toca('votar'); buzz([30, 60, 30]);
  }
  function empieza() { panel.classList.add('hidden'); q('#mz-hud').classList.remove('hidden'); q('#s-moza').classList.remove('fin'); limpia(); if (store.get('moza_trago', 0)) { store.set('moza_trago', 0); vmax = vidas = VIDAS + 1; hud(); } fase = 'corre'; tf = 0; q('#mz-va').style.width = 0; SON.toca('toque'); }
  function mueve(l) {
    if (fase !== 'corre') return; const b = q(l < 0 ? '#mz-izq' : '#mz-der'); b.classList.add('dale'); setTimeout(() => b.classList.remove('dale'), 110);
    const s = yo.s + l; if (s < -1 || s > 1) return; yo.lado = l; yo.de = yo.x; yo.s = s; yo.t = 0; SON.toca('toque');
  }

  /* ----- pintar: X e Y de un punto del camino (x en sitios, z = 1 donde está el zagal) ----- */
  const X = (x, z) => cx + x * U / z, Y = z => hor + (pie - hor) / z;
  const lejos = (z0, pasoz) => { let z = (z0 - dist) % pasoz; if (z < 0) z += pasoz; return z + 0.45; };
  function planta(im, x, z, m, esp) { const h = m * K / z, w = h * im.naturalWidth / im.naturalHeight; if (X(x, z) + w / 2 < 0 || X(x, z) - w / 2 > W) return; g.save(); g.translate(X(x, z), Y(z)); if (esp) g.scale(-1, 1); g.drawImage(im, -w / 2, -h, w, h); g.restore(); }
  function pinta() {
    const e = lienzo.width / W; g.setTransform(e, 0, 0, e, 0, 0); if (fase === 'llega' && tf > 0.9) { final(); return; }
    if (tiembla > 0) g.translate(az(-8, 8) * tiembla * 2.5, az(-8, 8) * tiembla * 2.5);
    const ci = foto(N.cielo), p = prog(); g.fillStyle = N.aire; g.fillRect(-20, -20, W + 40, hor + 30);
    if (ci) { const a = ci.naturalWidth, b = ci.naturalHeight, s = Math.max((W + 40) / a, (hor + 24) / b); g.drawImage(ci, cx - a * s / 2, hor + 4 - b * s, a * s, b * s); }
    /* el campo y el camino */
    g.fillStyle = N.campo; g.fillRect(-20, hor, W + 40, H - hor + 20); g.strokeStyle = L; g.lineWidth = 2; g.beginPath(); g.moveTo(-20, hor); g.lineTo(W + 20, hor); g.stroke();
    g.strokeStyle = N.raya; g.lineCap = 'round'; for (const c of campo) { const z = lejos(c.z, LARGO); if (z < 0.6) continue; g.lineWidth = Math.max(1, 3 / z); g.beginPath(); g.moveTo(X(c.x, z), Y(z)); g.lineTo(X(c.x + c.l, z), Y(z) - 3 / z); g.stroke(); }
    const pu = pueblo(), ab = Y(0.45); if (pu) { const w = Math.min(W, H * 1.15) * (N.pueblo ? mezcla(0.5, 1.5, Math.pow(p, 1.3)) : mezcla(0.17, 1.02, Math.pow(p, 1.5))), h = w * pu.height / pu.width; if (N.pueblo) { g.save(); g.translate(cx, hor); g.scale(1, 0.42); const r = w * 0.62, l = g.createRadialGradient(0, 0, 0, 0, 0, r); l.addColorStop(0, 'rgba(255,190,80,.6)'); l.addColorStop(1, 'rgba(255,190,80,0)'); g.fillStyle = l; g.fillRect(-r, -r, 2 * r, r); g.restore(); } g.drawImage(pu, cx - w * (N.pueblo ? 0.535 : 0.52), hor + 3 - h, w, h); }
    g.fillStyle = N.via; g.beginPath(); g.moveTo(cx - 5, hor + 1); g.lineTo(cx + 5, hor + 1); g.lineTo(X(R, 0.45), ab); g.lineTo(X(-R, 0.45), ab); g.closePath(); g.fill();
    g.fillStyle = 'rgba(190,95,25,.09)'; for (let i = 0; i < 9; i++) { const z = lejos(i * 1.4, 12.6), y = Y(z), y2 = Y(z + 0.7); g.beginPath(); g.moveTo(X(-R, z), y); g.lineTo(X(R, z), y); g.lineTo(X(R, z + 0.7), y2); g.lineTo(X(-R, z + 0.7), y2); g.fill(); }
    g.strokeStyle = L; g.lineWidth = 3; for (const l of [-1, 1]) { g.beginPath(); g.moveTo(cx + l * 5, hor + 1); g.lineTo(X(l * R, 0.45), ab); g.stroke(); }
    for (const r of rayas) {
      const z = lejos(r.z, LARGO), x = X(r.x, z), y = Y(z); if (r.r) { const w = r.r * U / z; g.fillStyle = '#ecd3ae'; g.strokeStyle = L; g.lineWidth = Math.max(0.7, 2.6 / z); g.beginPath(); g.ellipse(x, y, w, w * 0.45, 0, 0, 7); g.fill(); g.stroke(); continue; }
      g.strokeStyle = z > 5 ? 'rgba(60,30,10,.45)' : 'rgba(40,22,10,.8)'; g.lineWidth = Math.max(0.6, 2.2 / z); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r.l * U / z / 2, y - (3 + 60 * r.c) / z, x + r.l * U / z, y); g.stroke();
    }
    if (N.agua) for (const c of charcos) { const z = lejos(c.z, LARGO), w = c.r * U / z, x = X(c.x, z), y = Y(z); g.fillStyle = '#86a5b8'; g.strokeStyle = L; g.lineWidth = Math.max(0.7, 2.4 / z); g.beginPath(); g.ellipse(x, y, w, w * 0.2, 0, 0, 7); g.ellipse(x + w * 0.5, y + w * 0.06, w * 0.7, w * 0.15, 0, 0, 7); g.stroke(); g.fill(); const k = (tf * 1.6 + c.z) % 1; g.strokeStyle = `rgba(235,246,255,${1 - k})`; g.beginPath(); g.ellipse(x, y, w * 0.6 * k, w * 0.12 * k, 0, 0, 7); g.stroke(); }
    /* avisos en el suelo, donde va a caer la mano */
    for (const o of golpes) if (o.tapa && t >= o.T - o.av) { const u = tope((t - o.T + o.av) / o.av, 0, 1); if (t - o.T < GOLPE && fase === 'corre') for (const s of o.tapa) blanco(s, u); }
    /* de lejos a cerca: trigo, lados, forzuos y el zagal */
    const cosas = []; espiga = espiga || haceEspiga();
    if (N.trigo) for (let i = 0; i < 26; i++) { const z = lejos(i * 0.4, 10.4); cosas.push([z, () => { const h = 0.62 * K / z, w = h * 0.75; for (const l of [-1, 1]) for (const a of [0.2, 0.75]) g.drawImage(espiga, X(l * (R + a), z) - w / 2, Y(z) - h * (a > 0.5 ? 1.12 : 0.96), w, h); }]); }
    else { const ce = foto('mz-cepa'); if (ce) for (let i = 0; i < 14; i++) { const z = lejos(i * 0.8, 11.2); cosas.push([z, () => { for (const l of [-1, 1]) for (const a of [0.55, 1.9, 3.3, 4.8]) planta(ce, l * (R + a), z, 1.02, l > 0); }]); } }
    for (let i = 0; i < 8; i++) { const z = lejos(i * 1.75, 14); for (const l of [-1, 1]) { const n = LADOS[(i + (l > 0 ? 3 : 0)) % 8], im = (N.trigo || n === 'olivo') && foto('mz-' + n); if (im) cosas.push([z, () => planta(im, l * (R + (n === 'muro' ? 2.0 : 2.7)), z, MIDE[n], l > 0)]); } }
    for (const o of golpes) { const z = lejania(o); if (o.carro) { if (z > 0.42 && z < 9) cosas.push([o.hecho ? Math.max(z, 1.01) : z, () => galera(o, z)]); } else if (z > 0.5 && z < 11) for (const l of o.lados) cosas.push([z, () => forzuo(o, l, z)]); }
    for (const m of monedas) { const z = 1 + (m.T - t) * VEL; if (z > 0.5 && z < 10) cosas.push([z, () => moneda(m, z)]); }
    cosas.push([1, zagal]); cosas.sort((a, b) => b[0] - a[0]); for (const c of cosas) c[1]();
    for (const o of golpes) if (o.da) for (const l of o.lados) if (o.da[l]) brazo(o, l, lejania(o));
    for (const m of motas) { g.save(); g.globalAlpha = Math.min(1, (1 - m.t / m.dura) * 3); g.translate(m.x, m.y); g.rotate(m.t * m.giro); if (m.k === 'moneda') { const im = foto('mz-moneda'), r = U * 0.17; if (im) g.drawImage(im, -r, -r, r * 2, r * 2); } else estrella(m.r); g.restore(); }
    if (N.agua) llueve();
    if (fase === 'llega') { g.fillStyle = `rgba(255,246,224,${tope(tf / 0.9, 0, 1)})`; g.fillRect(-20, -20, W + 40, H + 40); }
  }
  function pueblo() {                                   // el pueblo, con la luz de cada nivel
    if (N.pueblo) return foto(N.pueblo); const im = foto('mz-pueblo'); if (!im || !N.tinte) return im; if (tenido.n === nivel) return tenido.c;
    const c = document.createElement('canvas'), e = c.getContext('2d'); c.width = im.naturalWidth; c.height = im.naturalHeight; e.drawImage(im, 0, 0); e.globalCompositeOperation = 'source-atop'; e.fillStyle = N.tinte; e.fillRect(0, 0, c.width, c.height); tenido = { n: nivel, c }; return c;
  }
  function llueve() {
    g.strokeStyle = 'rgba(232,244,252,.6)'; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); const h = H + 60;
    for (const r of gotas) { const y = (r.y * h + tf * r.v * H) % h - 30, x = ((r.x * (W + 80) - y * 0.22) % (W + 80) + W + 80) % (W + 80) - 40; g.moveTo(x, y); g.lineTo(x - r.l * 0.22, y + r.l); } g.stroke();
  }
  function estrella(r) { g.fillStyle = '#ffd23d'; g.strokeStyle = L; g.lineWidth = r * 0.28; g.beginPath(); for (let i = 0; i < 10; i++) { const v = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(i * 0.6283) * v, Math.sin(i * 0.6283) * v); } g.closePath(); g.stroke(); g.fill(); }
  function blanco(s, u) {
    const x = X(s, 1), y = pie + 2, w = U * 0.46, h = w * 0.36; g.fillStyle = `rgba(120,10,20,${0.16 + 0.34 * u})`; g.beginPath(); g.ellipse(x, y, w * (0.45 + 0.55 * u), h * (0.45 + 0.55 * u), 0, 0, 7); g.fill();
    g.strokeStyle = '#b3122a'; g.lineWidth = 3.5; g.setLineDash([9, 7]); g.lineDashOffset = -tf * 40; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.stroke(); g.setLineDash([]);
  }
  function moneda(m, z) {                               // gira sobre sí misma, un poco por encima del suelo
    const im = foto('mz-moneda'); if (!im) return; const r = U * 0.21 / z, x = X(m.s, z), y = Y(z), k = Math.cos(tf * 4 + m.T * 5), a = Math.max(0.16, Math.abs(k));
    if (z < 6) { g.fillStyle = 'rgba(40,22,8,.28)'; g.beginPath(); g.ellipse(x, y, r * 0.8 * a, r * 0.2, 0, 0, 7); g.fill(); } g.save(); g.translate(x, y - r * 1.45); g.scale(a * (k < 0 ? -1 : 1), 1); g.drawImage(im, -r, -r, r * 2, r * 2); g.restore();
  }
  function galera(o, z) {                               // vista por detrás: dos sitios de ancho, el hueco queda en la otra orilla
    const im = foto('mz-galera'); if (!im) return; const w = 1.94 * U / z, h = w * im.naturalHeight / im.naturalWidth * (W > H ? 0.86 : 1), x = X(-o.hueco / 2, z), y = Y(z) + 4 / z; g.save(); if (o.hecho && o.z == null) g.globalAlpha = tope(1 - (t - o.ay) * 4, 0, 1);
    g.fillStyle = 'rgba(40,22,8,.34)'; g.beginPath(); g.ellipse(x, y - 2 / z, w * 0.5, w * 0.06, 0, 0, 7); g.fill(); g.translate(x, y - Math.abs(Math.sin(tf * 11 + o.T)) * 3 / z); g.rotate(Math.sin(tf * 7 + o.T) * 0.008); g.drawImage(im, -w / 2, -h, w, h); g.restore();
  }
  const sitio = () => R + 0.62, escala = z => 2.0 * K / 439 / z;
  function forzuo(o, l, z) {
    const u = t - o.T, mio = o.da && o.da[l], k = !mio || u < -o.av * 0.8 ? 0 : u < 0 ? 1 : u < GOLPE + 0.06 ? 2 : 3, q3 = o.quien[l], im = foto(`mz-${q3.n}-${k + 1}`); if (!im) return;
    const m = q3.p[k], s = escala(z), tem = k === 1 ? Math.sin(t * 60) * 1.5 : 0; g.save(); g.translate(X(l * sitio(z), z) + tem, Y(z)); g.scale(-l * s, s); g.drawImage(im, -m[2], -m[1], m[0], m[1]); g.restore();
    if (mio && u < 0) {                                // rayos de aviso
      const y = Y(z) - (m[1] + 24) * s, x = X(l * sitio(z), z), r = Math.max(17, 66 * s) * (1 + 0.18 * Math.sin(t * 26)); g.strokeStyle = L; g.lineCap = 'round';
      for (const [c, w] of [[L, 0.42], ['#ffd23d', 0.22]]) { g.strokeStyle = c; g.lineWidth = r * w; for (const a of [-0.65, 0, 0.65]) { g.beginPath(); g.moveTo(x + Math.sin(a) * r * 0.55, y - Math.cos(a) * r * 0.55); g.lineTo(x + Math.sin(a) * r * 1.35, y - Math.cos(a) * r * 1.35); g.stroke(); } }
    }
  }
  function brazo(o, l, z) {                             // el brazo se estira desde el hombro hasta el sitio al que pega; si da en el centro o cruza, pasa por encima de su orilla
    const u = t - o.T; if (u < 0 || u > GOLPE + 0.06 || z < 0.5) return; const im = foto('mz-mano'); if (!im) return;
    const q3 = o.quien[l], s = escala(z), a = u < 0.07 ? u / 0.07 : u > GOLPE - 0.04 ? Math.max(0.15, 1 - (u - GOLPE + 0.04) / 0.1) : 1, f = 1 - (1 - a) * (1 - a), da = o.da[l], sobre = da === 'centro' || da === 'cruzao' || da === 'lejano', ls = da === 'corto' ? l : da === 'cruzao' || da === 'lejano' ? -l : 0;
    const x0 = X(l * sitio(z), z) - l * (q3.h[0] - q3.p[2][2]) * s, y0 = Y(z) - (q3.p[2][1] - q3.h[1]) * s, x1 = mezcla(x0 - l * 60 * s, X(ls, 1) + l * U * 0.2, f), y1 = mezcla(y0, pie - alto * 0.55, f);
    const xc = sobre ? mezcla(x0, X(da === 'lejano' ? -l * 0.35 : l * 0.75, 1), f) : (x0 + x1) / 2, yc = sobre ? mezcla(y0, Math.min(y0, pie - alto * 1.1) - alto * (da === 'lejano' ? 0.9 : 0.5), f) : (y0 + y1) / 2, e = mezcla(s, U * 1.3 / 291, f), w0 = q3.w * s, w1 = Math.min(50, q3.w * 0.8 + 14) * e, A = [], B = [];
    let ang = 0; for (let i = 0; i <= 14; i++) {
      const k = i / 14, v = 1 - k, x = v * v * x0 + 2 * v * k * xc + k * k * x1, y = v * v * y0 + 2 * v * k * yc + k * k * y1, dx = v * (xc - x0) + k * (x1 - xc), dy = v * (yc - y0) + k * (y1 - yc), h = Math.hypot(dx, dy) || 1, w = mezcla(w0, w1, k);
      A.push([x - dy / h * w, y + dx / h * w]); B.push([x + dy / h * w, y - dx / h * w]); ang = Math.atan2(dy, dx * -l);
    }
    const linea = P => { g.beginPath(); for (const p of P) g.lineTo(p[0], p[1]); }; g.lineJoin = 'round'; g.lineCap = 'butt'; g.fillStyle = PIEL; linea(A.concat(B.slice().reverse())); g.closePath(); g.fill(); g.strokeStyle = L; g.lineWidth = Math.max(3, 8 * s); linea(A); g.stroke(); linea(B); g.stroke();
    g.save(); g.translate(x1, y1); g.scale(-l * e, e); g.rotate(ang * 0.8); g.drawImage(im, -72, -150, 291, 230); g.restore();
  }
  function muneco(k, x, y, h, gira = 0) { const im = (traje && foto(`mz-yo-${traje}-${k + 1}`)) || foto('av-yo-' + (k + 1)), m = YO[k], s = h / 628; if (!im) return; g.save(); g.translate(x, y); g.rotate(gira); g.scale(s, s); g.drawImage(im, -m[2], -m[3], m[0], m[1]); g.restore(); }
  const zancada = v => { const c = Math.floor(v) % 4; return [[0, 1, 0, 2][c], Math.abs(Math.sin(v * Math.PI / 2))]; };
  function zagal() {
    const x = X(yo.x, 1); g.fillStyle = 'rgba(40,22,8,.32)'; g.beginPath(); g.ellipse(x, pie + 3, alto * 0.3, alto * 0.06, 0, 0, 7); g.fill();
    if (fase === 'pierde') { muneco(3, x, pie, alto); for (let i = 0; i < 4; i++) { const a = tf * 4 + i * 1.571; g.save(); g.translate(x + Math.cos(a) * alto * 0.36, pie - alto * 0.84 + Math.sin(a) * alto * 0.09); estrella(alto * 0.07); g.restore(); } return; }
    if (libra > LIBRA - 0.4 && libra > 0) { muneco(3, x, pie, alto); return; } if (libra > 0 && Math.floor(libra * 14) % 2) return;
    const [k, b] = zancada(tf * 9), v = yo.t < PASO + 0.05; muneco(fase === 'espera' ? 0 : v ? (yo.lado < 0 ? 1 : 2) : k, x, pie - (fase === 'espera' ? 0 : b * alto * 0.045), alto, v ? yo.lado * 0.08 : 0);
  }
  /* ----- la llegada ----- */
  function final() {
    const u = tf - 0.9, en = foto('mz-entrada'), mo = foto('mz-moza'), ap = W > H; g.fillStyle = '#fbb866'; g.fillRect(0, 0, W, H);
    if (en) { const s = Math.max(W / 941, H / 1672), w = 941 * s, h = 1672 * s; g.drawImage(en, (W - w) / 2, Math.max(H - h, ap ? -205 * s : (H - h) * 0.5), w, h); if (N.luz) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = N.luz; g.fillRect(0, 0, W, H); g.restore(); } }
    const suelo = H * (ap ? 0.95 : 0.66), hm = ap ? H * 0.86 : Math.min(H * 0.44, W * 0.95), xm = W * (ap ? 0.66 : 0.66), v = tope(u / 1.5, 0, 1), x = mezcla(W * (ap ? 0.38 : 0.3), xm - hm * 0.42, v), hz = mezcla(alto * 1.15, hm * 0.66, v), y = mezcla(H * 1.12, suelo + H * 0.015, 1 - (1 - v) * (1 - v));
    if (mo) { const w = hm * mo.naturalWidth / mo.naturalHeight, b = Math.sin(u * 7) * 0.025; g.fillStyle = 'rgba(40,22,8,.3)'; g.beginPath(); g.ellipse(xm, suelo, w * 0.44, hm * 0.03, 0, 0, 7); g.fill(); g.save(); g.translate(xm, suelo); g.rotate(b); g.scale(1, 1 + Math.sin(u * 7) * 0.008); g.drawImage(mo, -w / 2, -hm, w, hm); g.restore(); }
    g.fillStyle = 'rgba(40,22,8,.3)'; g.beginPath(); g.ellipse(x, y + 2, hz * 0.3, hz * 0.05, 0, 0, 7); g.fill(); const [k, b] = zancada(tf * 9); if (v < 1) muneco(k, x, y - b * hz * 0.05, hz); else muneco(0, x, y - Math.abs(Math.sin(u * 6)) * hz * 0.09, hz);
    if (u > 1.4) for (let i = 0; i < 7; i++) { const c = ((u - 1.4) * 0.45 + i / 7) % 1; if (u - 1.4 < i * 0.12) continue; g.save(); g.globalAlpha = Math.min(1, (1 - c) * 3); g.translate(mezcla(x, xm, 0.3) + Math.sin(i * 2.4 + c * 5) * hm * 0.1, suelo - hm * (0.62 + c * 0.5)); corazon(hm * (0.035 + 0.012 * (i % 3))); g.restore(); }
    if (brindis) { const b = tf - brindis, c = Math.min(1, b / 0.35), d = hm * (0.05 + 0.16 * (1 - c)), bx = mezcla(x, xm, 0.4), by = suelo - hm * 0.62; if (b < 3.2) { g.save(); g.globalAlpha = tope((3.2 - b) * 3, 0, 1); for (const l of [-1, 1]) vaso(bx + l * d, by, hm * 0.085, l * (0.1 + 0.16 * c)); if (c === 1 && b < 0.8) for (const [i, j] of [[-0.07, -0.17], [0, -0.22], [0.07, -0.17]]) { g.save(); g.translate(bx + i * hm, by + j * hm); estrella(hm * 0.022); g.restore(); } g.restore(); } }
    if (N.agua) llueve();
    if (u < 0.5) { g.fillStyle = `rgba(255,246,224,${1 - u / 0.5})`; g.fillRect(0, 0, W, H); }
  }
  function vaso(x, y, r, a) {                           // un chato de tinto
    g.save(); g.translate(x, y); g.rotate(-a); const f = (k, s) => { g.beginPath(); g.moveTo(-r * 0.62 * s, k); g.lineTo(-r * 0.46, r); g.lineTo(r * 0.46, r); g.lineTo(r * 0.62 * s, k); g.closePath(); }; g.lineJoin = 'round'; g.strokeStyle = L; g.lineWidth = r * 0.22; f(-r, 1); g.stroke(); g.fillStyle = '#e9f4f2'; g.fill(); g.fillStyle = '#8e1230'; f(-r * 0.45, 0.93); g.fill(); g.restore();
  }
  function corazon(r) { g.fillStyle = '#e0202f'; g.strokeStyle = L; g.lineWidth = r * 0.3; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, r); g.bezierCurveTo(-r * 1.9, -r * 0.3, -r * 0.8, -r * 1.6, 0, -r * 0.5); g.bezierCurveTo(r * 0.8, -r * 1.6, r * 1.9, -r * 0.3, 0, r); g.closePath(); g.stroke(); g.fill(); }

  function mide() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w || !h) return; const a = Math.round(w * d), b = Math.round(h * d); if (lienzo.width !== a || lienzo.height !== b) { lienzo.width = a; lienzo.height = b; }
    W = w; H = h; cx = W / 2; const ap = W > H; hor = H * (ap ? 0.4 : 0.37); pie = H * (ap ? 0.95 : 0.815); alto = ap ? Math.min(H * 0.42, W * 0.25) : Math.min(H * 0.2, W * 0.42); U = ap ? Math.min(W * 0.17, H * 0.36) : W * 0.25; K = alto / 1.7;
  }
  function tic(n) { if (!vivo) return; let d = Math.min(0.1, (n - antes) / 1000 || 0); antes = n; mide(); for (; d > 0; d -= 1 / 60) paso(Math.min(d, 1 / 60)); pinta(); requestAnimationFrame(tic); }
  function abre() {
    if (vivo) return; vivo = true; mejor = store.get('moza', 0) || 0; bolsa = store.get('monedas', 0) || 0; traje = store.get('moza_traje', '') || ''; nivel = guardao(); q('#mz-hud').classList.remove('hidden'); q('#s-moza').classList.remove('fin'); limpia(); q('#mz-va').style.width = 0; fase = 'espera'; tf = 0;
    ['cielo', 'pueblo', 'muro', 'olivo', 'vina', 'mano', 'entrada', 'moza', 'moneda', 'galera'].forEach(n => foto('mz-' + n)); for (const m of MALOS) for (let i = 1; i < 5; i++) foto(`mz-${m.n}-${i}`); [1, 2, 3, 4].forEach(i => { foto('av-yo-' + i); if (traje) foto(`mz-yo-${traje}-${i}`); });
    if (nivel) cartel('A por la moza', `La moza te espera en el nivel ${nivel + 1}: ${N.n.toLowerCase()}. Mira bien el suelo, que ya no se sabe por dónde viene la tollina.`, '¡A por ella!', empieza, 1);
    else cartel('A por la moza', 'Al zagal le pica la chucha y tira pa\' Minaya a por su moza. Los forzuos no quieren que se lleven a sus zagalas: esquiva las guantás y las galeras, y pilla monedicas pa convidarla.' + (mejor && mejor < 100 ? ` Lo más lejos: ${mejor} %.` : ''), '¡A por ella!', empieza); antes = performance.now(); requestAnimationFrame(tic);
  }
  /* ----- los trajes ----- */
  function ropa() {
    bolsa = store.get('monedas', 0) || 0; const mios = store.get('moza_ropa', []), puesto = store.get('moza_traje', '') || ''; q('#rp-bolsa').innerHTML = `<img src="img/mz-moneda.webp" alt="">${bolsa} ${bolsa === 1 ? 'monedica' : 'monedicas'}`;
    q('#rp-lista').innerHTML = TRAJES.map(r => { const mio = !r.c || mios.includes(r.k), si = r.k === puesto; return `<button class="tr-tio${si ? ' sel' : ''}${mio ? '' : ' caro'}" data-k="${r.k}" aria-pressed="${si}"><img src="img/${r.k ? 'mz-yo-' + r.k : 'av-yo'}-1.webp" alt=""><b>${r.n}</b><span>${si ? 'Puesto' : mio ? 'Ponérselo' : `<img src="img/mz-moneda.webp" alt="monedicas">${r.c}`}</span></button>`; }).join('');
    q('#rp-lista').querySelectorAll('button').forEach(b => b.onclick = () => {
      const r = TRAJES.find(x => x.k === b.dataset.k), pon = () => { store.set('moza_traje', r.k); SON.toca('marca'); ropa(); };
      if (!r.c || mios.includes(r.k)) return pon(); if (bolsa < r.c) { SON.toca('desmarca'); return toast(`Te faltan ${r.c - bolsa} monedicas`); }
      overlay(`¿Te compras el traje «${r.n}» por ${r.c} monedicas?`, [['Sí, me lo quedo', () => { hideOverlay(); store.set('monedas', bolsa - r.c); store.set('moza_ropa', mios.concat(r.k)); pon(); SON.toca('premio'); }], ['No, que es caro', hideOverlay]]);
    });
  }
  function cierra() { vivo = false; fase = 'nada'; }

  /* botones, o deslizar el dedo a un lado */
  const sec = q('#s-moza'); let dedo = null;
  q('#mz-ya').onclick = () => dale(); q('#mz-otro').onclick = () => { nivel = 0; empieza(); }; q('#mz-salir').onclick = () => show('minis'); q('#mz-ronda').onclick = convida; q('#mz-ropa').onclick = () => show('ropa'); q('#rp-ya').onclick = () => show('moza');
  sec.addEventListener('pointerdown', ev => { if (ev.target.closest('.av-cartel')) return; ev.preventDefault(); const b = ev.target.closest('.mz-bot'); if (b) mueve(b.id === 'mz-izq' ? -1 : 1); else dedo = { id: ev.pointerId, x: ev.clientX }; });
  sec.addEventListener('pointermove', ev => { if (!dedo || ev.pointerId !== dedo.id) return; const d = ev.clientX - dedo.x; if (Math.abs(d) > 32) { mueve(d < 0 ? -1 : 1); dedo = null; } });
  for (const n of ['pointerup', 'pointercancel']) sec.addEventListener(n, () => { dedo = null; }); sec.addEventListener('contextmenu', ev => ev.preventDefault());
  window.addEventListener('keydown', ev => { if (!vivo) return; if (ev.code === 'ArrowLeft') mueve(-1); else if (ev.code === 'ArrowRight') mueve(1); });
  return { pantalla(id) { if (id === 'moza') abre(); else if (vivo) cierra(); if (id === 'ropa') ropa(); },
    _: { paso, pinta, mide, mueve, empieza, llega, GOLPE, DURA, para: () => { vivo = false; }, sigue: () => { vivo = true; }, MALOS, NIVELES, pon: o => { if (o.nivel != null) nivel = o.nivel; if (o.t != null) { t = o.t; dist = t * VEL; golpes = []; monedas = []; sig = t + 2; libre = t + 0.5; } if (o.vidas) { vidas = o.vidas; hud(); } }, get est() { return { fase, t, tf, vidas, yo, golpes, monedas, cogidas, bolsa, libra, W, H }; } } };   // para las pruebas
})();

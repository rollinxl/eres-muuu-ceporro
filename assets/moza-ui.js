/* «A por la moza»: el zagal corre a Minaya a por su moza y los forzuos del pueblo le sueltan guantás desde los lados.
   Tres sitios (izquierda, centro, derecha), tres vidas y un camino en perspectiva. Los dibujos: img/mz-*.webp y el zagal, img/av-yo-*.webp.

   PARA CAMBIAR LA DIFICULTAD (segundos, del principio al final del camino): DURA, AVISO, GOLPE y PAUSA.
   Siempre queda un sitio libre: el forzuo de un lado da CORTO (su orilla) o LARGO (su orilla y el centro), y nunca se junta un largo con otro. */
const Moza = (function () {
  const DURA = 60, AVISO = [0.95, 0.6], GOLPE = 0.3, PAUSA = [1.1, 0.32], VIDAS = 3, LIBRA = 1.3, PASO = 0.13;
  const VEL = 1.7, ZG = 1.62, R = 1.6;                  // velocidad del camino · a qué distancia está el forzuo cuando pega · medio ancho del camino (1 = un sitio)
  const q = s => document.querySelector(s), az = (a, b) => a + Math.random() * (b - a), mezcla = (a, b, u) => a + (b - a) * u, tope = (v, a, b) => Math.min(b, Math.max(a, v));
  const lienzo = q('#mz-lienzo'), g = lienzo.getContext('2d'), panel = q('#mz-panel'), L = '#17100b', PIEL = '#f3a662', fotos = {};
  const foto = n => { let i = fotos[n]; if (!i) { i = fotos[n] = new Image(); i.src = 'img/' + n + '.webp'; } return i.complete && i.naturalWidth ? i : null; };
  const FZ = [[410, 314, 205], [464, 437, 255], [485, 439, 250], [467, 434, 245]];      // posturas del forzuo: ancho, alto y centro, en el dibujo original
  const YO = [[362, 628, 182, 619], [375, 612, 180, 604], [386, 611, 207, 603], [461, 488, 231, 479]];

  let vivo = false, antes = 0, W = 1, H = 1, cx = 0, hor = 0, pie = 0, U = 90, K = 90, alto = 160;
  let fase = 'nada', tf = 0, t = 0, dist = 0, vidas = VIDAS, libra = 0, yo, golpes = [], sig = 0, motas = [], tiembla = 0, mejor = 0;

  /* ----- el camino: marcas, piedras y lo de los lados, repartido al azar una vez ----- */
  const rayas = [], LARGO = 12;
  for (let i = 0; i < 84; i++) rayas.push({ x: az(-R * 0.96, R * 0.96), z: i / 84 * LARGO, l: az(0.1, 0.42), c: az(-0.05, 0.05) });
  for (let i = 0; i < 15; i++) rayas.push({ x: az(-R * 0.9, R * 0.9), z: (i + az(0, 0.8)) / 15 * LARGO, r: az(0.05, 0.12) });
  const campo = []; for (let i = 0; i < 70; i++) campo.push({ x: (i & 1 ? 1 : -1) * az(R + 0.8, 9), z: i / 70 * LARGO, l: az(0.3, 0.9) });
  const LADOS = ['vina', 'olivo', 'muro', 'vina', 'olivo', 'vina', 'muro', 'olivo'], MIDE = { vina: 1.5, olivo: 3.3, muro: 0.95 };
  let espiga = null;
  function haceEspiga() {                               // la mata de trigo se dibuja una vez y se repite
    const c = document.createElement('canvas'); c.width = 90; c.height = 120; const e = c.getContext('2d'); e.lineJoin = e.lineCap = 'round'; e.strokeStyle = L;
    for (const [x, y, a] of [[28, 44, -0.16], [66, 52, 0.2], [46, 28, 0.02]]) {
      e.lineWidth = 4; e.beginPath(); e.moveTo(46, 118); e.quadraticCurveTo(mezcla(46, x, 0.6), 90, x, y + 20); e.stroke(); e.save(); e.translate(x, y); e.rotate(a); e.fillStyle = '#ffd23d'; e.lineWidth = 3;
      for (const [u, v] of [[0, -20], [-7, -8], [7, -8], [-7, 6], [7, 6], [0, 17]]) { e.beginPath(); e.ellipse(u, v, 6, 9, u * 0.05, 0, 7); e.fill(); e.stroke(); } e.restore();
    }
    e.lineWidth = 3.5; for (const x of [12, 30, 62, 80]) { e.beginPath(); e.moveTo(46 + (x - 46) * 0.5, 118); e.lineTo(x, 88); e.stroke(); } return c;
  }

  /* ----- los forzuos ----- */
  const prog = () => tope(t / DURA, 0, 1), aviso = p => mezcla(AVISO[0], AVISO[1], p), pausa = p => mezcla(PAUSA[0], PAUSA[1], p);
  function apunta() {                                   // se apuntan con tiempo, para verlos venir de lejos; hasta el aviso no deciden a dónde pegan
    while (sig < t + 6 && sig < DURA - 0.6) {
      const p = sig / DURA, dos = p > 0.22 && Math.random() < mezcla(0.2, 0.55, p), l = Math.random() < 0.5 ? -1 : 1;
      golpes.push({ T: sig, av: aviso(p), p, lados: dos ? [l, -l] : [l], da: null, tapa: null, hecho: false }); sig += GOLPE + pausa(p) + aviso(Math.min(1, p + 0.03));
    }
  }
  /* elige entre lo que puede hacer; casi siempre algo que te obligue a moverte. da: {lado: 'corto' | 'largo'} */
  function decide(o) {
    const ops = [], larga = o.p > 0.12;
    for (const l of o.lados) { ops.push({ da: { [l]: 'corto' }, tapa: [l] }); if (larga) ops.push({ da: { [l]: 'largo' }, tapa: [l, 0] }); }
    if (o.lados.length > 1) ops.push({ da: { '-1': 'corto', 1: 'corto' }, tapa: [-1, 1] }, { da: { '-1': 'corto', 1: 'corto' }, tapa: [-1, 1] });
    /* cruzar el camino entero pide dos toques: con el aviso ya corto no se obliga a eso */
    if (o.p > 0.6) for (let i = ops.length; i--;) if (yo.s && ops[i].tapa.length > 1 && ops[i].tapa.includes(yo.s) && ops[i].tapa.includes(0)) ops.splice(i, 1);
    const dan = ops.filter(x => x.tapa.includes(yo.s)), l = dan.length && Math.random() < 0.78 ? dan : ops; Object.assign(o, l[Math.floor(Math.random() * l.length)]); SON.toca('desmarca');
  }
  const lejania = o => o.z != null ? o.z : ZG + (o.T - t) * VEL;      // a qué distancia está; al perder se queda clavado
  function limpia() { t = 0; dist = 0; vidas = VIDAS; libra = 0; yo = { s: 0, x: 0, de: 0, t: 9, lado: 1 }; golpes = []; sig = 3; motas = []; tiembla = 0; hud(); }
  function hud() { q('#mz-vidas').innerHTML = [0, 1, 2].map(i => `<svg viewBox="0 0 40 36" class="${i < vidas ? '' : 'no'}"><path d="M20 33C6 23 3 16 3 11 3 2 15 0 20 9 25 0 37 2 37 11 37 16 34 23 20 33Z"/></svg>`).join(''); q('#mz-vidas').setAttribute('aria-label', vidas + ' vidas'); }

  function paso(d) {
    tf += d; if (tiembla > 0) tiembla -= d; yo.t += d; yo.x = mezcla(yo.de, yo.s, Math.min(1, yo.t / PASO)); if (libra > 0) libra -= d;
    if (fase === 'corre') {
      t += d; dist += VEL * d; apunta(); const x = yo.t < PASO ? Math.round(yo.x) : yo.s;
      for (const o of golpes) {
        const u = t - o.T; if (!o.da && u >= -o.av) decide(o);
        if (u >= 0 && !o.suena) { o.suena = 1; SON.toca('salto'); }
        if (u >= 0.05 && u <= GOLPE && !o.hecho && libra <= 0 && o.tapa.includes(x)) { o.hecho = true; pega(o); if (fase !== 'corre') break; }
      }
      golpes = golpes.filter(o => t - o.T < 1.1); q('#mz-va').style.width = prog() * 100 + '%';
      if (t >= DURA && fase === 'corre') llega();
    } else if (fase === 'espera') dist += VEL * 0.5 * d;
    else if (fase === 'pierde') for (const o of golpes) if (o.T <= t) o.T -= d;      // que recojan el brazo
    for (const m of motas) { m.t += d; m.x += m.vx * d; m.y += m.vy * d; m.vy += m.g * d; } motas = motas.filter(m => m.t < m.dura);
  }
  function pega() {
    vidas--; hud(); libra = LIBRA; tiembla = 0.35; SON.toca('marca'); buzz([80, 40, 120]); const X = cx + yo.x * U, Y = pie - alto * 0.8;
    for (let i = 0; i < 8; i++) motas.push({ k: 'estrella', x: X, y: Y, vx: az(-1, 1) * alto * 1.5, vy: -az(0.6, 2) * alto, g: alto * 5, r: az(0.05, 0.09) * alto, t: 0, dura: 0.8, giro: az(-8, 8) });
    if (vidas > 0) return;
    for (const o of golpes) o.z = lejania(o); fase = 'pierde'; tf = 0; const p = Math.round(prog() * 100); if (p > mejor) { mejor = p; store.set('moza', p); } SON.toca('ceporro');
    setTimeout(() => { if (vivo && fase === 'pierde') cartel('¡Vaya guantá!', p >= 80 ? `Ya olías el puchero de Minaya: te has quedao al ${p} % del camino.` : `Los forzuos te han puesto la cara como un pan. Has hecho el ${p} % del camino.`, '¡Otra pieza!'); }, 1300);
  }
  function llega() {
    fase = 'llega'; tf = 0; golpes = []; libra = 0; mejor = 100; store.set('moza', 100); SON.toca('jota'); buzz([60, 40, 60]); q('#mz-hud').classList.add('hidden'); q('#s-moza').classList.add('fin');
    setTimeout(() => { if (vivo && fase === 'llega') cartel('¡Ole tu garbo!', vidas === VIDAS ? 'Has llegao a Minaya sin un rasguño y la moza te estaba esperando.' : vidas === 1 ? 'Has llegao calentico a guantás, pero la moza te estaba esperando.' : 'Has llegao a Minaya y la moza te estaba esperando.', 'Otra vez'); }, 3600);
  }
  function cartel(a, b, c) { panel.querySelector('b').textContent = a; panel.querySelector('p').textContent = b; q('#mz-ya').textContent = c; panel.classList.remove('hidden'); }
  function empieza() { panel.classList.add('hidden'); q('#mz-hud').classList.remove('hidden'); q('#s-moza').classList.remove('fin'); limpia(); fase = 'corre'; tf = 0; q('#mz-va').style.width = 0; SON.toca('toque'); }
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
    const ci = foto('mz-cielo'), p = prog(); g.fillStyle = '#25a4fd'; g.fillRect(-20, -20, W + 40, hor + 30);
    if (ci) { const s = Math.max((W + 40) / 911, (hor + 24) / 672); g.drawImage(ci, cx - 455 * s, hor + 4 - 672 * s, 911 * s, 672 * s); }
    /* el campo y el camino */
    g.fillStyle = '#f9c437'; g.fillRect(-20, hor, W + 40, H - hor + 20); g.strokeStyle = L; g.lineWidth = 2; g.beginPath(); g.moveTo(-20, hor); g.lineTo(W + 20, hor); g.stroke();
    g.strokeStyle = '#c98a1b'; g.lineCap = 'round'; for (const c of campo) { const z = lejos(c.z, LARGO); if (z < 0.6) continue; g.lineWidth = Math.max(1, 3 / z); g.beginPath(); g.moveTo(X(c.x, z), Y(z)); g.lineTo(X(c.x + c.l, z), Y(z) - 3 / z); g.stroke(); }
    const pu = foto('mz-pueblo'), ab = Y(0.45); if (pu) { const w = Math.min(W, H * 1.15) * mezcla(0.17, 1.02, Math.pow(p, 1.5)), h = w * pu.naturalHeight / pu.naturalWidth; g.drawImage(pu, cx - w * 0.52, hor + 3 - h, w, h); }
    g.fillStyle = '#fcae4b'; g.beginPath(); g.moveTo(cx - 5, hor + 1); g.lineTo(cx + 5, hor + 1); g.lineTo(X(R, 0.45), ab); g.lineTo(X(-R, 0.45), ab); g.closePath(); g.fill();
    g.fillStyle = 'rgba(190,95,25,.09)'; for (let i = 0; i < 9; i++) { const z = lejos(i * 1.4, 12.6), y = Y(z), y2 = Y(z + 0.7); g.beginPath(); g.moveTo(X(-R, z), y); g.lineTo(X(R, z), y); g.lineTo(X(R, z + 0.7), y2); g.lineTo(X(-R, z + 0.7), y2); g.fill(); }
    g.strokeStyle = L; g.lineWidth = 3; for (const l of [-1, 1]) { g.beginPath(); g.moveTo(cx + l * 5, hor + 1); g.lineTo(X(l * R, 0.45), ab); g.stroke(); }
    for (const r of rayas) {
      const z = lejos(r.z, LARGO), x = X(r.x, z), y = Y(z); if (r.r) { const w = r.r * U / z; g.fillStyle = '#ecd3ae'; g.strokeStyle = L; g.lineWidth = Math.max(0.7, 2.6 / z); g.beginPath(); g.ellipse(x, y, w, w * 0.45, 0, 0, 7); g.fill(); g.stroke(); continue; }
      g.strokeStyle = z > 5 ? 'rgba(60,30,10,.45)' : 'rgba(40,22,10,.8)'; g.lineWidth = Math.max(0.6, 2.2 / z); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r.l * U / z / 2, y - (3 + 60 * r.c) / z, x + r.l * U / z, y); g.stroke();
    }
    /* avisos en el suelo, donde va a caer la mano */
    for (const o of golpes) if (o.tapa) { const u = tope((t - o.T + o.av) / o.av, 0, 1); if (t - o.T < GOLPE && fase === 'corre') for (const s of o.tapa) blanco(s, u); }
    /* de lejos a cerca: trigo, lados, forzuos y el zagal */
    const cosas = []; espiga = espiga || haceEspiga();
    for (let i = 0; i < 26; i++) { const z = lejos(i * 0.4, 10.4); cosas.push([z, () => { const h = 0.62 * K / z, w = h * 0.75; for (const l of [-1, 1]) for (const a of [0.2, 0.75]) g.drawImage(espiga, X(l * (R + a), z) - w / 2, Y(z) - h * (a > 0.5 ? 1.12 : 0.96), w, h); }]); }
    for (let i = 0; i < 8; i++) { const z = lejos(i * 1.75, 14); for (const l of [-1, 1]) { const n = LADOS[(i + (l > 0 ? 3 : 0)) % 8], im = foto('mz-' + n); if (im) cosas.push([z, () => planta(im, l * (R + (n === 'muro' ? 2.0 : 2.7)), z, MIDE[n], l > 0)]); } }
    for (const o of golpes) { const z = lejania(o); if (z > 0.5 && z < 11) for (const l of o.lados) cosas.push([z, () => forzuo(o, l, z)]); }
    cosas.push([1, zagal]); cosas.sort((a, b) => b[0] - a[0]); for (const c of cosas) c[1]();
    for (const o of golpes) if (o.da) for (const l of o.lados) if (o.da[l]) brazo(o, l, lejania(o));
    for (const m of motas) { g.save(); g.globalAlpha = Math.min(1, (1 - m.t / m.dura) * 3); g.translate(m.x, m.y); g.rotate(m.t * m.giro); estrella(m.r); g.restore(); }
    if (fase === 'llega') { g.fillStyle = `rgba(255,246,224,${tope(tf / 0.9, 0, 1)})`; g.fillRect(-20, -20, W + 40, H + 40); }
  }
  function estrella(r) { g.fillStyle = '#ffd23d'; g.strokeStyle = L; g.lineWidth = r * 0.28; g.beginPath(); for (let i = 0; i < 10; i++) { const v = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(i * 0.6283) * v, Math.sin(i * 0.6283) * v); } g.closePath(); g.stroke(); g.fill(); }
  function blanco(s, u) {
    const x = X(s, 1), y = pie + 2, w = U * 0.46, h = w * 0.36; g.fillStyle = `rgba(120,10,20,${0.16 + 0.34 * u})`; g.beginPath(); g.ellipse(x, y, w * (0.45 + 0.55 * u), h * (0.45 + 0.55 * u), 0, 0, 7); g.fill();
    g.strokeStyle = '#b3122a'; g.lineWidth = 3.5; g.setLineDash([9, 7]); g.lineDashOffset = -tf * 40; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.stroke(); g.setLineDash([]);
  }
  const sitio = () => R + 0.62, escala = z => 2.0 * K / 439 / z;
  function forzuo(o, l, z) {
    const u = t - o.T, mio = o.da && o.da[l], k = !mio || u < -o.av * 0.8 ? 0 : u < 0 ? 1 : u < GOLPE + 0.06 ? 2 : 3, im = foto('mz-forzuo-' + (k + 1)); if (!im) return;
    const m = FZ[k], s = escala(z), tem = k === 1 ? Math.sin(t * 60) * 1.5 : 0; g.save(); g.translate(X(l * sitio(z), z) + tem, Y(z)); g.scale(-l * s, s); g.drawImage(im, -m[2], -m[1], m[0], m[1]); g.restore();
    if (mio && u < 0) {                                // rayos de aviso
      const y = Y(z) - 460 * s, x = X(l * sitio(z), z), r = Math.max(17, 66 * s) * (1 + 0.18 * Math.sin(t * 26)); g.strokeStyle = L; g.lineCap = 'round';
      for (const [c, w] of [[L, 0.42], ['#ffd23d', 0.22]]) { g.strokeStyle = c; g.lineWidth = r * w; for (const a of [-0.65, 0, 0.65]) { g.beginPath(); g.moveTo(x + Math.sin(a) * r * 0.55, y - Math.cos(a) * r * 0.55); g.lineTo(x + Math.sin(a) * r * 1.35, y - Math.cos(a) * r * 1.35); g.stroke(); } }
    }
  }
  function brazo(o, l, z) {                             // el brazo se estira desde el hombro hasta el sitio al que pega; la mano crece al acercarse
    const u = t - o.T; if (u < 0 || u > GOLPE + 0.06 || z < 0.5) return; const im = foto('mz-mano'); if (!im) return;
    const s = escala(z), a = u < 0.07 ? u / 0.07 : u > GOLPE - 0.04 ? Math.max(0.15, 1 - (u - GOLPE + 0.04) / 0.1) : 1, f = 1 - (1 - a) * (1 - a);
    const x0 = X(l * sitio(z), z) - l * (330 - 250) * s, y0 = Y(z) - (439 - 157) * s, ls = o.da[l] === 'largo' ? 0 : l;
    const x1 = mezcla(x0 - l * 60 * s, X(ls, 1) + l * U * 0.2, f), y1 = mezcla(y0, pie - alto * 0.55, f), ang = Math.atan2(y1 - y0, (x1 - x0) * -l), e = mezcla(s, U * 1.3 / 291, f), w0 = 62 * s, w1 = 50 * e, nx = Math.sin(ang), ny = Math.cos(ang);
    const P = (x, y, w, v) => [x + l * nx * w * v, y + ny * w * v]; g.fillStyle = PIEL; g.strokeStyle = L; g.lineWidth = Math.max(3, 8 * s); g.lineCap = 'butt';
    const A = P(x0, y0, w0, 1), B = P(x1, y1, w1, 1), C = P(x1, y1, w1, -1), D = P(x0, y0, w0, -1);
    g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.lineTo(...C); g.lineTo(...D); g.closePath(); g.fill(); g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.moveTo(...C); g.lineTo(...D); g.stroke();
    if (a === 1 && u < 0.2) { g.strokeStyle = 'rgba(255,246,224,.85)'; g.lineWidth = 4; g.lineCap = 'round'; for (const v of [1.5, 2.1]) { g.beginPath(); g.moveTo(...P(mezcla(x0, x1, 0.45), mezcla(y0, y1, 0.45), w1, -v)); g.lineTo(...P(mezcla(x0, x1, 0.85), mezcla(y0, y1, 0.85), w1, -v)); g.stroke(); } }
    g.save(); g.translate(x1, y1); g.scale(-l * e, e); g.rotate(ang * 0.8); g.drawImage(im, -72, -150, 291, 230); g.restore();
  }
  function muneco(k, x, y, h, gira = 0) { const im = foto('av-yo-' + (k + 1)), m = YO[k], s = h / 628; if (!im) return; g.save(); g.translate(x, y); g.rotate(gira); g.scale(s, s); g.drawImage(im, -m[2], -m[3], m[0], m[1]); g.restore(); }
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
    if (en) { const s = Math.max(W / 941, H / 1672), w = 941 * s, h = 1672 * s; g.drawImage(en, (W - w) / 2, Math.max(H - h, ap ? -205 * s : (H - h) * 0.5), w, h); }
    const suelo = H * (ap ? 0.95 : 0.66), hm = ap ? H * 0.86 : Math.min(H * 0.44, W * 0.95), xm = W * (ap ? 0.66 : 0.66), v = tope(u / 1.5, 0, 1), x = mezcla(W * (ap ? 0.38 : 0.3), xm - hm * 0.42, v), hz = mezcla(alto * 1.15, hm * 0.66, v), y = mezcla(H * 1.12, suelo + H * 0.015, 1 - (1 - v) * (1 - v));
    if (mo) { const w = hm * mo.naturalWidth / mo.naturalHeight, b = Math.sin(u * 7) * 0.025; g.fillStyle = 'rgba(40,22,8,.3)'; g.beginPath(); g.ellipse(xm, suelo, w * 0.44, hm * 0.03, 0, 0, 7); g.fill(); g.save(); g.translate(xm, suelo); g.rotate(b); g.scale(1, 1 + Math.sin(u * 7) * 0.008); g.drawImage(mo, -w / 2, -hm, w, hm); g.restore(); }
    g.fillStyle = 'rgba(40,22,8,.3)'; g.beginPath(); g.ellipse(x, y + 2, hz * 0.3, hz * 0.05, 0, 0, 7); g.fill(); const [k, b] = zancada(tf * 9); if (v < 1) muneco(k, x, y - b * hz * 0.05, hz); else muneco(0, x, y - Math.abs(Math.sin(u * 6)) * hz * 0.09, hz);
    if (u > 1.4) for (let i = 0; i < 7; i++) { const c = ((u - 1.4) * 0.45 + i / 7) % 1; if (u - 1.4 < i * 0.12) continue; g.save(); g.globalAlpha = Math.min(1, (1 - c) * 3); g.translate(mezcla(x, xm, 0.3) + Math.sin(i * 2.4 + c * 5) * hm * 0.1, suelo - hm * (0.62 + c * 0.5)); corazon(hm * (0.035 + 0.012 * (i % 3))); g.restore(); }
    if (u < 0.5) { g.fillStyle = `rgba(255,246,224,${1 - u / 0.5})`; g.fillRect(0, 0, W, H); }
  }
  function corazon(r) { g.fillStyle = '#e0202f'; g.strokeStyle = L; g.lineWidth = r * 0.3; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, r); g.bezierCurveTo(-r * 1.9, -r * 0.3, -r * 0.8, -r * 1.6, 0, -r * 0.5); g.bezierCurveTo(r * 0.8, -r * 1.6, r * 1.9, -r * 0.3, 0, r); g.closePath(); g.stroke(); g.fill(); }

  function mide() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w || !h) return; const a = Math.round(w * d), b = Math.round(h * d); if (lienzo.width !== a || lienzo.height !== b) { lienzo.width = a; lienzo.height = b; }
    W = w; H = h; cx = W / 2; const ap = W > H; hor = H * (ap ? 0.4 : 0.37); pie = H * (ap ? 0.95 : 0.815); alto = ap ? Math.min(H * 0.42, W * 0.25) : Math.min(H * 0.2, W * 0.42); U = ap ? Math.min(W * 0.17, H * 0.36) : W * 0.25; K = alto / 1.7;
  }
  function tic(n) { if (!vivo) return; let d = Math.min(0.1, (n - antes) / 1000 || 0); antes = n; mide(); for (; d > 0; d -= 1 / 60) paso(Math.min(d, 1 / 60)); pinta(); requestAnimationFrame(tic); }
  function abre() {
    if (vivo) return; vivo = true; mejor = store.get('moza', 0) || 0; q('#mz-hud').classList.remove('hidden'); q('#s-moza').classList.remove('fin'); limpia(); q('#mz-va').style.width = 0; fase = 'espera'; tf = 0;
    ['cielo', 'pueblo', 'muro', 'olivo', 'vina', 'mano', 'entrada', 'moza', 'forzuo-1', 'forzuo-2', 'forzuo-3', 'forzuo-4'].forEach(n => foto('mz-' + n)); [1, 2, 3, 4].forEach(i => foto('av-yo-' + i));
    cartel('A por la moza', 'Al zagal le pica la chucha y tira pa\' Minaya a por su moza. Los forzuos no quieren que se lleven a sus zagalas: esquiva las guantás.' + (mejor && mejor < 100 ? ` Lo más lejos: ${mejor} %.` : ''), '¡A por ella!'); antes = performance.now(); requestAnimationFrame(tic);
  }
  function cierra() { vivo = false; fase = 'nada'; }

  /* botones, o deslizar el dedo a un lado */
  const sec = q('#s-moza'); let dedo = null;
  q('#mz-ya').onclick = empieza; q('#mz-salir').onclick = () => show('minis');
  sec.addEventListener('pointerdown', ev => { if (ev.target.closest('.av-cartel')) return; ev.preventDefault(); const b = ev.target.closest('.mz-bot'); if (b) mueve(b.id === 'mz-izq' ? -1 : 1); else dedo = { id: ev.pointerId, x: ev.clientX }; });
  sec.addEventListener('pointermove', ev => { if (!dedo || ev.pointerId !== dedo.id) return; const d = ev.clientX - dedo.x; if (Math.abs(d) > 32) { mueve(d < 0 ? -1 : 1); dedo = null; } });
  for (const n of ['pointerup', 'pointercancel']) sec.addEventListener(n, () => { dedo = null; }); sec.addEventListener('contextmenu', ev => ev.preventDefault());
  window.addEventListener('keydown', ev => { if (!vivo) return; if (ev.code === 'ArrowLeft') mueve(-1); else if (ev.code === 'ArrowRight') mueve(1); });
  return { pantalla(id) { if (id === 'moza') abre(); else if (vivo) cierra(); },
    _: { paso, pinta, mide, mueve, empieza, llega, GOLPE, DURA, para: () => { vivo = false; }, sigue: () => { vivo = true; }, pon: o => { if (o.t != null) { t = o.t; dist = t * VEL; golpes = []; sig = t + 2; } if (o.vidas) { vidas = o.vidas; hud(); } }, get est() { return { fase, t, tf, vidas, yo, golpes, libra, W, H }; } } };   // para las pruebas
})();

/* Créditos jugables: el personaje corre, se salta tocando y van pasando los títulos.
   Toque corto = saltico; toque largo = salto grande. La velocidad no cambia nunca y aquí no se pierde.

   PARA CAMBIAR LOS TÍTULOS: la lista TITULOS, en el orden en que salen (c = cargo, n = nombre).
   LOS DIBUJOS: img/cr-*.webp. El fondo va en capas (cielo, sol, tierra, trigo) y cada una corre a lo suyo. */
const TITULOS = [
  { c: 'Diseño de personajes', n: 'MOCHILO' },
  { c: 'Diseño artístico', n: 'MOCHILO' },
  { c: 'Mecánicas de juego', n: 'MOCHILO' },
  { c: 'Diseño de preguntas', n: 'MOCHILO' },
  { c: 'Transiciones de menús', n: 'MOCHILO' },
  { c: 'Un plato de tajás', n: 'MOCHILO' },
  { c: 'Diseño de experiencia', n: 'MOCHILO' },
  { c: '', n: 'PCM Electronics 2026' }
];
/* Posturas: f = dónde cae la faja (el centro del cuerpo) a lo ancho; e = ajuste de tamaño; s = cuánto se levanta del suelo.
   YO = el salto (la primera es también la zancada). CORRE = la carrera, con las piernas de la primera giradas por la cadera. */
const YO = [
  { img: 'img/cr-yo-1.webp', f: 0.446, e: 1 },     // zancada (no sale en el salto)
  { img: 'img/cr-yo-2.webp', f: 0.436, e: 1 },     // despegue
  { img: 'img/cr-yo-3.webp', f: 0.436, e: 1 },     // en el aire
  { img: 'img/cr-yo-4.webp', f: 0.37, e: 0.87 }    // aterrizaje
];
const CORRE = [
  { img: 'img/cr-yo-1.webp', f: 0.446, e: 1, s: 0.07 },
  { img: 'img/cr-corre-1.webp', f: 0.447, e: 1, s: 0.03 },
  { img: 'img/cr-corre-2.webp', f: 0.447, e: 1, s: 0 },
  { img: 'img/cr-corre-3.webp', f: 0.447, e: 1, s: 0 }
];
/* El obstáculo es la cepa. an y al = tamaño respecto a la altura del personaje; 'largo' = pide el salto grande */
const CEPA = 'img/cr-cepa.webp';
const OBJETOS = [
  { img: CEPA, an: 0.62, al: 0.48 },
  { img: CEPA, an: 0.76, al: 0.59 },
  { img: CEPA, an: 1.08, al: 0.84, largo: 1 },
  { img: CEPA, an: 0.64, al: 0.5, veces: 2, largo: 1 }
];

const Creditos = (function () {
  /* Todo se mide en "alturas de personaje" (k píxeles) para que se juegue igual en cualquier pantalla */
  const VEL = 2.3, SALTO = 4.6, PESO = 11, FLOTA = 5, APRETAR = 0.38, X = 0.2;
  const ENTRA = 1.1, QUIETO = 2, SALE = 0.9, POR_TANDA = 3, CAE = 0.2;
  const caja = document.querySelector('#s-credits'), lienzo = document.querySelector('#cr-lienzo'), g = lienzo.getContext('2d');
  const tit = document.querySelector('#cr-tit'), ayuda = document.querySelector('#cr-ayuda'), cuenta = document.querySelector('#cr-cuenta');
  let tAyuda, W = 0, H = 0, k = 100, suelo = 0, vivo = false, antes = 0, mejor = 0;
  let y, vy, aire, apretao, tApr, golpe, pasos, camino, objs, saltaos, fase, tf, turno, quedan, hueco, ultimo, aprendido;

  const fotos = {};
  const foto = src => { if (!src) return null; let i = fotos[src]; if (!i) { i = fotos[src] = new Image(); i.src = src; } return i.complete && i.naturalWidth ? i : null; };
  const CIELO_H = 'img/cr-cielo-h.webp', CIELO_V = 'img/cr-cielo-v.webp', SOL = 'img/cr-sol.webp', TIERRA = 'img/cr-tierra.webp', TRIGO = 'img/cr-trigo.webp', CAMINO = 'img/cr-camino.webp';
  let motas = [], llega = 9, tMota = 0;                              // polvo, estrellas y confeti

  function empieza() {
    y = vy = tApr = golpe = pasos = camino = saltaos = turno = hueco = 0; aire = apretao = aprendido = false; objs = []; ultimo = -1; motas = []; llega = 9;
    clearTimeout(tAyuda); ayuda.classList.remove('fuera'); marca(); titulo();
  }
  const ancho = () => W / k;                                        // lo que se ve, en alturas
  const anchoDe = o => o.an * (o.veces || 1);
  function marca() { cuenta.textContent = saltaos + (mejor > saltaos ? ' · récord ' + mejor : ''); }

  /* ----- títulos ----- */
  function titulo() {
    const t = TITULOS[turno % TITULOS.length]; turno++;
    const b = tit.querySelector('b'); let i = 0;
    tit.querySelector('small').textContent = t.c; b.textContent = '';
    t.n.split(' ').forEach((p, j) => { if (j) b.append(' '); const s = document.createElement('span'); for (const l of p) { const c = document.createElement('i'); c.textContent = l; c.style.setProperty('--i', i++); s.append(c); } b.append(s); });
    tit.setAttribute('aria-label', (t.c ? t.c + ': ' : '') + t.n); tit.classList.toggle('fin', !t.c); tit.classList.remove('ya');
    fase = 'entra'; tf = 0; ponTitulo();
  }
  function ponTitulo() {
    let x = 0;                                                       // 0 = centro, 1 = fuera por la derecha, -1 = fuera por la izquierda
    if (fase === 'entra') { const u = Math.min(1, tf / ENTRA); x = Math.pow(1 - u, 3); }
    else if (fase === 'sale') { const u = Math.min(1, tf / SALE); x = -u * u * u; }
    else if (fase === 'juega') x = -1;
    tit.style.visibility = Math.abs(x) === 1 ? 'hidden' : 'visible';
    tit.style.transform = `translate(-50%,-50%) translateX(${x * 110}vw) rotate(${x * 7}deg) skewX(${x * -9}deg)`;
  }

  /* ----- un paso de juego ----- */
  function paso(d) {
    camino += VEL * d; tf += d;
    if (aire) {
      if (apretao && vy > 0) tApr += d;
      vy -= (apretao && vy > 0 && tApr < APRETAR ? FLOTA : PESO) * d; y += vy * d;
      if (y <= 0) { y = vy = 0; aire = false; llega = 0; SON.toca('toque'); polvo(7); }
    } else { pasos += d; llega += d; if ((tMota -= d) < 0) { tMota = 0.14; polvo(1); } }
    if (golpe > 0) golpe -= d;

    const yo = X * ancho();
    for (const o of objs) {
      o.x -= VEL * d;
      const a = anchoDe(o.t);
      if (!o.dado && golpe <= 0 && o.x < yo + 0.17 && o.x + a > yo - 0.17 && y < o.t.al * 0.78 && o.x + a * 0.88 > yo - 0.17 && o.x + a * 0.12 < yo + 0.17) {
        o.dado = true; golpe = 1.1; if (saltaos > mejor) { mejor = saltaos; store.set('creditos', mejor); }
        saltaos = 0; marca(); SON.toca('marca'); buzz(60); estrellas();
      }
      if (!o.pasao && o.x + a < yo - 0.17) { o.pasao = true; if (!o.dado) { saltaos++; marca(); SON.toca('moneda'); } }
    }
    objs = objs.filter(o => o.x + anchoDe(o.t) > -0.3);

    if (fase === 'entra' && tf >= ENTRA) { fase = 'quieto'; tf = 0; tit.classList.add('ya'); confeti(); }
    else if (fase === 'quieto' && tf >= QUIETO) { fase = 'sale'; tf = 0; quedan = POR_TANDA; hueco = 0.2; }
    else if (fase === 'sale' && tf >= SALE) { fase = 'juega'; }
    if (fase === 'sale' || fase === 'juega') {
      if (quedan > 0) { hueco -= d; if (hueco <= 0) pone(); }
      // El título sale cuando al último objeto le queda menos camino que lo que tarda él en llegar al centro
      else if (fase === 'juega' && !objs.some(o => o.x + anchoDe(o.t) + 0.3 > VEL * ENTRA)) titulo();
    }
    ponTitulo();
    for (const m of motas) { m.t += d; m.x += (m.vx - (m.suelo ? VEL : 0)) * d; m.y += m.vy * d; m.vy -= m.g * d; }
    motas = motas.filter(m => m.t < m.dura);
  }
  /* ----- adornos: todo en alturas de personaje, x desde la izquierda e y desde el suelo ----- */
  const az = (a, b) => a + Math.random() * (b - a);
  function polvo(n) { for (let i = 0; i < n; i++) motas.push({ tipo: 'polvo', suelo: 1, x: X * ancho() + az(-0.28, n > 1 ? 0.25 : -0.1), y: 0.03, vx: VEL * 0.55 + (n > 1 ? az(-0.9, 0.9) : 0), vy: az(0.15, 0.6), g: 0.5, r: az(0.05, 0.1), t: 0, dura: az(0.35, 0.6) }); }
  function estrellas() { for (let i = 0; i < 6; i++) motas.push({ tipo: 'estrella', x: X * ancho(), y: 0.95, vx: az(-1.4, 1.4), vy: az(0.6, 2.2), g: 4, r: az(0.07, 0.12), t: 0, dura: 0.9, c: '#ffd23d' }); }
  function confeti() {
    const cx = ancho() / 2, cy = (suelo - tit.offsetTop) / k, an = tit.offsetWidth / k / 2, col = ['#bf0d22', '#ffd23d', '#5e9a2a', '#fff6e0', '#6b3fa0', '#f28a1c'];
    for (let i = 0; i < 46; i++) { const l = i % 2 ? 1 : -1; motas.push({ tipo: 'papel', x: cx + l * an * az(0.6, 1), y: cy + az(-0.2, 0.3), vx: l * az(0.1, 1.7), vy: az(0.8, 3.1), g: 3.1, r: az(0.05, 0.09), t: 0, dura: az(1.3, 2.1), c: col[i % 6], giro: az(4, 11) }); }
  }
  function adornos(detras) {
    for (const m of motas) {
      if ((m.tipo === 'polvo') !== detras) continue;
      const x = m.x * k, yy = suelo - m.y * k, r = m.r * k, v = 1 - m.t / m.dura;
      g.save(); g.translate(x, yy); g.globalAlpha = Math.min(1, v * 2);
      if (m.tipo === 'polvo') { g.globalAlpha = v * 0.75; g.fillStyle = '#fbe3a6'; g.beginPath(); g.arc(0, 0, r * (1.6 - v), 0, 7); g.fill(); }
      else if (m.tipo === 'papel') { g.rotate(m.t * m.giro); g.scale(1, Math.cos(m.t * m.giro * 1.3)); g.fillStyle = m.c; g.fillRect(-r, -r * 0.6, r * 2, r * 1.2); }
      else { g.rotate(m.t * 6); g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(i * 0.6283) * q, Math.sin(i * 0.6283) * q); } g.closePath(); g.fillStyle = m.c; g.fill(); g.lineWidth = k * 0.02; g.strokeStyle = L; g.stroke(); }
      g.restore();
    }
  }
  function pone() {
    const faciles = turno <= 1 ? OBJETOS.filter(o => !o.largo) : OBJETOS;   // la primera tanda, para aprender
    let i; do i = Math.floor(Math.random() * faciles.length); while (i === ultimo && faciles.length > 1); ultimo = i;
    objs.push({ t: faciles[i], x: ancho() + 0.1 });
    quedan--; hueco = 1.75 + Math.random() * 0.8 + anchoDe(faciles[i]) / VEL;
  }
  function aprieta() {
    if (!vivo) return; apretao = true;
    if (!aire) { aire = true; vy = SALTO; tApr = 0; SON.toca('salto'); if (!aprendido) { aprendido = true; tAyuda = setTimeout(() => ayuda.classList.add('fuera'), 2500); } }
  }
  const suelta = () => { apretao = false; };

  /* ----- pintar ----- */
  const L = '#17100b';
  function repite(src, x0, arriba, alto, vel) {                      // una tira que se repite sin fin
    const im = foto(src); if (!im) return;
    const an = im.naturalWidth * alto / im.naturalHeight; let x = -((camino * k * vel + x0 * an) % an);
    for (; x < W; x += an) g.drawImage(im, x, arriba, an + 1, alto);
  }
  function paisaje() {
    const pie = W < H, e = Math.max(W / 2000, Math.min(H, W * 1.15) / 900);   // e = píxeles por punto del dibujo original
    const trigo = suelo - k * (pie ? 0.75 : 0.5), tierra = trigo - 346 * e, cielo = tierra + 210 * e;
    g.fillStyle = '#a5e4fd'; g.fillRect(0, 0, W, H);
    const im = foto(pie ? CIELO_V : CIELO_H), al = Math.max(cielo, im ? W * 1.5 * im.naturalHeight / im.naturalWidth : 0);
    repite(pie ? CIELO_V : CIELO_H, 0, cielo - al, al, 0.05);
    const sol = foto(SOL), t = k * 1.5; if (sol) { g.save(); g.translate(W * (pie ? 0.76 : 0.72), pie ? H * 0.17 : t * 0.45); g.rotate(camino * 0.05); g.drawImage(sol, -t / 2, -t / 2, t, t); g.restore(); }
    repite(TIERRA, 0.35, tierra, 490 * e, 0.16);
    repite(TRIGO, 0, trigo, 464 * e, 0.42);
    if (trigo + 464 * e < H) { g.fillStyle = '#ffc91a'; g.fillRect(0, trigo + 464 * e - 1, W, H); }
    const ca = pie ? k * 0.8 : (H - suelo) * 1.24; repite(CAMINO, 0, suelo - ca * 0.2, ca, 1);
  }
  function delante() {                                               // en vertical, trigo por delante del camino
    if (W >= H) return; const e = W * 1.15 / 620, y0 = suelo + k * 0.5; g.save(); g.beginPath(); g.rect(0, y0, W, H); g.clip(); repite(TRIGO, 0.5, y0, 464 * e, 1.3); g.restore();
  }
  function personaje(x) {
    g.fillStyle = 'rgba(60,30,0,.3)'; g.beginPath(); g.ellipse(x, suelo + k * 0.02, k * 0.33 * (1 - Math.min(0.5, y * 0.25)), k * 0.05, 0, 0, 7); g.fill();
    if (golpe > 0 && Math.floor(golpe * 9) % 2) return;              // parpadea al tropezar
    /* Saltando: despegue estirado, en el aire y aterrizaje agachado, que aguanta un poco en el suelo */
    const cae = !aire && llega < CAE, p = aire ? YO[vy > 2.4 ? 1 : vy > -2.2 ? 2 : 3] : cae ? YO[3] : CORRE[Math.floor(pasos * 13) % 4], im = foto(p.img); if (!im) return;
    const bota = p.s || 0, al = im.naturalHeight / 418 * p.e * k * 1.04, an = al * im.naturalWidth / im.naturalHeight;
    const aplasta = cae ? 1 - Math.sin(llega / CAE * Math.PI) * 0.12 : aire && vy > 2.4 ? 1.07 : 1;
    g.save(); g.translate(x, suelo + k * 0.03 - (y + bota) * k); g.rotate(aire ? Math.max(-0.2, Math.min(0.1, -vy * 0.05)) : 0); g.scale(2 - aplasta, aplasta);
    g.drawImage(im, -an * p.f, -al, an, al); g.restore();
  }
  function pinta() {
    paisaje();
    for (const o of objs) {
      const im = foto(o.t.img); if (!im) continue;
      for (let i = 0; i < (o.t.veces || 1); i++) {
        const px = (o.x + i * o.t.an) * k; g.fillStyle = 'rgba(60,30,0,.28)'; g.beginPath(); g.ellipse(px + o.t.an * k / 2, suelo + k * 0.02, o.t.an * k * 0.45, k * 0.05, 0, 0, 7); g.fill();
        g.drawImage(im, px, suelo - (o.t.al - 0.05) * k, o.t.an * k, o.t.al * k);
      }
    }
    adornos(true); personaje(X * W); delante(); adornos(false);
  }

  /* ----- en marcha ----- */
  function mide() {
    const w = caja.clientWidth, h = caja.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w || !h) return;
    const f = lienzo.width !== Math.round(w * d) || lienzo.height !== Math.round(h * d);
    if (f) { lienzo.width = Math.round(w * d); lienzo.height = Math.round(h * d); g.setTransform(d, 0, 0, d, 0, 0); }
    W = w; H = h; k = Math.min(h * 0.26, w * 0.26, 200); suelo = h * (w > h ? 0.85 : 0.78);
  }
  function tic(t) {
    if (!vivo) return; let d = Math.min(0.1, (t - antes) / 1000 || 0); antes = t; mide();
    for (; d > 0; d -= 1 / 60) paso(Math.min(d, 1 / 60));
    pinta(); requestAnimationFrame(tic);
  }
  function abre() { if (vivo) return; mejor = store.get('creditos', 0) || 0; vivo = true; mide(); empieza(); [CIELO_H, CIELO_V, SOL, TIERRA, TRIGO, CAMINO, CEPA].concat(YO.concat(CORRE).map(p => p.img)).forEach(foto); antes = performance.now(); requestAnimationFrame(tic); }
  function cierra() { if (vivo && saltaos > mejor) store.set('creditos', saltaos); vivo = apretao = false; }

  caja.addEventListener('pointerdown', e => { e.preventDefault(); aprieta(); });
  ['pointerup', 'pointercancel', 'blur'].forEach(n => window.addEventListener(n, suelta));
  caja.addEventListener('contextmenu', e => e.preventDefault());     // que la pulsación larga no saque menús
  window.addEventListener('keydown', e => { if (vivo && (e.code === 'Space' || e.code === 'ArrowUp')) { e.preventDefault(); if (!e.repeat) aprieta(); } });
  window.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowUp') suelta(); });

  return { abre, cierra, _: { paso, pinta, mide, aprieta, suelta, para: () => { vivo = false; }, sigue: () => { vivo = true; },
    get est() { return { y, aire, fase, tf, objs, saltaos, golpe, ancho: ancho(), k, X, VEL }; } } };   // para las pruebas
})();

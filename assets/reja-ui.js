/* TIRO DE REJA: el minijuego. 1) trazas un arco con el dedo (inclinación); 2) tocas cuando la barra está arriba (fuerza).
   Tres tiros y vale el mejor. La física está en reja.js. LOS DIBUJOS: img/tr-*.webp.
   PARA CAMBIAR LA DIFICULTAD: BARRA (segundos que tarda en subir, del primer tiro al tercero) y PICO (más alto = menos rato arriba). */
const Tiro = (function () {
  const TIROS = 3, BARRA = [1.0, 0.85, 0.72], PICO = 1.7, CADA = 5;
  /* posturas: ancho, alto y centro de los pies en el dibujo original */
  const GENTE = {
    a: { n: 'El Ceñúo', p: [[338, 535, 135], [621, 508, 335], [519, 503, 185], [438, 488, 164]] },
    b: { n: 'El Bigotes', p: [[330, 588, 170], [590, 542, 345], [451, 559, 182], [432, 538, 216]] }
  };
  const U = 2.2 / 560, ATRAS = 1.2;                    // metros por punto de dibujo · dónde pisa, para que la mano quede en la raya
  const q = s => document.querySelector(s), az = (a, b) => a + Math.random() * (b - a), mezcla = (a, b, u) => a + (b - a) * u, tope = (v, a, b) => Math.min(b, Math.max(a, v));
  const lienzo = q('#tr-lienzo'), g = lienzo.getContext('2d'), fotos = {}, L = '#17100b';
  const foto = n => { let i = fotos[n]; if (!i) { i = fotos[n] = new Image(); i.src = 'img/tr-' + n + '.webp'; } return i.complete && i.naturalWidth ? i : null; };
  const num = d => d.toFixed(2).replace('.', ',');

  let quien = store.get('reja_quien', 'a'), mote = store.get('reja_mote', '') || me.name || '';
  if (!GENTE[quien]) quien = 'a';
  let vivo = false, antes = 0, W = 1, H = 1, z0 = 80, cam = { x: 0, z: 80, v: 80 }, resto = 0, techo = 0;
  let fase = 'nada', tf = 0, tiro = 0, serie = [], ang = 45, fza = 0, bar = 0, s = null, dedo = null, tiembla = 0, marcaMia = 0, vez = 0, contado = '';

  const depie = window.matchMedia('(orientation:portrait)');      // solo se juega tumbao: de pie, aviso y la partida se para
  const giro = si => { try { if (window.Android && Android.horizontal) Android.horizontal(si); } catch (err) {} };

  /* ----- marcas de este móvil y de todos ----- */
  const local = () => store.get('reja_local', []) || [];
  let id = store.get('reja_id', null); if (!id) { id = rnd() + rnd(); store.set('reja_id', id); }
  const mejorDe = m => local().reduce((v, r) => r.m.toLowerCase() === m.toLowerCase() ? Math.max(v, r.d) : v, 0);
  function apuntaLocal(r) {
    const l = local(), i = l.findIndex(x => x.m.toLowerCase() === r.m.toLowerCase());
    if (i >= 0) { if (l[i].d >= r.d) return; l.splice(i, 1); }
    l.push(r); l.sort((a, b) => b.d - a.d); store.set('reja_local', l.slice(0, 20));
  }
  async function pide(op) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
    try { const r = await fetch(ONLINE.url + '/api/reja', { cache: 'no-store', signal: c.signal, ...op }); return r.ok ? await r.json() : { mal: r.status }; } catch (e) { return null; } finally { clearTimeout(t); }
  }
  /* lo que no se puede mandar (sin internet) se guarda y sale la próxima vez */
  let enviando = null;
  const manda = () => enviando || (enviando = (async () => {
    let ult = null;
    for (;;) {
      const [r] = store.get('reja_pend', []) || []; if (!r) break;
      const x = await pide({ method: 'POST', body: JSON.stringify({ id, ...r }) });
      if (!x || x.mal === 429 || x.mal >= 500 || x.mal === 404) { ult = null; break; }
      store.set('reja_pend', (store.get('reja_pend', []) || []).slice(1)); if (!x.mal) ult = x;
    }
    return ult;
  })().finally(() => { enviando = null; }));
  function cierraSerie() {                             // apunta el mejor tiro de la tanda
    const b = serie.reduce((m, r) => !m || r.d > m.d ? r : m, null); serie = [];
    if (!b) return null;
    const antes = mejorDe(mote); apuntaLocal({ m: mote, p: quien, d: b.d });
    if (b.d > antes) { const l = store.get('reja_pend', []) || []; l.push({ mote, p: quien, a: b.a, f: b.f }); store.set('reja_pend', l.slice(-10)); }
    return { d: b.d, antes };
  }

  /* ----- elegir jugador ----- */
  function pintaElige() {
    q('#tr-gente').innerHTML = Object.keys(GENTE).map(k => `<button class="tr-tio${k === quien ? ' sel' : ''}" data-k="${k}" aria-pressed="${k === quien}"><img src="img/tr-${k}-1.webp" alt=""><b>${GENTE[k].n}</b></button>`).join('');
    q('#tr-gente').querySelectorAll('button').forEach(b => b.onclick = () => { quien = b.dataset.k; store.set('reja_quien', quien); SON.toca('marca'); pintaElige(); });
    const i = q('#tr-mote'); if (document.activeElement !== i) i.value = mote;
  }
  q('#tr-mote').oninput = ev => { mote = ev.target.value.trim(); };
  q('#tr-jugar').onclick = () => {
    mote = q('#tr-mote').value.trim().slice(0, 14);
    if (!mote) { toast('Ponte un mote, zagal'); q('#tr-mote').focus(); return; }
    store.set('reja_mote', mote); q('#tr-mote').blur(); show('reja');
  };
  q('#tr-ver').onclick = () => show('rejatop');

  /* ----- ranking ----- */
  let hoja = 'todos', puesto = null;
  async function pintaTop() {
    document.querySelectorAll('#tr-hojas button').forEach(b => b.classList.toggle('sel', b.dataset.v === hoja));
    const caja = q('#tr-top'), v = ++vez;
    const lista = (l, yo) => l.length ? l.map((r, i) => `<div class="tr-fila${yo(r, i) ? ' yo' : ''}"><i>${i + 1}</i><img src="img/tr-${r.p === 'b' ? 'b' : 'a'}-1.webp" alt=""><span>${esc(r.m)}</span><b>${num(r.d)} m</b></div>`).join('') : '<p class="muted center">Aún no hay ninguna marca. ¡Estrénalo tú!</p>';
    if (hoja === 'movil') { caja.innerHTML = lista(local(), () => false); rieles(); return; }
    caja.innerHTML = '<p class="muted center">Preguntando por las marcas…</p>';
    const env = await manda(); const r = env || await pide(); if (v !== vez) return;
    if (r && r.puesto) puesto = r.puesto;
    caja.innerHTML = r && r.top ? lista(r.top, (x, i) => i + 1 === puesto && x.m === mote) : '<p class="muted center">No hay manera de llegar al ranking. Mira si tienes internet; tus marcas se guardan y se mandan luego.</p>';
    rieles();
  }
  document.querySelectorAll('#tr-hojas button').forEach(b => b.onclick = () => { hoja = b.dataset.v; pintaTop(); });

  /* ----- la partida ----- */
  const panel = q('#tr-panel'), ayuda = q('#tr-ayuda'), dist = q('#tr-dist b');
  function pon(f) {
    fase = f; tf = 0;
    const t = { apunta: '<b>Inclinación:</b> traza un arco con el dedo', fuerza: '<b>Fuerza:</b> toca cuando la barra esté arriba' }[f];
    ayuda.classList.toggle('hidden', !t); if (t) ayuda.innerHTML = t;
    q('#tr-tiro').textContent = `Tiro ${f === 'cae' || f === 'fin' ? tiro : tiro + 1} de ${TIROS}`;
  }
  function cuenta(d) { const t = num(d); if (t !== contado) dist.textContent = contado = t; }
  function nuevoTiro() { panel.classList.add('hidden'); s = null; dedo = null; resto = 0; cam = { x: 0, z: z0, v: z0 }; cuenta(0); pon('apunta'); }
  function empieza() { tiro = 0; serie = []; marcaMia = mejorDe(mote); q('#tr-mejor').textContent = marcaMia ? 'Tu marca: ' + num(marcaMia) : mote; nuevoTiro(); }
  function cartel(t, p, bs) {
    panel.querySelector('strong').textContent = t; panel.querySelector('p').textContent = p; const c = panel.querySelector('div'); c.innerHTML = '';
    bs.forEach(([n, f], i) => { const b = document.createElement('button'); b.textContent = n; if (!i) b.className = 'big'; b.onclick = f; c.appendChild(b); }); panel.classList.remove('hidden');
  }
  /* el arco del dedo: el punto más alto es la cresta de la parábola, así que tangente = 2 · alto / medio ancho */
  function arco() {
    if (!dedo || dedo.length < 2) return null; const a = dedo[0]; let c = a; for (const p of dedo) if (p.y < c.y) c = p;
    const h = a.y - c.y, m = Math.abs(c.x - a.x); if (h < 12 || Math.hypot(h, m) < 34) return null;
    return tope(Math.atan2(2 * h, m) * 180 / Math.PI, 8, 80);
  }
  const barra = t => { const u = (t / BARRA[Math.min(tiro, TIROS - 1)]) % 2; return Math.pow(u < 1 ? u : 2 - u, PICO); };
  function suelta(t) {
    fza = barra(t); [ang, fza] = REJA.redondo(ang, fza); pon('vuela'); bar = fza; s = REJA.lanza(ang, fza); techo = REJA.mide(ang, fza).alto; SON.toca('salto'); buzz(fza > 0.9 ? [30, 30, 60] : 40);
  }
  function aterriza() {
    const d = REJA.metros(s), clava = Math.atan2(-s.vy, s.vx) > 0.42; s.clava = clava; s.ang = Math.atan2(-s.vy, s.vx); cuenta(d); serie.push({ a: ang, f: fza, d }); tiro++; pon('cae'); tiembla = 0.35; SON.toca('marca'); buzz([70, 30, 40]);
  }
  function comenta(d, f, a) {
    if (a > 62) return 'Pa\' arriba, pa\' arriba… ¡que no es un cohete!'; if (a < 22) return 'Muy rasa: así solo espantas conejos.'; if (f < 0.45) return 'Con más brío, que parece que la has soltao.';
    return d >= 47 ? '¡Qué bestia! Eso no lo ha visto ni el alcalde.' : d >= 40 ? '¡Vaya brazo! Se nota el gazpacho.' : d >= 28 ? 'No está mal, pero queda reja.' : 'Te falta merendar.';
  }
  async function resultado() {
    pon('fin'); const u = serie[serie.length - 1], mejor = Math.max(...serie.map(r => r.d));
    if (tiro < TIROS) { cartel(num(u.d) + ' m', comenta(u.d, u.f, u.a), [['Otro tiro', nuevoTiro]]); return; }
    const r = cierraSerie(), nueva = r.d > r.antes; if (nueva) SON.toca('jota');
    const txt = nueva ? (r.antes ? '¡Marca nueva! ' : '') + 'Tu mejor tiro: ' + num(mejor) + ' m.' : `Lo mejor, ${num(mejor)} m. Tu marca sigue en ${num(r.antes)} m.`;
    const bs = [['Otra tanda', empieza], ['Ranking', () => show('rejatop')], ['Salir', () => show('tiro')]];
    cartel(num(u.d) + ' m', txt, bs);
    if (nueva) { const v = ++vez, x = await manda(); if (v === vez && fase === 'fin' && x && x.puesto) { puesto = x.puesto; panel.querySelector('p').textContent = `${txt} Vas el ${x.puesto}.º en el ranking de todos.`; } }
  }

  function paso(d) {
    tf += d; if (tiembla > 0) tiembla -= d;
    let tz = z0, tx = 0, tv = z0;                    // v: puntos por metro hacia arriba; se encoge lo justo pa' que quepa el arco sin perder el suelo de vista
    if (fase === 'fuerza') bar = barra(tf);
    if (fase === 'vuela') { resto += d; while (resto >= REJA.DT && !s.cae) { resto -= REJA.DT; REJA.paso(s); } cuenta(s.x); if (s.cae) aterriza(); }
    if (s) {
      const min = Math.max(24, W / 32);
      tz = fase === 'vuela' ? tope(H * 0.5 / Math.max(1.5, s.y + 1), min, z0 * 0.75) : z0 * 0.72; tv = fase === 'vuela' ? Math.min(tz, H * 0.58 / (techo + 1)) : tz;
      tx = Math.max(0, s.x - W * 0.27 / cam.z);
      if (fase === 'cae' && tf > 1.5) resultado();
    }
    const k = 1 - Math.exp(-d * (fase === 'vuela' ? 5 : 4)); cam.z += (tz - cam.z) * k * 0.7; cam.x += (tx - cam.x) * (s && fase === 'vuela' ? Math.min(1, k * 1.8) : k); cam.v += (tv - cam.v) * k * 0.7;
  }

  /* ----- pintar ----- */
  const izq = () => Math.max(W * 0.16, z0 * 2.6);      // sitio de la raya de tiro en la pantalla
  const sx = x => izq() + (x - cam.x) * cam.z;
  function mosaico(im, x, y, w, h) {                   // el dibujo repetido y del revés una vez sí y otra no: así no se ve la junta
    let i = Math.floor(-x / w); for (; x + i * w < W; i++) { g.save(); g.translate(x + i * w, y); if (i & 1) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(im, 0, 0, w + 1, h); g.restore(); }
  }
  function letrero(txt, x, y, px, col = L) { g.font = `900 ${px}px "Arial Black",Impact,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(txt, x, y); }
  function reja(x, y, a, largo, ancla) { const im = foto('reja'); if (!im) return; const h = largo * im.naturalHeight / im.naturalWidth * 2.1; g.save(); g.translate(x, y); g.rotate(a); g.drawImage(im, -largo * ancla, -h / 2, largo, h); g.restore(); }
  function pinta() {
    const d = lienzo.width / W; g.setTransform(d, 0, 0, d, 0, 0);
    const z = cam.z, G = H * 0.79, pie = G + H * 0.21 * 0.42, zz = Math.max(z, z0 * 0.55), zc = Math.max(z, z0 * 0.74);   // los carteles y la reja no encogen tanto, pa' que se vean
    const cie = g.createLinearGradient(0, G - H * 2.6, 0, G - H * 0.7); cie.addColorStop(0, '#0b6fc4'); cie.addColorStop(1, '#16a8fd'); g.fillStyle = cie; g.fillRect(0, 0, W, H);
    if (tiembla > 0) g.translate(az(-6, 6) * tiembla * 2, az(-6, 6) * tiembla * 2);
    /* lo de lejos se mueve despacio; el camino, a la par que la reja */
    const lj = foto('lejos'), sl = foto('suelo');
    const e = Math.min(H * 0.79 / 655, W / 620) * (0.82 + 0.18 * Math.min(1, z / z0)); if (e * 1983 < W * 0.5) return;
    if (lj) mosaico(lj, -cam.x * z0 * 0.14, G - 655 * e, 1983 * e, 655 * e);
    g.fillStyle = '#e0803a'; g.fillRect(-9, G, W + 18, H + 99 - G);
    if (sl) mosaico(sl, sx(-9), G - 1, 1983 * (H * 0.21 / 138) * 1.5 * z / z0, H * 0.21 + 2);
    /* raya de tiro y carteles */
    g.strokeStyle = '#fff6e0'; g.lineWidth = Math.max(3, zz * 0.07); g.beginPath(); g.moveTo(sx(0) + 6, G + 5); g.lineTo(sx(0) - 14, H * 0.985); g.stroke();
    const ct = foto('cartel');
    for (let m = CADA; m <= 70; m += CADA) { const x = sx(m); if (x < -80 || x > W + 80 || !ct) continue; const h = zc * 1.75, w = h * 736 / 1386, y = G + H * 0.21 * 0.16 - h; g.drawImage(ct, x - w * 0.49, y, w, h); letrero(m, x + w * 0.01, y + h * 0.213, h * 0.17, '#b3122a'); }
    if (marcaMia > 0) bandera(sx(marcaMia), pie, zc);
    /* el tirador */
    const p = s ? (fase === 'vuela' && s.t < 0.45 ? 2 : 3) : fase === 'fuerza' ? 1 : 0, m = GENTE[quien].p[p], im = foto(quien + '-' + (p + 1)), u = U * zz, X = sx(-ATRAS);
    if (X > -300) {
      g.fillStyle = 'rgba(40,22,8,.3)'; g.beginPath(); g.ellipse(X, pie + 2, zz * 0.75, zz * 0.12, 0, 0, 7); g.fill();
      const resp = p === 0 ? 1 + Math.sin(tf * 3) * 0.008 : 1, tem = p === 1 ? Math.sin(tf * 45) * bar * 1.6 : 0;
      if (im) g.drawImage(im, X - m[2] * u + tem, pie - m[1] * u * resp, m[0] * u, m[1] * u * resp);
    }
    if (s) laReja(pie, zc);
    if (fase === 'apunta') apuntando(pie);
    if (fase === 'fuerza') laBarra(pie);
  }
  function bandera(x, y, k) { if (x < -60 || x > W + 60) return; const h = k * 0.8; g.strokeStyle = L; g.lineWidth = Math.max(2.5, k * 0.05); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke(); g.fillStyle = '#f3c53d'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + h * 0.55, y - h * 0.78); g.lineTo(x, y - h * 0.55); g.closePath(); g.fill(); g.stroke(); }
  function laReja(pie, zz) {
    const x = sx(s.x), y = pie - s.y * cam.v, largo = zz * 1.6;
    if (fase === 'vuela') {
      const u = Math.min(1, s.y / 12); g.fillStyle = `rgba(40,22,8,${0.34 - 0.2 * u})`; g.beginPath(); g.ellipse(x, pie + 3, largo * (0.42 - 0.18 * u), largo * 0.05, 0, 0, 7); g.fill();
      const a = Math.atan2(-s.vy * cam.v, s.vx * cam.z), v = Math.hypot(s.vx, s.vy) * zz * 0.05; g.strokeStyle = 'rgba(255,246,224,.75)'; g.lineWidth = 3; g.lineCap = 'round';
      for (const k of [-0.13, 0.13]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-largo * 1.05, k * largo); g.lineTo(-largo * 1.05 - v, k * largo); g.stroke(); g.restore(); }
      reja(x, y, a, largo, Math.min(1, 0.45 + s.t * 1.6)); return;
    }
    /* en el suelo: si viene picada se clava y cimbrea; si viene rasa, se tumba */
    const t = fase === 'cae' ? tf : 9, cim = Math.sin(t * 38) * 0.09 * Math.exp(-t * 5);
    g.fillStyle = 'rgba(40,22,8,.35)'; g.beginPath(); g.ellipse(x - largo * 0.12, pie + 2, largo * 0.3, largo * 0.06, 0, 0, 7); g.fill();
    if (s.clava) { g.save(); g.beginPath(); g.rect(0, 0, W, pie + 2); g.clip(); reja(x + Math.cos(s.ang) * largo * 0.13, pie + Math.sin(s.ang) * largo * 0.13, s.ang + cim, largo, 1); g.restore(); }
    else reja(x, pie - 3, s.ang * Math.max(0, 1 - t * 4), largo, 1);
    const n = Math.floor(t / 0.13), pv = n < 5 && foto('polvo-' + (n + 1)); if (pv) { const w = zz * 2.5; g.drawImage(pv, x - w / 2, pie + 5 - w * 155 / 240, w, w * 155 / 240); }
    if (n >= 1) { g.strokeStyle = '#b3122a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, pie + 5); g.lineTo(x, pie + H * 0.07); g.stroke(); }
  }
  function apuntando(pie) {
    const a = arco(), x0 = sx(0) - z0 * 0.1, y0 = pie - z0 * 1.2; let pista = a;
    if (!dedo) { pista = 46 + Math.sin(tf * 1.6) * 20; }      // mientras no toca, un arco que sube y baja enseña lo que hay que hacer
    if (pista) {
      const r = Math.min(W - x0 - 20, z0 * 3.4), t = Math.tan(pista * Math.PI / 180), k = Math.min(1, (H * 0.5) / (r * t / 4)); g.fillStyle = dedo ? '#fff6e0' : '#ffd23d'; g.strokeStyle = L; g.lineWidth = 2;
      for (let i = 1; i <= 14; i++) { const u = i / 15 * k, x = x0 + u * r, y = y0 - t * u * r * (1 - u / k); g.beginPath(); g.arc(x, y, Math.max(3, 6 - i * 0.2), 0, 7); g.fill(); g.stroke(); }
    }
    if (dedo && dedo.length > 1) for (const [w, c] of [[13, L], [7, '#ffd23d']]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); dedo.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); }
  }
  function laBarra(pie) {
    const h = Math.min(H * 0.5, z0 * 3), w = Math.max(30, h * 0.17), x = sx(0) + z0 * 0.55, y = pie - z0 * 0.15 - h, r = 9;
    const caja = (X, Y, A, B, R) => { g.beginPath(); g.moveTo(X + R, Y); g.arcTo(X + A, Y, X + A, Y + B, R); g.arcTo(X + A, Y + B, X, Y + B, R); g.arcTo(X, Y + B, X, Y, R); g.arcTo(X, Y, X + A, Y, R); g.closePath(); };
    g.fillStyle = L; caja(x - 5, y - 5, w + 10, h + 10, r + 4); g.fill(); g.fillStyle = '#fdeccb'; caja(x, y, w, h, r); g.fill();
    g.save(); caja(x, y, w, h, r); g.clip(); const gr = g.createLinearGradient(0, y + h, 0, y); gr.addColorStop(0, '#5e9a2a'); gr.addColorStop(0.55, '#ffd23d'); gr.addColorStop(1, '#c20f16'); g.fillStyle = gr; g.fillRect(x, y + h * (1 - bar), w, h * bar);
    g.strokeStyle = 'rgba(23,16,11,.45)'; g.lineWidth = 2; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(x, y + h * i / 5); g.lineTo(x + w * 0.4, y + h * i / 5); g.stroke(); } g.restore();
    const Y = y + h * (1 - bar); g.fillStyle = '#fff6e0'; g.strokeStyle = L; g.lineWidth = 3; g.beginPath(); g.moveTo(x + w + 3, Y); g.lineTo(x + w + 19, Y - 10); g.lineTo(x + w + 19, Y + 10); g.closePath(); g.fill(); g.stroke();
    g.font = '900 20px "Arial Black",Impact,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 6; g.lineJoin = 'round'; const tx = Math.round(ang) + '°'; g.strokeText(tx, x + w + 26, y + h - 12); g.fillText(tx, x + w + 26, y + h - 12);
  }
  function mide() {
    const w = lienzo.clientWidth, h = lienzo.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w || !h) return;
    const a = Math.round(w * d), b = Math.round(h * d); if (lienzo.width !== a || lienzo.height !== b) { lienzo.width = a; lienzo.height = b; }
    if (w !== W || h !== H) { W = w; H = h; const v = z0; z0 = Math.min(H * 0.42, W * 0.46, 330) / 2.2; cam.z *= z0 / v; cam.v *= z0 / v; }
  }
  function tic(t) { if (!vivo) return; let d = Math.min(0.1, (t - antes) / 1000 || 0); antes = t; if (depie.matches) { requestAnimationFrame(tic); return; } mide(); for (; d > 0; d -= 1 / 60) paso(Math.min(d, 1 / 60)); pinta(); requestAnimationFrame(tic); }

  const sec = q('#s-reja'), punto = ev => { const r = lienzo.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  let cual = null;
  sec.addEventListener('pointerdown', ev => {
    if (ev.target.closest('.av-cartel')) return; ev.preventDefault(); if (depie.matches) return;
    if (fase === 'apunta' && cual === null) { cual = ev.pointerId; dedo = [punto(ev)]; try { sec.setPointerCapture(cual); } catch (e) {} }
    else if (fase === 'fuerza' && tf > 0.25) suelta(tf + tope((performance.now() - antes) / 1000, 0, 0.05));      // cuenta el instante del toque, no el del último dibujo
  });
  sec.addEventListener('pointermove', ev => { if (ev.pointerId !== cual || fase !== 'apunta' || !dedo) return; const p = punto(ev), u = dedo[dedo.length - 1]; if (Math.hypot(p.x - u.x, p.y - u.y) > 3) dedo.push(p); });
  const alza = ev => {
    if (ev.pointerId !== cual) return; cual = null; if (fase !== 'apunta') return; const a = ev.type === 'pointerup' ? arco() : null; dedo = null;
    if (a == null) { if (ev.type === 'pointerup') toast('Traza un arco más grande, de abajo a arriba'); return; } ang = a; SON.toca('desmarca'); bar = 0; pon('fuerza');
  };
  sec.addEventListener('pointerup', alza); sec.addEventListener('pointercancel', alza); sec.addEventListener('contextmenu', ev => ev.preventDefault());

  function abre() {
    if (vivo) return; vivo = true; giro(true); cual = null; ['lejos', 'suelo', 'cartel', 'reja'].concat([1, 2, 3, 4, 5].map(i => 'polvo-' + i), [1, 2, 3, 4].map(i => quien + '-' + i)).forEach(foto);
    mide(); empieza(); antes = performance.now(); requestAnimationFrame(tic);
  }
  function cierra() { if (!vivo) return; vivo = false; giro(false); fase = 'nada'; vez++; panel.classList.add('hidden'); if (cierraSerie()) manda(); }
  return { pantalla(id) { if (id === 'reja') abre(); else cierra(); if (id === 'tiro') { pintaElige(); manda(); } if (id === 'rejatop') pintaTop(); },
    _: { paso, pinta, mide, suelta, resultado, para: () => { vivo = false; }, get est() { return { fase, tf, ang, fza, s, cam, z0, W, H, tiro, serie, bar }; }, pon: a => { ang = a; pon('fuerza'); } } };   // para las pruebas
})();

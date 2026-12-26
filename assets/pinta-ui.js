'use strict';
/* PANTALLAS DE «PINTA Y CALLA» — las reglas están en pinta.js. Aquí: elegir juego, crear la partida, cuadrillas, pintar, ver pintar y marcador. */
const PINTA = (() => {
  const EQ = [{ n: 'Los del Bombo', c: 'Bombo', ic: 'bombo' }, { n: 'Los de la Era', c: 'Era', ic: 'espiga' }];
  const COL = ['#1a1a1a', '#c8202b', '#2e6fb7', '#4e8a1c', '#f0b41c', '#8a5226'], GROSOR = [0.014, 0.036], DIF = ['Fácil', 'Mediana', 'Difícil'];
  const cfg = Object.assign({ target: 10, time: 60 }, store.get('pinta', {}));
  const lz = $('#pn-lienzo'), cx = lz.getContext('2d'), fin = $('#pn-final'), fx = fin.getContext('2d');
  let dib = [], ronda = -1, sec = null, cola = [], cur = null, color = 0, grosor = 0, seguro = 0, puntos = 0;
  const yo = () => S && S.players.find(p => p.id === myPid) || {};
  const pinto = () => !!S && S.pintor === myPid;
  const manda = (t, x) => sendGame(Object.assign({ t, r: S.round }, x));
  const pal = () => sec && sec.r === S.round ? sec : {};

  /* ----- papel (siempre 4:3, así el dibujo es igual en todos los móviles) ----- */
  function trazo(c, s, w, h, desde = 0) {
    const p = s.p; if (!p.length) return;
    c.strokeStyle = c.fillStyle = COL[s.c] || COL[0]; c.lineWidth = Math.max(2, w * GROSOR[s.g]); c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    if (p.length === 2) { c.arc(p[0] / 1000 * w, p[1] / 1000 * h, c.lineWidth / 2, 0, 7); c.fill(); return; }
    const i0 = Math.max(0, desde - 2);
    c.moveTo(p[i0] / 1000 * w, p[i0 + 1] / 1000 * h);
    for (let i = i0 + 2; i < p.length; i += 2) c.lineTo(p[i] / 1000 * w, p[i + 1] / 1000 * h);
    c.stroke();
  }
  function todo(el, c) { c.fillStyle = '#fff'; c.fillRect(0, 0, el.width, el.height); dib.forEach(s => trazo(c, s, el.width, el.height)); }
  function mide() {
    for (const [el, c] of [[lz, cx], [fin, fx]]) {
      const r = el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) continue;
      const w = Math.round(r.width * d), h = Math.round(r.height * d);
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; todo(el, c); }
    }
  }
  function mete(ops) {
    let entero = false;
    for (const o of ops) {
      const s = dib[dib.length - 1], antes = s ? s.p.length : 0;
      aplicaTrazos(dib, [o]);
      if (o[0] === 1 && s) trazo(cx, s, lz.width, lz.height, antes); else if (o[0] === 2 || o[0] === 3) entero = true;
    }
    if (entero) todo(lz, cx);
  }
  const suelta = () => { if (cola.length && S && S.phase === 'pinta' && pinto()) sendGame({ t: 'trazo', r: S.round, ops: cola }); cola = []; };
  setInterval(suelta, 100);
  function hago(...o) {
    mete([o]);
    const u = cola[cola.length - 1];
    if (o[0] === 1 && u && u[0] === 1 && u.length < 300) u.push(...o.slice(1)); else cola.push(o);
    if (cola.length > 60) suelta();
  }
  const pon = e => { const r = lz.getBoundingClientRect(), f = v => Math.max(0, Math.min(1000, Math.round(v * 1000))); return [f((e.clientX - r.left) / r.width), f((e.clientY - r.top) / r.height)]; };
  lz.addEventListener('pointerdown', e => {
    if (!S || S.phase !== 'pinta' || !pinto() || cur) return;
    e.preventDefault(); try { lz.setPointerCapture(e.pointerId); } catch (x) {}
    if (dib.reduce((a, s) => a + s.p.length, 0) > 15000) { toast('No cabe más tinta: borra algo'); return; }
    cur = { id: e.pointerId, u: pon(e) }; hago(0, color, grosor); hago(1, ...cur.u); $('#pn-pista').classList.add('hidden');
  });
  lz.addEventListener('pointermove', e => {
    if (!cur || cur.id !== e.pointerId) return;
    for (const ev of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) {
      const p = pon(ev); if (Math.abs(p[0] - cur.u[0]) + Math.abs(p[1] - cur.u[1]) < 4) continue;
      cur.u = p; hago(1, ...p);
    }
  });
  const alza = e => { if (cur && cur.id === e.pointerId) { cur = null; hago(4); suelta(); } };
  lz.addEventListener('pointerup', alza); lz.addEventListener('pointercancel', alza);
  addEventListener('resize', () => setTimeout(mide, 60));

  /* ----- trozos de pantalla ----- */
  const marcador = (mas = {}) => EQ.map((e, i) => `<div class="pn-e e${i}">${ic(e.ic)}<span aria-label="${e.n}"><u>${e.n.slice(0, -e.c.length)}</u>${e.c}</span>${mas.eq === i ? `<i>+${mas.pts}</i>` : ''}<b>${S.equipos[i]}</b></div>`).join('');
  const caras = eq => S.players.filter(p => p.eq === eq).map(p => `<div>${avHtml(p.avatar, 'big-av')}${esc(p.name)}</div>`).join('');
  const listas = () => [0, 1].every(i => S.players.filter(p => p.eq === i && p.connected && !p.viejo).length > 1);
  $('#pn-colores').innerHTML = COL.map((c, i) => `<button data-c="${i}" style="--c:${c}" aria-label="Color ${i + 1}"></button>`).join('') + '<button class="gr" aria-label="Grosor"><i></i></button>';
  function pintaColores() { document.querySelectorAll('#pn-colores [data-c]').forEach(b => b.classList.toggle('sel', +b.dataset.c === color)); const g = $('#pn-colores .gr'); g.classList.toggle('gordo', !!grosor); g.style.setProperty('--c', COL[color]); }
  $('#pn-colores').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) color = +b.dataset.c; else grosor = 1 - grosor; pintaColores(); };
  pintaColores();
  $('#pn-deshacer').onclick = () => { if (dib.length && !cur) { hago(2); suelta(); } };
  $('#pn-borrar').onclick = () => { if (dib.length && !cur) { hago(3); suelta(); } };
  $('#pn-si').onclick = () => { suelta(); manda('acierto'); };
  $('#pn-no').onclick = () => {
    if (S.phase === 'robo') { manda('fallo'); return; }
    if (Date.now() < seguro) { seguro = 0; suelta(); manda('rendirse'); return; }   // dos toques, que está al lado del bueno
    seguro = Date.now() + 2500; $('#pn-no').textContent = '¿Seguro?'; setTimeout(() => { if (S && S.phase === 'pinta') $('#pn-no').textContent = 'Me rindo'; }, 2500);
  };
  $('#pn-capa').onclick = e => { const b = e.target.closest('[data-i]'); if (b) manda('elige', { i: +b.dataset.i }); };
  $('#pn-sigue').onclick = () => {
    if (S.ultimo || listas()) sendGame({ t: 'start' });
    else overlay('Falta gente pa\' seguir. Si volvéis a la sala, los puntos empiezan de cero.', [['Volver a la sala', () => { hideOverlay(); sendGame({ t: 'nueva' }); }], ['Esperar', hideOverlay]]);
  };
  $('#pn-anula').onclick = () => manda('anula');
  $('#pn-otra').onclick = () => sendGame({ t: 'nueva' });
  $('#pn-salir').onclick = askLeave;

  function juego(changed) {
    show('pinta');
    const p = playerById(S.pintor), mio = pinto(), eq = yo().eq, roba = S.phase === 'robo', elige = S.phase === 'elige', scr = $('#s-pinta');
    scr.classList.toggle('pintor', mio); scr.dataset.fase = S.phase;
    document.body.classList.toggle('reac-on', !mio);
    const e = roba ? 1 - S.eqt : S.eqt, top = $('#pn-top');
    top.className = 'pn-top e' + e;
    top.querySelector('span').innerHTML = roba ? `${ic(EQ[e].ic)}<b>¡Roban ${EQ[e].n}!</b>` : `${avHtml(p.avatar, 'pn-av')}<b>${mio ? 'Te toca pintar' : 'Pinta ' + esc(p.name)}</b><small>${EQ[e].n}</small>`;
    const w = pal(), d = S.dif ? `<small>${S.dif} ${S.dif > 1 ? 'puntos' : 'punto'}</small>` : '';
    $('#pn-pal').innerHTML = mio
      ? elige ? '<b>Elige lo que vas a pintar</b>' : `<b class="w">${esc(w.palabra || '…')}</b>${roba ? '<small>¿La han dicho? Solo vale un intento</small>' : d}`
      : elige ? '<b>¡Atentos!</b>'
        : roba ? (eq === e ? '<b>¡Os toca robar!</b><small>Poneos de acuerdo y decid una sola</small>' : '<b>A callar</b><small>Están intentando robárosla</small>')
          : eq === S.eqt ? `<b>¡Adivinadlo a gritos!</b>${d}` : `<b>¡Chitón!</b><small>Si no lo sacan, robáis vosotros</small>`;
    $('#pn-capa').classList.toggle('hidden', !elige);
    if (elige) $('#pn-capa').innerHTML = mio ? (w.ofrece || []).map((t, i) => `<button data-i="${i}" class="d${i}"><small>${DIF[i]} · ${i + 1} ${i ? 'puntos' : 'punto'}</small><b>${esc(t)}</b></button>`).join('')
      : `<div class="pn-esp">${avHtml(p.avatar, 'big-av')}<b>${esc(p.name)} está eligiendo palabra…</b></div>`;
    $('#pn-pista').classList.toggle('hidden', !(mio && S.phase === 'pinta' && !dib.length));
    $('#pn-marca').innerHTML = marcador();
    $('#pn-si').textContent = roba ? '¡La han robao!' : '¡Acertao!';
    if (changed) { seguro = 0; $('#pn-no').textContent = roba ? 'Han fallao' : 'Me rindo'; if (S.phase !== 'pinta') cur = null; }
    requestAnimationFrame(mide);
  }
  function acabo(changed) {
    show('pacabo'); document.body.classList.add('reac-on');
    const r = S.res || {}, t = $('#pn-tit');
    t.textContent = { acierto: '¡Acertao!', robo: '¡Robao!', nadie: '¡Ni flores!', anulao: 'Anulao', ido: 'Se ha ido' }[r.motivo] || '';
    t.dataset.t = r.motivo === 'acierto' ? 'env' : r.motivo === 'robo' ? 'vot' : '';
    $('#pn-era').innerHTML = r.palabra ? `<small>${r.eq >= 0 ? `+${r.pts} pa' ${EQ[r.eq].n}` : 'No puntúa nadie'} · La palabra:</small><b>${esc(r.palabra)}</b>` : `<b>${esc(playerById(S.pintor).name)} se ha quedao por el camino</b>`;
    $('#pn-marca2').innerHTML = marcador(r); $('#pn-marca2').classList.toggle('nuevo', !!changed);
    const l = listas();
    $('#pn-sigue').textContent = S.ultimo ? '¡Se acabó! Ver quién ha perdío' : l ? 'Siguiente turno' : 'Volver a la sala';
    $('#pn-nota').textContent = !S.ultimo && !l ? 'Falta gente: hacen falta 2 por cuadrilla' : 'El anfitrión pasa al siguiente…'; $('#pn-nota').classList.toggle('fijo', !S.ultimo && !l);
    $('#pn-anula').classList.toggle('hidden', !(pinto() && r.eq >= 0));
    requestAnimationFrame(() => { mide(); todo(fin, fx); });
  }
  function final(changed) {
    show('pfinal'); document.body.classList.add('reac-on');
    const g = S.ganador, l = 1 - g;
    $('#pn-pierde').className = 'pn-pierde e' + l;
    $('#pn-pierde').innerHTML = `<h3>${ic(EQ[l].ic)} ${EQ[l].n} <b>${S.equipos[l]}</b></h3><div class="pn-caras">${caras(l)}</div>`;
    $('#pn-gana').className = 'pn-gana e' + g;
    $('#pn-gana').innerHTML = `<h3>${ic('premio')} Ganan ${EQ[g].n} <b>${S.equipos[g]}</b></h3><div class="pn-caras">${caras(g)}</div>`;
    if (changed) confetti('#pn-conf');
  }

  function pintaCfg() { for (const k of ['target', 'time']) document.querySelectorAll('#pn-' + k + ' button').forEach(b => b.classList.toggle('sel', +b.dataset.v === cfg[k])); }
  function init() {
    $('#lobby-players').addEventListener('click', e => { const b = e.target.closest('.pn-pasa'); if (b) sendGame({ t: 'equipo', pid: b.dataset.p, eq: +b.dataset.e }); });
    $('#lobby-cfg').addEventListener('click', e => { if (e.target.closest('#pn-mezcla')) sendGame({ t: 'mezcla' }); });
    for (const k of ['target', 'time']) $('#pn-' + k).onclick = e => { const b = e.target.closest('button'); if (b) { cfg[k] = +b.dataset.v; pintaCfg(); } };
    $('#j-ceporro').onclick = () => { $('#in-room').value = 'Casa de ' + me.name; renderSettings(); show('create'); };
    $('#j-pinta').onclick = () => PINTA.abreCrear();
    $('#pn-montar').onclick = () => {
      store.set('pinta', cfg);
      const room = ($('#pn-room').value.trim() || 'Casa de ' + me.name).slice(0, 22);
      if (nube) crearNube(room, 'pinta'); else hostCreate(room, 'pinta');
    };
  }
  init();

  return {
    /* mensajes que no son el estado: la palabra secreta y el dibujo */
    recibe(m) {
      if (m.t === 'palabra') { sec = m; if (S && S.juego === 'pinta' && S.round === m.r && S.phase !== 'lobby') this.render(false); }
      else if (m.t === 'trazo') { if (m.r === ronda && !pinto()) mete(limpiaTrazos(m.ops)); }
      else if (m.t === 'dibujo') {   // al volver a entrar a mitad de turno
        ronda = m.r; dib = []; cola = []; cur = null;
        for (const s of (Array.isArray(m.tr) ? m.tr : [])) aplicaTrazos(dib, limpiaTrazos([[0, s.c, s.g]].concat(Array.from({ length: Math.ceil((s.p || []).length / 400) }, (_, i) => [1, ...s.p.slice(i * 400, i * 400 + 400)]))));
        mide(); todo(lz, cx); todo(fin, fx);
      }
    },
    estado(st, changed) {
      if (st.phase === 'lobby') { ronda = -1; dib = []; sec = null; return; }
      if (st.round !== ronda) { ronda = st.round; dib = []; cola = []; cur = null; color = grosor = 0; pintaColores(); todo(lz, cx); }
      if (!changed) return;
      const mia = yo().eq;
      if (st.phase === 'elige') { SON.toca('pregunta'); if (pinto()) buzz([80, 60, 160]); }
      else if (st.phase === 'robo') { SON.toca('votar'); buzz(120); }
      else if (st.phase === 'acabo') { SON.toca(st.res && st.res.eq === mia ? 'salvao' : 'ceporro'); if (nube && st.res && st.res.palabra) store.set('histp', store.get('histp', []).filter(t => t !== st.res.palabra).concat(st.res.palabra)); }
      else if (st.phase === 'final') { SON.toca('final'); buzz(st.ganador === mia ? [80, 60, 80] : [200, 100, 200, 100, 400]); }
    },
    render(changed) { this.reloj(Math.max(0, Math.ceil((localDeadline - Date.now()) / 1000))); if (S.phase === 'acabo') acabo(changed); else if (S.phase === 'final') final(changed); else juego(changed); },
    reloj(left) {
      const t = $('#t-pinta'); t.textContent = left; t.classList.toggle('hurry', left <= 5 && S.phase !== 'elige');
      if ((S.phase === 'pinta' || S.phase === 'robo') && left > 0 && left <= 5 && left !== lastBeep) { lastBeep = left; SON.toca('tic', left); buzz(60); }
      if (left > 5) lastBeep = -1;
    },
    arriba() {    // plegables: lo que va en la pantalla de arriba
      const p = playerById(S.pintor), m = `${EQ[0].n} ${S.equipos[0]} · ${S.equipos[1]} ${EQ[1].n}`;
      return { logo: 1, txt: S.phase === 'final' ? '¡Ganan ' + EQ[S.ganador].n + '!' : S.phase === 'acabo' ? m : (S.phase === 'robo' ? '¡Roban ' + EQ[1 - S.eqt].n + '!' : 'Pinta ' + p.name) + ' · ' + m };
    },
    /* ----- sala de espera ----- */
    sala() {
      const n = S.players.filter(p => p.connected).length, mando = soyJefe(), viejos = S.players.filter(p => p.viejo);
      $('#s-lobby').classList.add('cuad'); $('#lobby-players').classList.add('dos');
      $('#lobby-players').innerHTML = EQ.map((e, i) => `<div class="pn-cua e${i}"><h4>${ic(e.ic)} <u>${e.n.slice(0, -e.c.length)}</u>${e.c}</h4>${S.players.filter(p => p.eq === i).map(p => pRow(p, mando || p.id === myPid ? `<button class="pn-pasa" data-p="${esc(p.id)}" data-e="${1 - i}" aria-label="Pasar ${esc(p.name)} a ${EQ[1 - i].n}">${i ? '◀' : '▶'}</button>` : '')).join('')}</div>`).join('')
        + viejos.map(p => `<p class="sala-faltan">${esc(p.name)} tiene que actualizar el juego pa' jugar a esto</p>`).join('')
        + (n < 4 ? '<p class="sala-faltan">Hacen falta 4 como poco, 2 por cuadrilla.</p>' : !listas() ? '<p class="sala-faltan">Repartíos: 2 por cuadrilla como poco.</p>' : '');
      $('#lobby-cfg').innerHTML = `<span>${ic('lapiz')} <b>Pinta y calla</b></span><span>Hasta <b>${S.settings.target}</b> puntos</span><span>${ic('reloj')} <b>${S.settings.time} s</b> por dibujo</span>${mando ? '<button id="pn-mezcla">Mezclar cuadrillas</button>' : ''}`;
      $('#b-start').disabled = !listas();
    },
    ajustes: () => ({ juego: 'pinta', target: cfg.target, time: cfg.time }),
    abreCrear() { $('#pn-room').value = 'Casa de ' + me.name; pintaCfg(); show('crearp'); },
  };
})();

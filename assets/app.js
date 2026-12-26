'use strict';
/* ¡ERES MU CEPOOORRO! — lógica del juego.
 * Modo wifi: el móvil que crea la sala lleva el árbitro (H, de arbitro.js) y también juega; el resto son clientes.
 * Modo internet: el árbitro está en el servidor (online/worker.js) y todos los móviles son clientes.
 */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = () => Math.random().toString(36).slice(2, 10);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get: (k, d) => { try { const v = localStorage.getItem('cepo_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
                set: (k, v) => { try { localStorage.setItem('cepo_' + k, JSON.stringify(v)); } catch (e) {} } };

// AVATARS viene de avatars/avatars.js
const avatarById = id => AVATARS.find(a => a.id === id) || null;
function avHtml(id, cls = 'avi') {
  const a = avatarById(id);
  return a ? `<img class="${cls}" src="${a.img}" alt="${esc(a.n)}">` : `<span class="${cls} emo">${esc(id || '?')}</span>`;
}
const prefs = Object.assign({ sound: true, vib: true, dos: 'auto' }, store.get('prefs', {}));

const me = { name: store.get('name', ''), avatar: store.get('avatar', null), key: store.get('key', null) };
if (!avatarById(me.avatar)) me.avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)].id;
if (!me.key) { me.key = rnd() + rnd(); store.set('key', me.key); }
const settings = Object.assign({ target: 10, time: 30, cats: Object.keys(CATS) }, store.get('settings', {}));
// «Mezcla de todo» es un modo aparte: si está puesto se juega con todas y se desactivan las demás
if (settings.mix === undefined) settings.mix = settings.cats.length === Object.keys(CATS).length;
const playCats = () => settings.mix ? Object.keys(CATS) : settings.cats.slice();

/* ===================== RED ===================== */
const Net = (function () {
  const A = window.Android;
  if (A) return {
    native: true,
    host: room => A.startHost(room), setRoom: room => A.setRoom(room), stopHost: () => A.stopHost(),
    sendTo: (cid, o) => A.sendTo(cid, JSON.stringify(o)), broadcast: o => A.broadcast(JSON.stringify(o)),
    discover: () => A.startDiscovery(), stopDiscover: () => A.stopDiscovery(),
    connect: (ip, port) => A.connect(ip, port || 47800), send: o => A.sendToHost(JSON.stringify(o)),
    disconnect: () => A.disconnect(), exit: () => A.exitApp(),
  };
  // --- iPhone / navegador servido por el Android anfitrión: WebSocket a ese mismo móvil ---
  if (/^https?:$/.test(location.protocol) && location.port === '47801') {
    let ws = null;
    const fire = ev => setTimeout(() => window.onNative(JSON.stringify(ev)), 0);
    return {
      native: false, web: true,
      host() {}, stopHost() {}, sendTo() {}, broadcast() {}, discover() {}, stopDiscover() {},
      connect() {
        this.disconnect();
        const w = new WebSocket('ws://' + location.host + '/ws');
        let opened = false;
        ws = w;
        const t = setTimeout(() => { if (ws === w && !opened) { ws = null; w.close(); fire({ type: 'connectError', error: 'no responde' }); } }, 7000);
        w.onopen = () => { clearTimeout(t); if (ws !== w) return; opened = true; fire({ type: 'connected', ip: location.hostname, port: 47801 }); };
        w.onmessage = e => { if (ws === w) fire({ type: 'msg', data: e.data }); };
        w.onclose = () => { clearTimeout(t); if (ws !== w) return; ws = null; fire(opened ? { type: 'disconnected' } : { type: 'connectError', error: 'no responde' }); };
      },
      send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); },
      disconnect() { const w = ws; ws = null; if (w) try { w.close(); } catch (e) {} },
      exit() {},
    };
  }
  // --- Simulación en navegador: cada pestaña es un "móvil" (BroadcastChannel) ---
  const bc = new BroadcastChannel('cepo-net'), tab = rnd();
  let hostRoom = null, beacon = null, clients = new Set(), myHost = null, discovering = null, rooms = {}, pend = null;
  const emit = ev => setTimeout(() => window.onNative(JSON.stringify(ev)), 0);
  bc.onmessage = e => {
    const m = e.data;
    if (m.k === 'beacon') { rooms[m.from] = { name: m.room, ip: m.from, port: 0, seen: Date.now() }; return; }
    if (m.to !== tab) return;
    if (m.k === 'join' && hostRoom) { clients.add(m.from); bc.postMessage({ k: 'acc', from: tab, to: m.from }); emit({ type: 'clientJoin', cid: m.from }); }
    else if (m.k === 'acc' && pend === m.from) { clearTimeout(pend.t); myHost = m.from; pend = null; emit({ type: 'connected', ip: m.from, port: 0 }); }
    else if (m.k === 'c2h' && clients.has(m.from)) emit({ type: 'clientMsg', cid: m.from, data: m.data });
    else if (m.k === 'h2c' && m.from === myHost) emit({ type: 'msg', data: m.data });
    else if (m.k === 'leave' && clients.delete(m.from)) emit({ type: 'clientLeave', cid: m.from });
    else if (m.k === 'close' && m.from === myHost) { myHost = null; emit({ type: 'disconnected' }); }
  };
  window.addEventListener('beforeunload', () => {
    if (myHost) bc.postMessage({ k: 'leave', from: tab, to: myHost });
    clients.forEach(c => bc.postMessage({ k: 'close', from: tab, to: c }));
  });
  return {
    native: false,
    setRoom(room) { hostRoom = room; if (beacon) this.host(room); },
    host(room) { hostRoom = room; clearInterval(beacon); beacon = setInterval(() => bc.postMessage({ k: 'beacon', from: tab, room }), 1000); bc.postMessage({ k: 'beacon', from: tab, room }); emit({ type: 'hosting', ips: 'pestaña ' + tab, port: 0 }); },
    stopHost() { clearInterval(beacon); hostRoom = null; clients.forEach(c => bc.postMessage({ k: 'close', from: tab, to: c })); clients.clear(); },
    sendTo(cid, o) { bc.postMessage({ k: 'h2c', from: tab, to: cid, data: JSON.stringify(o) }); },
    broadcast(o) { const d = JSON.stringify(o); clients.forEach(c => bc.postMessage({ k: 'h2c', from: tab, to: c, data: d })); },
    discover() { clearInterval(discovering); discovering = setInterval(() => { const now = Date.now(); for (const k in rooms) if (now - rooms[k].seen > 4000) delete rooms[k]; emit({ type: 'rooms', list: Object.values(rooms) }); }, 800); },
    stopDiscover() { clearInterval(discovering); },
    connect(ip) { this.disconnect(); pend = ip; bc.postMessage({ k: 'join', from: tab, to: ip }); const p = ip; setTimeout(() => { if (pend === p) { pend = null; emit({ type: 'connectError', error: 'no responde' }); } }, 2500); },
    send(o) { if (myHost) bc.postMessage({ k: 'c2h', from: tab, to: myHost, data: JSON.stringify(o) }); },
    disconnect() { if (myHost) bc.postMessage({ k: 'leave', from: tab, to: myHost }); myHost = null; pend = null; },
    exit() { toast('En el móvil, aquí se cerraría la app'); },
  };
})();

// En el navegador varias pestañas comparten localStorage: cada pestaña es un jugador distinto.
if (!Net.native && !Net.web && !ONLINE.page) me.key += '-' + rnd();
if (Net.web || ONLINE.page) document.body.classList.add('web');

/* ----- por internet: el mismo idioma que Net, pero contra el servidor ----- */
const Nube = (function () {
  let ws = null, code = '', visto = 0, latido = null, intentos = 0, reT = null;
  const fire = ev => setTimeout(() => window.onNative(JSON.stringify(ev)), 0);
  const api = ONLINE.url + '/api/';
  async function pide(ruta, op) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
    try { const r = await fetch(api + ruta, { cache: 'no-store', signal: c.signal, ...op }); return { status: r.status, d: await r.json() }; }
    catch (e) { return { status: 0, d: {} }; } finally { clearTimeout(t); }
  }
  function cierra() { clearInterval(latido); clearTimeout(reT); const w = ws; ws = null; if (w) try { w.close(1000); } catch (e) {} }
  function abre() {
    cierra();
    const w = ws = new WebSocket(ONLINE.url.replace(/^http/, 'ws') + '/api/sala/' + code);
    let abierto = false;
    const t = setTimeout(() => { if (ws === w && !abierto) cae(0); }, 9000);
    const cae = motivo => {
      clearTimeout(t); if (ws !== w) return;
      cierra();
      if (motivo === 4001) fire({ type: 'nubeFin', error: 'Has entrado en este alboroque desde otro sitio.' });
      else otraVez();
    };
    w.onopen = () => { clearTimeout(t); if (ws !== w) return; abierto = true; visto = Date.now(); fire({ type: 'connected' }); };
    w.onmessage = e => { if (ws !== w) return; visto = Date.now(); intentos = 0; if (e.data !== 'pong') fire({ type: 'msg', data: e.data }); };
    w.onclose = e => cae(e.code); w.onerror = () => {};
    latido = setInterval(() => { if (Date.now() - visto > 50000) cae(0); else if (w.readyState === 1) w.send('ping'); }, 20000);
  }
  function otraVez() {       // se ha cortado: se vuelve a intentar solo antes de molestar
    if (++intentos > 6) { fire({ type: 'disconnected' }); return; }
    if (intentos > 1) overlay('Se ha ido la conexión. Volviendo al alboroque…', [['Salir', goHome]], 'sarten');
    reT = setTimeout(entra, intentos === 1 ? 300 : 2000);
  }
  async function entra() {
    const c = code, r = await pide('sala/' + c);
    if (c !== code || !code) return;
    if (r.status === 200) abre();
    else if (r.status === 404) fire({ type: 'nubeFin', error: 'No hay ningún alboroque con el código ' + c + '. Míralo bien, o igual ya se ha acabao.' });
    else otraVez();
  }
  // al volver de otra app (mandar el enlace, por ejemplo) se comprueba si la conexión sigue viva
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !ws || ws.readyState !== 1) return;
    const w = ws, antes = Date.now();
    try { w.send('ping'); } catch (e) {}
    setTimeout(() => { if (ws === w && visto < antes) { cierra(); intentos = 0; otraVez(); } }, 4000);
  });
  return {
    get code() { return code; },
    enlace: () => ONLINE.url + '/?sala=' + code,
    async crear(m) { const r = await pide('crear', { method: 'POST', body: JSON.stringify(m) }); return r.status === 200 && r.d.code ? r.d : null; },
    connect(c) { code = c; intentos = 0; entra(); },
    send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); },
    disconnect() { code = ''; cierra(); },
  };
})();
let nube = ONLINE.page || (!!ONLINE.url && store.get('nube', false));   // ¿jugamos por internet?
const red = () => nube ? Nube : Net;
/* Lo que se teclea se perdona: «ajo 472», «AJO472»… */
const limpiaCodigo = t => { const m = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().match(/([A-Z]{2,9})[^A-Z0-9]*(\d{3})(?!\d)/); return m ? m[1] + '-' + m[2] : null; };

/* ===================== ESTADO ===================== */
let H = null;            // el árbitro (solo si soy el anfitrión en modo wifi)
let S = null;            // último estado público recibido
let myPid = null;
let answers = { round: -1, list: [] };
let lastConn = null;     // {ip, port} para reconectar
let leaving = false;
let submittedRound = -1, votedRound = -1, picks = new Set();
let localDeadline = 0, lastPhaseKey = '';
const LAUGH_TIME = 10;     // segundos de cachondeo antes de los premios
let awardsOn = false;      // los premios ya han salido en este final
let rest = null;           // entre piezas: 'edit' (cambiando avatar o ajustes) o 'ready' (de vuelta en la espera)

/* ===================== ÁRBITRO ===================== */
function hostCreate(room, juego) {
  let reloj = null;
  const HIST = juego === 'pinta' ? 'histp' : 'hist';
  H = nuevoArbitro({
    send: (cid, m) => { if (cid !== 'local') Net.sendTo(cid, m); else if (juego === 'pinta') PINTA.recibe(m); },
    all: m => { Net.broadcast(m); if (m.t === 'state') onState(m); else if (m.t === 'answers') onAnswers(m); else if (m.t === 'reac') onReac(m); else if (juego === 'pinta') PINTA.recibe(m); },
    timer: ms => { clearTimeout(reloj); if (ms != null) reloj = setTimeout(() => H && H.tick(), ms); },
    hist: l => { if (l) store.set(HIST, l); return store.get(HIST, []); },   // memoria entre partidas y salas
  }, { room, settings: juego === 'pinta' ? PINTA.ajustes() : { target: settings.target, time: settings.time, cats: playCats() } });
  myPid = H.addPlayer(me.key, me.name, me.avatar, 'local').id;
  Net.host(room);
  H.push();
}
/* ¿Mando yo? En wifi, quien la monta; por internet lo dice el servidor. */
const soyJefe = () => !!H || !!(S && S.players.some(p => p.id === myPid && p.host));

/* ===================== EVENTOS DE RED ===================== */
window.onNative = function (s) {
  const ev = JSON.parse(s);
  switch (ev.type) {
    case 'hosting': if (H) { H.ips = ev.ips; H.webPort = ev.webPort || 0; H.push(); } break;
    case 'hostError': overlay('No se ha podido montar el alboroque: ' + ev.error, [['Vale', goHome]]); break;
    case 'clientJoin': break;
    case 'clientMsg': if (H) { try { H.onClient(ev.cid, JSON.parse(ev.data)); } catch (e) { console.error(e); } } break;
    case 'clientLeave': if (H) H.leave(ev.cid); break;
    case 'rooms': renderRooms(ev.list || []); break;
    case 'muesca': muesca(ev.p); break;
    case 'pantalla': DOS.pantalla(ev.p); break;
    case 'connected':
      lastConn = { ip: ev.ip, port: ev.port }; hideOverlay(); Net.stopDiscover();
      red().send({ t: 'hello', key: me.key, name: me.name, avatar: me.avatar, v: 1 });   // v: sabe jugar a «Pinta y calla»
      break;
    case 'connectError': overlay('No hay manera de unirse a ese convite (' + ev.error + ')', [['Vale', hideOverlay]], 'triste'); break;
    case 'msg': {
      const m = JSON.parse(ev.data);
      if (m.t === 'welcome') myPid = m.pid;
      else if (m.t === 'state') onState(m);
      else if (m.t === 'answers') onAnswers(m);
      else if (m.t === 'reac') onReac(m);
      else if (m.t === 'palabra' || m.t === 'trazo' || m.t === 'dibujo') PINTA.recibe(m);
      else if (m.t === 'lleno') overlay('Ese alboroque está hasta los topes', [['Vale', goHome]], 'jarra');
      break;
    }
    case 'nubeFin': {
      const t = ev.error;
      if (S) goHome(); else { Nube.disconnect(); if (current === 'avatar') { ONLINE.sala = null; toMode(); } }
      overlay(t, [['Vale', hideOverlay]]);
      break;
    }
    case 'update': {
      Upd.info = ev;
      if (ev.available) { if (ev.manual || (current === 'home' && store.get('skipVer', '') !== ev.latest)) offerUpdate(ev); }
      else if (ev.manual) toast('Ya tienes la última versión (' + ev.current + ')');
      break;
    }
    case 'updateError': if (ev.manual) toast('No se ha podido comprobar. ¿Hay internet?'); break;
    case 'updProgress': $('#ov-text').textContent = 'Descargando la versión ' + (Upd.info ? Upd.info.latest : '') + '…' + (ev.pct >= 0 ? ' ' + ev.pct + '%' : ''); break;
    case 'updNeedPerm':
      overlay('Android pide permiso para que el juego instale su actualización.\n\nActiva «Permitir de esta fuente», vuelve aquí y pulsa Actualizar otra vez.',
        [['Actualizar', () => startUpdate(Upd.info)], ['Más tarde', hideOverlay]]);
      break;
    case 'updInstalling': overlay('Confirma la instalación en la ventana de Android', [['Cerrar', hideOverlay]], 'molino'); break;
    case 'updDone': hideOverlay(); break;
    case 'updCancelled': overlay('Actualización cancelada. Puedes hacerla cuando quieras desde Ajustes.', [['Vale', hideOverlay]]); break;
    case 'updFailed':
      overlay('No se ha podido actualizar\n' + (ev.error || ''),
        [['Descargar en el navegador', () => { Android.openUrl(Upd.info ? (Upd.info.url || Upd.info.page) : ''); hideOverlay(); }], ['Cerrar', hideOverlay]]);
      break;
    case 'disconnected':
      if (leaving || H) break;
      overlay(nube ? 'No hay manera de volver al alboroque. ¿Tienes internet?' : 'Se ha perdío la conexión con el anfitrión', [['Reconectar', reconnect], ['Salir', goHome]], 'triste');
      break;
  }
};
function reconnect() {
  if (nube) { overlay('Reconectando…', [['Salir', goHome]]); Nube.connect(Nube.code); return; }
  if (lastConn) { overlay('Reconectando…', []); Net.connect(lastConn.ip, lastConn.port); }
}

/* ===================== CLIENTE: RENDER ===================== */
const playerById = id => (S && S.players.find(p => p.id === id)) || { name: '¿?', avatar: '' };
function onAnswers(m) {
  // los dibujos vienen de fuera y acaban en la pantalla: solo se acepta una imagen de verdad
  answers = { round: m.round, list: m.list.map(a => ({ id: a.id, img: okImg(a.img) ? a.img : null })) };
  if (S && (S.phase === 'vote' || S.phase === 'results' || S.phase === 'end')) render(); }
function onState(st) {
  if (!myPid) return;
  const key = st.phase + ':' + st.round;
  const changed = key !== lastPhaseKey;
  lastPhaseKey = key;
  S = st;
  document.body.classList.toggle('is-host', soyJefe());
  if (st.timeLeft) localDeadline = Date.now() + st.timeLeft;
  if (st.juego === 'pinta') PINTA.estado(st, changed);
  if (changed) {
    // partida nueva: las rondas vuelven a empezar por la 1, así que lo enviado antes ya no cuenta
    if (st.phase === 'lobby') { submittedRound = votedRound = -1; answers = { round: -1, list: [] }; }
    if (st.phase === 'answer') { picks = new Set(); clearPad(); }
    if (st.phase === 'vote') picks = new Set();
    if (st.phase === 'end') { laughEnd = Date.now() + LAUGH_TIME * 1000; awardsOn = false; recordGame(st); }
    if (st.phase !== 'lobby') { rest = null; stopAwards(); }
    if (nube && st.phase === 'answer' && st.question) { const h = store.get('hist', []).filter(t => t !== st.question.q); h.push(st.question.q); store.set('hist', h.slice(-QUESTIONS.length)); }
    if (st.phase === 'answer') SON.toca('pregunta');
    if (st.phase === 'vote') SON.toca('votar');
    if (st.phase === 'end') SON.toca('final');
    if (st.phase === 'results') { const r = (st.result || {})[myPid]; SON.toca(r && r.point ? 'ceporro' : 'salvao'); }
    if (st.phase === 'answer' || st.phase === 'end') buzz(st.phase === 'end' ? [200, 100, 200, 100, 400] : 80);
  }
  render(changed);
}

function pRow(p, extra = '', cls = '') {
  return `<div class="p ${p.connected ? '' : 'off'} ${cls}"><span class="av">${avHtml(p.avatar)}</span>
    <span class="nm ${p.id === myPid ? 'me' : ''}">${esc(p.name)}${p.host ? ' <span class="crown">' + ic('boina') + '</span>' : ''}</span>${extra}</div>`;
}

function render(changed) {
  if (!S) return;
  const meP = S.players.find(p => p.id === myPid);
  const inRound = meP && meP.inRound;
  if (S.juego === 'pinta' && S.phase !== 'lobby') { PINTA.render(changed); return; }
  // Entre pieza y pieza cada uno está a lo suyo: no se le saca de donde esté hasta que empiece la siguiente
  if (S.phase === 'lobby' && (rest === 'edit' || current === 'premios')) return;
  if (S.phase === 'end' && (rest === 'edit' || (awardsOn && !rest))) return;
  switch (rest === 'ready' ? 'lobby' : S.phase) {
    case 'lobby': {
      show('lobby');
      $('#lobby-room').textContent = S.room;
      renderInvite();
      const dentro = S.players.filter(p => p.connected).length;
      $('#lobby-n').textContent = S.players.length;
      $('#s-lobby').classList.remove('cuad');
      if (S.juego === 'pinta') { PINTA.sala(); fitSala(); setTimeout(fitSala, 120); break; }
      $('#lobby-players').classList.toggle('dos', S.players.length > 3);
      $('#lobby-players').innerHTML = S.players.map(p => pRow(p)).join('') + (dentro < 3 ? '<p class="sala-faltan">Mejor con 3 o más. ¡Que venga gente!</p>' : '');
      const catTxt = S.settings.cats.length === Object.keys(CATS).length ? 'Mezcla de todo' : S.settings.cats.map(c => ic(CATS[c].ico) + ' ' + esc(CATS[c].n)).join(', ');
      $('#lobby-cfg').innerHTML = `<span>${ic('burro')} Pierde quien llegue a <b>${S.settings.target}</b> puntos</span><span>${ic('reloj')} <b>${S.settings.time} s</b> por pregunta</span><span>${catTxt}</span>`;
      $('#b-start').disabled = dentro < 2;
      fitSala(); setTimeout(fitSala, 120);   // otra vez cuando la letra ya está asentada
      break;
    }
    case 'answer': {
      if (!inRound) { showWait('Te toca esperar a la siguiente'); break; }
      if (submittedRound === S.round || meP.answered) { showWait('¡Enviao!'); break; }
      if (changed || !$('#s-answer').classList.contains('on')) {
        show('answer');
        const c = CATS[S.question.c];
        $('#qbar').style.background = c.col;
        $('#q-cat').innerHTML = ic(c.ico) + ' ' + esc(c.n);
        $('#q-text').textContent = S.question.q;
        requestAnimationFrame(resizePad);
      }
      break;
    }
    case 'vote': {
      const votao = votedRound === S.round || (meP && meP.voted);
      if (!inRound || votao || answers.round !== S.round) { showWait(inRound && votao ? '¡Votao!' : 'Esperando votos…'); break; }
      show('vote');
      ponPreg('vote-preg', 'vote-cat', 'vote-q');
      $('#vote-grid').innerHTML = answers.list.map(a => {
        const p = playerById(a.id), mine = a.id === myPid;
        return `<div class="ans ${mine ? 'mine' : ''} ${picks.has(a.id) ? 'picked' : ''}" data-id="${esc(a.id)}">
          ${a.img ? `<img src="${a.img}" alt="">` : `<div class="blank">${ic('callao')}No ha contestao</div>`}
          <div class="who">${avHtml(p.avatar, 'avs')}<span>${mine ? 'Tu respuesta' : esc(p.name)}</span></div>
          <div class="stamp">¡CEPORRO!</div></div>`;
      }).join('');
      if (changed) $('#vote-grid').scrollTop = 0;
      rieles();
      break;
    }
    case 'results': case 'end': {
      const sorted = [...S.players].sort((a, b) => b.score - a.score);
      const score = sorted.map(p => pRow(p, `<span class="bar"><i style="width:${Math.min(100, p.score / S.settings.target * 100)}%"></i></span><span class="pts">${p.score}</span>`)).join('');
      if (S.phase === 'results') {
        show('results'); ponBuena('res-buena', changed);
        // Las pizarras ya se han visto al votar: aquí solo la cuenta, con los que acaban de picar señalaos
        const res = S.result || {}, picaos = S.players.filter(p => res[p.id] && res[p.id].point);
        $('#res-score').innerHTML = (picaos.length ? '' : '<p class="rc-nadie">¡Anda! Esta vez no ha picao nadie.</p>') + sorted.map(p => { const r = res[p.id];
          return pRow(p, `<span class="rvn">${!r ? '' : r.blank ? 'en blanco' : r.n + '/' + r.voters}</span><span class="rv">${r && r.point ? '+1' : ''}</span><span class="pts">${p.score}</span>`, r && r.point ? 'mal' : ''); }).join('');
        $('#res-score').classList.toggle('dos', S.players.length > 3); $('#res-score').classList.toggle('nuevo', !!changed); if (changed) $('#res-score').scrollTop = 0; rieles();
      } else {
        show('end'); ponBuena('end-buena', changed);
        $('#end-loser').innerHTML = (S.loser || []).map(id => { const p = playerById(id); return `<div>${avHtml(p.avatar, 'big-av')}${esc(p.name)}</div>`; }).join('');
        $('#end-score').innerHTML = score;
      }
      break;
    }
  }
}
function ponPreg(caja, cat, txt) {   // la pregunta en su cartel: votar y esperar
  const c = CATS[S.question.c], e = $('#' + caja);
  e.style.setProperty('--col', c.col); e.classList.toggle('larga', S.question.q.length > 62);
  $('#' + cat).innerHTML = ic(c.ico) + `<span>${esc(c.n)}</span>`; $('#' + txt).textContent = S.question.q;
}
function ponBuena(id, nueva) {   // en Cultura de barra, la respuesta correcta: solo por saberla, no cambia los puntos
  const e = $('#' + id), r = S.question && RESPUESTAS[S.question.q];
  e.hidden = !r;
  if (!r) return;
  e.innerHTML = `<small>${esc(S.question.q)}</small><span>${ic('listo')} <i>La buena:</i> <b>${esc(r)}</b></span>`;
  if (nueva) { e.classList.remove('sale'); void e.offsetWidth; e.classList.add('sale'); }
}
function showWait(title) {
  show('wait');
  $('#wait-title').textContent = title; $('#wait-title').dataset.t = title === '¡Enviao!' ? 'env' : title === '¡Votao!' ? 'vot' : '';
  ponPreg('wait-q', 'wait-cat', 'wait-qt');
  const k = S.phase === 'answer' ? 'answered' : 'voted';
  const g = S.players.filter(p => p.inRound);
  $('#wait-n').textContent = g.filter(p => p[k]).length + ' de ' + g.length;
  $('#wait-players').innerHTML = g.map(p => pRow(p, `<span class="st">${p[k] ? ic('listo') + ' listo' : ic('arena')}</span>`, p[k] ? 'ya' : '')).join('');
  rieles();
}

/* ===================== PANTALLAS ===================== */
let current = 'home';
function show(id) {
  if (current === id) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + id));
  current = id;
  document.body.dataset.screen = id;
  document.body.classList.toggle('reac-on', !!S && ['wait', 'vote', 'results', 'end', 'premios'].includes(id));
  if (id === 'credits') Creditos.abre(); else if (typeof Creditos !== 'undefined') Creditos.cierra();
  if (typeof AguaVa !== 'undefined') id === 'aguava' ? AguaVa.abre() : AguaVa.cierra();
  if (typeof Tiro !== 'undefined') Tiro.pantalla(id);
  if (typeof Moza !== 'undefined') Moza.pantalla(id);
  if (id === 'avatar') requestAnimationFrame(() => { const c = $('#avatars .sel'); if (c) c.scrollIntoView({ block: 'center' }); syncThumb(); });
  if (id === 'join' && !nube) { Net.discover(); renderRooms([]); } else Net.stopDiscover();
  rieles();
}
function overlay(text, buttons, icono) {
  $('#ov-ic').innerHTML = icono ? ic(icono) : '';
  $('#ov-text').textContent = text;
  const b = $('#ov-btns'); b.innerHTML = '';
  buttons.forEach(([label, fn], i) => { const el = document.createElement('button'); el.textContent = label; if (i === 0) el.className = 'big'; el.onclick = fn; b.appendChild(el); });
  $('#overlay').classList.remove('hidden');
}
function hideOverlay() { $('#overlay').classList.add('hidden'); }
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2500); }

function goHome() {
  hideOverlay();
  leaving = true;
  if (H) { H.due = 0; H.arm(); Net.stopHost(); H = null; }
  else if (nube && S) Nube.send({ t: 'bye' });
  Net.disconnect(); Nube.disconnect(); enlaceEnBarra('');
  setTimeout(() => { leaving = false; }, 500);
  document.body.classList.remove('is-host');
  rest = null; awardsOn = false; stopAwards(); submittedRound = votedRound = -1;
  S = null; myPid = null; lastPhaseKey = ''; answers = { round: -1, list: [] };
  show('home');
}
function askLeave() {
  overlay(H ? '¿Acabar el alboroque? Se acaba la partida pa\' todos.' : '¿Adónde vas, zangüango?', [['Sí, salir', goHome], ['No, que me quedo', hideOverlay]]);
}
window.onBack = function () {
  if (!$('#overlay').classList.contains('hidden')) { hideOverlay(); return 'ok'; }
  if (howtoOpen()) { closeHowto(); return 'ok'; }
  if (homeMenu.classList.contains('open')) { closeMenu(); return 'ok'; }
  if (current === 'home') return 'exit';
  if (S && rest === 'edit') { rest = 'ready'; render(true); return 'ok'; }
  const backTo = { avatar: 'home', mode: 'avatar', settings: 'home', ranking: 'home', credits: 'home', minis: 'home', aguava: 'minis', tiro: 'minis', reja: 'tiro', rejatop: 'tiro', moza: 'minis', ropa: 'moza', juego: 'mode', create: 'juego', crearp: 'juego', join: 'mode' };
  if (backTo[current]) { show(backTo[current]); return 'ok'; }
  askLeave(); return 'ok';
};

/* ===================== INICIO ===================== */
function renderAvatars() {
  $('#avatars').innerHTML = AVATARS.map(a => `<button class="avcard ${a.id === me.avatar ? 'sel' : ''}" data-a="${a.id}">
    <img src="${a.img}" alt=""><span class="avname">${esc(a.n)}</span><i class="check">✓</i></button>`).join('');
}
$('#avatars').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; me.avatar = b.dataset.a; store.set('avatar', me.avatar);
  document.querySelectorAll('#avatars button').forEach(x => x.classList.toggle('sel', x === b)); });
/* Tirador verde: acompaña a la lista y también se puede arrastrar */
function syncThumb() {
  const g = $('#avatars'), t = $('#av-track'), th = $('#av-thumb'), max = g.scrollHeight - g.clientHeight;
  t.classList.toggle('hidden', max < 4);
  th.style.top = (max > 0 ? g.scrollTop / max : 0) * (t.clientHeight - th.offsetHeight) + 'px';
}
$('#avatars').addEventListener('scroll', syncThumb, { passive: true });
$('#av-track').addEventListener('pointerdown', e => {
  const t = $('#av-track'), g = $('#avatars'), th = $('#av-thumb');
  const go = ev => { const r = t.getBoundingClientRect(); g.scrollTop = (ev.clientY - r.top - th.offsetHeight / 2) / (r.height - th.offsetHeight) * (g.scrollHeight - g.clientHeight); };
  t.setPointerCapture(e.pointerId); go(e); t.onpointermove = go;
  t.onpointerup = t.onpointercancel = () => { t.onpointermove = null; };
});
/* Lo mismo para las listas de votar y de resultados: <div lista></div><i class="riel"><b></b></i> */
function rieles() {
  document.querySelectorAll('.riel').forEach(t => {
    const g = t.previousElementSibling, th = t.firstElementChild, max = g.scrollHeight - g.clientHeight;
    t.classList.toggle('nada', max < 4);
    th.style.top = (max > 0 ? g.scrollTop / max : 0) * (t.clientHeight - th.offsetHeight) + 'px';
  });
}
document.querySelectorAll('.riel').forEach(t => {
  const g = t.previousElementSibling, th = t.firstElementChild;
  g.addEventListener('scroll', rieles, { passive: true });
  t.addEventListener('pointerdown', e => {
    const go = ev => { const r = t.getBoundingClientRect(); g.scrollTop = (ev.clientY - r.top - th.offsetHeight / 2) / (r.height - th.offsetHeight) * (g.scrollHeight - g.clientHeight); };
    t.setPointerCapture(e.pointerId); go(e); t.onpointermove = go;
    t.onpointerup = t.onpointercancel = () => { t.onpointermove = null; };
  });
});
$('#av-back').onclick = () => window.onBack();
/* Al escribir, el campo sube arriba del todo para que el teclado no lo tape */
document.querySelectorAll('.flota').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); }));
$('#in-name').value = me.name;
$('#in-name').addEventListener('input', e => { me.name = e.target.value.trim(); store.set('name', me.name); });
function needName() {
  if (me.name) return false;
  show('avatar'); toast('Pon antes tu nombre, zagal'); $('#in-name').focus(); return true;
}
$('#b-play').onclick = $('#b-play-v').onclick = () => { closeMenu(); renderAvatars(); show('avatar'); };
$('#b-play2').onclick = () => { closeHowto(); renderAvatars(); show('avatar'); };
/* ----- instrucciones: panel a pantalla completa ----- */
const howtoOpen = () => $('#howto').classList.contains('open');
function openHowto() { $('#howto').classList.add('open'); $('#howto').setAttribute('aria-hidden', 'false'); $('#howto .pg-lista').scrollTop = 0; rieles(); }
function closeHowto() { $('#howto').classList.remove('open'); $('#howto').setAttribute('aria-hidden', 'true'); }
const homeMenu = $('#home-menu');
const closeMenu = () => homeMenu.classList.remove('open');
$('#b-menu').onclick = () => homeMenu.classList.toggle('open');
$('#hm-shade').onclick = closeMenu;
$('#b-howto').onclick = () => { closeMenu(); openHowto(); };
$('#b-howto-close').onclick = closeHowto;
$('#b-confirm').onclick = () => {
  if (needName() || backToConvite()) return;
  if (ONLINE.sala) { unirNube(ONLINE.sala); return; }   // ha llegado con un enlace: derecho al convite
  toMode();
};
function toMode() {
  const a = avatarById(me.avatar);
  $('#me-card').innerHTML = `${avHtml(me.avatar, 'me-av')}<div><b>${esc(me.name)}</b><small>${esc(a ? a.n : '')}</small></div>`;
  renderRed(); show('mode'); fitFicha(); setTimeout(fitFicha, 120);
}
/* El nombre, en una sola línea: si es ancho se hace más pequeño */
function fitFicha() {
  const b = $('#me-card b'); if (!b) return;
  b.style.fontSize = '';
  const w = b.parentNode.clientWidth, r = document.createRange(); r.selectNodeContents(b);
  const t = r.getBoundingClientRect().width;
  if (w && t > w) b.style.fontSize = parseFloat(getComputedStyle(b).fontSize) * w / t * 0.97 + 'px';
}
/* ----- wifi o internet ----- */
function renderRed() {
  $('#s-mode').classList.toggle('sinred', !ONLINE.url || ONLINE.page);   // en la web solo se juega por internet
  document.querySelectorAll('#seg-red button').forEach(b => { const s = (b.dataset.v === 'nube') === nube; b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s); });
  $('#red-nota').textContent = nube ? 'Cada uno en su casa: os juntáis con un código.' : 'Todos en la misma wifi, no hace falta internet.';
  $('#red-nota').classList.toggle('hidden', !ONLINE.url);
  $('#join-wifi').classList.toggle('hidden', nube); $('#join-nube').classList.toggle('hidden', !nube);
}
$('#seg-red').onclick = e => { const b = e.target.closest('button'); if (!b) return; nube = b.dataset.v === 'nube'; store.set('nube', nube); renderRed(); };
/* En la web se deja el código en la dirección: si se recarga la página se vuelve al mismo convite */
function enlaceEnBarra(code) {
  if (!ONLINE.page) return;
  ONLINE.sala = code || null;
  try { history.replaceState(null, '', code ? '?sala=' + code : location.pathname); } catch (e) {}
  DOS.sala(code);
}
function unirNube(code) { enlaceEnBarra(code); store.set('sala', code); overlay('Uniéndote al convite…', [['Déjalo', () => { hideOverlay(); Nube.disconnect(); }]]); Nube.connect(code); }
let creando = false;
async function crearNube(room, juego) {
  if (creando) return;
  creando = true; overlay('Montando el alboroque…', []);
  const pin = juego === 'pinta';
  const r = await Nube.crear({ key: me.key, room, settings: pin ? PINTA.ajustes() : { target: settings.target, time: settings.time, cats: playCats() }, hist: store.get(pin ? 'histp' : 'hist', []) });
  creando = false;
  if (r && pin && r.juego !== 'pinta') overlay('El servidor de internet todavía no tiene «Pinta y calla».\nDe momento, jugadlo en la misma wifi.', [['Vale', hideOverlay]]);
  else if (r) unirNube(r.code);
  else overlay('No se ha podido montar el alboroque por internet\nMira si tienes conexión y prueba otra vez.', [['Vale', hideOverlay]]);
}
$('#b-code').onclick = () => { const c = limpiaCodigo($('#in-code').value); if (c) unirNube(c); else toast('El código es una palabra y tres números, tipo AJO-472'); };
$('#in-code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); $('#b-code').click(); } });
$('#b-share').onclick = async () => {
  const url = Nube.enlace(), text = '¡Vente al alboroque «' + S.room + '»! Código ' + Nube.code + ': ' + url;
  if (window.Android && Android.share) { Android.share(text); return; }
  if (navigator.share) { try { await navigator.share({ text }); } catch (e) {} return; }
  try { await navigator.clipboard.writeText(text); toast('Enlace copiado. ¡Mándalo!'); } catch (e) { toast('Código: ' + Nube.code); }
};
/* ----- reacciones: se tocan todas las veces que se quiera, como los «me gusta» de los directos -----
   Cada toque suelta su dibujico al momento; por la red van juntos, un aviso cada medio segundo con los toques que lleva (n). */
$('#reac').innerHTML = REAC.map(e => `<button data-e="${e}" aria-label="${REACCION[e].t}">${REACCION[e].h}</button>`).join('');
let toques = {}, tToques = 0;
function mandaToques() {
  const e = Object.keys(toques)[0]; tToques = 0; if (!e) return;
  const n = Math.min(9, toques[e]); delete toques[e];
  if (S) sendGame({ t: 'reac', e, n });
  tToques = setTimeout(mandaToques, 500);
}
function brota(e, x, y) {              // un dibujico que sube bailando desde (x, y)
  if (document.querySelectorAll('.brote').length > 45) return;
  const d = document.createElement('i'), az = (a, b) => a + Math.random() * (b - a);
  d.className = 'brote'; d.innerHTML = REACCION[e].h; d.style.left = x + 'px'; d.style.top = y + 'px';
  for (const [k, v] of [['--a', az(-26, 26) + 'px'], ['--b', az(-44, 34) + 'px'], ['--g', az(-28, 28) + 'deg'], ['--t', az(0.8, 1.3)], ['--s', -az(0.38, 0.62) * innerHeight + 'px']]) d.style.setProperty(k, v);
  document.body.appendChild(d); setTimeout(() => d.remove(), 1900);
}
function tocaReac(b) {
  const e = b.dataset.e, r = b.getBoundingClientRect();
  brota(e, r.left + r.width / 2, r.top + r.height / 2); SON.toca('toque'); buzz(12);
  b.classList.remove('pum'); void b.offsetWidth; b.classList.add('pum');
  toques[e] = (toques[e] || 0) + 1; if (!tToques) mandaToques();
}
$('#reac').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); tocaReac(b); } });
$('#reac').onclick = e => { const b = e.target.closest('button'); if (b && !e.detail) tocaReac(b); };   // solo teclado
function onReac(m) {
  if (!S || !REAC.includes(m.e)) return;
  // Un bocadillo por persona y reacción; si sigue dándole, le salen dibujicos alrededor
  const p = playerById(m.pid), r = REACCION[m.e], k = m.pid + m.e, ya = [...document.querySelectorAll('.reac-vuela')], suyo = ya.find(v => v.dataset.k === k);
  const x = suyo ? +suyo.dataset.x : 8 + Math.random() * 62;
  if (m.pid !== myPid) for (let i = suyo ? 0 : 1; i < Math.min(9, m.n || 1); i++) setTimeout(() => brota(m.e, (x + 8) / 100 * innerWidth, innerHeight * 0.8), i * 55);
  if (suyo || ya.length > 12) return;
  const d = document.createElement('div');
  d.className = 'reac-vuela'; d.style.left = x + '%'; d.dataset.k = k; d.dataset.x = x;
  d.innerHTML = `<div class="rv-globo">${r.h}<b>${r.t}</b></div>${avHtml(p.avatar, 'rv-av')}<span>${esc(p.name)}</span>`;
  SON.toca(m.e);
  document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
}
$('#b-create').onclick = () => { if (!needName()) show('juego'); };
$('#b-join').onclick = () => { if (needName()) return; if (nube && !$('#in-code').value) $('#in-code').value = store.get('sala', ''); show('join'); };

/* ----- ajustes ----- */
$('#pref-sound').checked = prefs.sound; $('#pref-vib').checked = prefs.vib;
$('#pref-sound').onchange = e => { prefs.sound = e.target.checked; store.set('prefs', prefs); SON.toca('salvao'); };
$('#pref-vib').onchange = e => { prefs.vib = e.target.checked; store.set('prefs', prefs); buzz(80); };
$('#b-reset-rank').onclick = () => overlay('¿Borrar todo el ranking de este móvil?', [['Sí, borrar', () => { store.set('rank', {}); renderRanking(); hideOverlay(); toast('Ranking borrado'); }], ['No', hideOverlay]]);

/* ----- ranking (se guarda en cada móvil) ----- */
let recordedKey = '';
function recordGame(st) {
  const k = st.room + ':' + st.round + ':' + (st.loser || []).join(',');
  if (k === recordedKey) return;
  recordedKey = k;
  const r = store.get('rank', {});
  for (const p of st.players) {
    const x = r[p.name] || (r[p.name] = { games: 0, ceporro: 0, pts: 0, avatar: p.avatar });
    x.games++; x.pts += p.score; x.avatar = p.avatar;
    if ((st.loser || []).includes(p.id)) x.ceporro++;
  }
  store.set('rank', r);
}
function renderRanking() {
  const r = Object.entries(store.get('rank', {})).sort((a, b) => b[1].ceporro - a[1].ceporro || b[1].pts / b[1].games - a[1].pts / a[1].games);
  $('#rank-list').innerHTML = r.length ? `<div class="rk head"><span></span><span>Jugador</span><span>${ic('burro')} Veces<br>ceporro</span><span>Partidas</span></div>` +
    r.map(([n, x], i) => `<div class="rk"><span class="pos">${i + 1}</span><span class="who">${avHtml(x.avatar, 'avs')}${esc(n)}</span><span class="big">${x.ceporro}</span><span>${x.games}</span></div>`).join('')
    : '<p class="muted center">Todavía no hay partidas. ¡A jugar!</p>';
}

document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { closeMenu(); if (b.dataset.go === 'ranking') renderRanking(); if (b.dataset.go === 'avatar') renderAvatars(); show(b.dataset.go); });

function renderSettings() {
  for (const [id, k] of [['#seg-target', 'target'], ['#seg-time', 'time']])
    document.querySelectorAll(id + ' button').forEach(b => b.classList.toggle('sel', +b.dataset.v === settings[k]));
  $('#b-mix').classList.toggle('sel', settings.mix);
  $('#b-mix .ck').textContent = settings.mix ? '✓' : '';
  $('#cats').classList.toggle('off', settings.mix);
  $('#cats').innerHTML = Object.entries(CATS).map(([k, c]) => {
    const on = !settings.mix && settings.cats.includes(k);
    return `<button data-c="${k}" class="cr-row ${on ? 'sel' : ''}" ${settings.mix ? 'disabled' : ''}><span class="ck">${on ? '✓' : ''}</span><span class="em">${ic(c.ico)}</span><span class="tx">${esc(c.n)}</span><small>${Q[k].length}</small></button>`;
  }).join('');
}
$('#b-mix').onclick = () => {
  settings.mix = !settings.mix; renderSettings();
  toast(settings.mix ? 'Mezcla de todo: preguntas de todas las categorías al azar' : 'Elige tú las categorías');
};
$('#seg-target').onclick = e => { const b = e.target.closest('button'); if (b) { settings.target = +b.dataset.v; renderSettings(); } };
$('#seg-time').onclick = e => { const b = e.target.closest('button'); if (b) { settings.time = +b.dataset.v; renderSettings(); } };
$('#cats').onclick = e => {
  const b = e.target.closest('button'); if (!b || settings.mix) return;
  const c = b.dataset.c, i = settings.cats.indexOf(c);
  if (i >= 0) { if (settings.cats.length > 1) settings.cats.splice(i, 1); else toast('Deja al menos una categoría'); } else settings.cats.push(c);
  renderSettings();
};
$('#b-open').onclick = () => {
  store.set('settings', settings);
  const room = ($('#in-room').value.trim() || 'Casa de ' + me.name).slice(0, 22);
  if (S) {       // tras los premios: mismo grupo, mismo alboroque, con los ajustes nuevos
    if (H) Net.setRoom(room);
    rest = null; sendGame({ t: 'ajustes', room, settings: { target: settings.target, time: settings.time, cats: playCats() } }); render(true);
  } else if (nube) crearNube(room);
  else hostCreate(room);
};

function renderRooms(list) {
  const el = $('#rooms');
  if (!list.length) { el.innerHTML = '<p class="muted">Buscando alboroques en la wifi… ' + ic('sarten') + '</p>'; rieles(); return; }
  el.innerHTML = list.map(r => `<button data-ip="${esc(r.ip)}" data-port="${r.port}">${ic('bombo')} <b>${esc(r.name)}</b> <small>${Net.native ? esc(r.ip) : ''}</small></button>`).join('');
  rieles();
}
$('#rooms').onclick = e => { const b = e.target.closest('button'); if (!b) return; overlay('Conectando…', []); Net.connect(b.dataset.ip, +b.dataset.port); };
$('#b-ip').onclick = () => { const ip = $('#in-ip').value.trim(); if (!ip) return; overlay('Conectando…', []); Net.connect(ip, 47800); };
$('#in-ip').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); $('#b-ip').click(); } });

$('#b-start').onclick = () => sendGame({ t: 'start' });
$('#b-next').onclick = () => sendGame({ t: 'start' });
$('#b-again').onclick = () => showAwards();
$('#b-pieza').onclick = otraPieza;
$('#b-force').onclick = () => sendGame({ t: 'fuerza' });
$('#b-leave').onclick = askLeave;
$('#b-leave2').onclick = askLeave;

function sendGame(m) { if (H) H.handle(myPid, m); else red().send(m); }

/* ===================== PIZARRA ===================== */
const pad = $('#pad'), ctx = pad.getContext('2d');
const COLORS = ['#1a1a1a', '#A3213A', '#2E6FB7'];
let strokes = [], cur = null, color = COLORS[0];
$('#colors').innerHTML = COLORS.map((c, i) => `<i data-c="${c}" style="background:${c}" class="${i ? '' : 'sel'}"></i>`).join('');
$('#colors').onclick = e => { const i = e.target.closest('i'); if (!i) return; color = i.dataset.c; document.querySelectorAll('#colors i').forEach(x => x.classList.toggle('sel', x === i)); };

function resizePad() {
  const r = pad.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  if (!r.width) return;
  pad.width = Math.round(r.width * d); pad.height = Math.round(r.height * d);
  redraw();
}
function drawStroke(c, st, w, h) {
  c.strokeStyle = st.c; c.fillStyle = st.c; c.lineWidth = Math.max(3, w * 0.014); c.lineCap = 'round'; c.lineJoin = 'round';
  const p = st.p;
  if (p.length === 1) { c.beginPath(); c.arc(p[0][0] * w, p[0][1] * h, c.lineWidth / 2, 0, 7); c.fill(); return; }
  c.beginPath(); c.moveTo(p[0][0] * w, p[0][1] * h);
  for (let i = 1; i < p.length; i++) c.lineTo(p[i][0] * w, p[i][1] * h);
  c.stroke();
}
function redraw() {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pad.width, pad.height);
  strokes.forEach(s => drawStroke(ctx, s, pad.width, pad.height));
  $('#padhint').classList.toggle('hidden', strokes.length > 0);
}
function clearPad() { strokes = []; redraw(); }
const pt = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
pad.addEventListener('pointerdown', e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); cur = { c: color, p: [pt(e)] }; strokes.push(cur); redraw(); });
pad.addEventListener('pointermove', e => {
  if (!cur) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of evs) cur.p.push(pt(ev));
  redraw();
});
const endStroke = () => { cur = null; };
pad.addEventListener('pointerup', endStroke); pad.addEventListener('pointercancel', endStroke);
window.addEventListener('resize', () => { if (current === 'answer') resizePad(); });
$('#b-undo').onclick = () => { strokes.pop(); redraw(); };
$('#b-clear').onclick = () => clearPad();
$('#b-send').onclick = () => submitAnswer();

function exportPad() {
  if (!strokes.length) return null;
  const r = pad.getBoundingClientRect();
  const w = 480, h = Math.round(w * (r.height / r.width || 0.75));
  // recorta a la zona dibujada pa' que se vea grande en la votación
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  strokes.forEach(s => s.p.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }));
  const m = 0.04; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(1, x1 + m); y1 = Math.min(1, y1 + m);
  const bw = (x1 - x0) * w, bh = (y1 - y0) * h;
  const out = document.createElement('canvas');
  const scale = Math.min(480 / bw, 360 / bh, 2);
  out.width = Math.max(120, Math.round(bw * scale)); out.height = Math.max(90, Math.round(bh * scale));
  const c = out.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height);
  c.translate((out.width - bw * scale) / 2, (out.height - bh * scale) / 2);
  c.scale(scale, scale); c.translate(-x0 * w, -y0 * h);
  strokes.forEach(s => drawStroke(c, s, w, h));
  return out.toDataURL('image/png');
}
function submitAnswer(tarde) {
  if (!S || S.phase !== 'answer' || submittedRound === S.round) return;
  submittedRound = S.round; if (!tarde) SON.toca('enviao');
  const img = exportPad();
  showWait('¡Enviao!');   // antes de enviar: si el anfitrión es el último, su envío ya abre la votación
  sendGame({ t: 'answer', round: S.round, img });
}

/* ===================== VOTACIÓN ===================== */
$('#vote-grid').onclick = e => {
  const card = e.target.closest('.ans'); if (!card) return;
  const id = card.dataset.id;
  if (id === myPid) { toast('A ti mismo no te puedes votar, ceporro'); return; }
  picks.has(id) ? picks.delete(id) : picks.add(id);
  card.classList.toggle('picked', picks.has(id)); SON.toca(picks.has(id) ? 'marca' : 'desmarca');
};
$('#b-vote').onclick = () => submitVote();
function submitVote() {
  if (!S || S.phase !== 'vote' || votedRound === S.round) return;
  votedRound = S.round; SON.toca('enviao');
  const sel = [...picks];
  showWait('¡Votao!');    // igual: el voto del anfitrión puede cerrar la ronda al instante
  sendGame({ t: 'vote', round: S.round, picks: sel });
}

/* ===================== PREMIOS =====================
   Cada móvil los monta solo con el marcador que ya tiene, así que salen en todos los conectados. */
let awardTimers = [];
/* Puestos por puntos: los empatados comparten puesto. Con 0 puntos no hay premio que valga. */
function podium(players) {
  const pts = [...new Set(players.map(p => p.score))].filter(n => n > 0).sort((a, b) => b - a).slice(0, 3);
  return [0, 1, 2].map(i => i < pts.length ? players.filter(p => p.score === pts[i]).map(p => p.name) : []);
}
function joinNames(n) {
  if (n.length > 3) return n.slice(0, 2).join(', ') + ' y ' + (n.length - 2) + ' más';
  return n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1] : (n[0] || '');
}
function fitNames() {
  document.querySelectorAll('.pm-name').forEach(el => {
    const s = el.firstElementChild, w = el.clientWidth * 0.92, h = el.clientHeight;
    if (!w || !h) return;
    let f = h * 0.68; s.style.fontSize = f + 'px';
    while (f > 6 && (s.offsetWidth > w || s.offsetHeight > h || s.scrollWidth > s.offsetWidth + 1)) { f -= 0.5; s.style.fontSize = f + 'px'; }
  });
}
function stopAwards() { awardTimers.forEach(clearTimeout); awardTimers = []; $('#pm-conf').innerHTML = ''; }
function showAwards() {
  if (!S || S.phase !== 'end' || awardsOn) return;
  stopAwards(); awardsOn = true;
  const places = podium(S.players), scr = $('#s-premios'), slot = n => $('.pm-slot.p' + n);
  scr.classList.remove('done');
  [1, 2, 3].forEach(n => {
    const names = places[n - 1];
    slot(n).classList.remove('in'); slot(n).classList.toggle('empty', !names.length);
    slot(n).querySelector('.pm-name span').textContent = names.length ? joinNames(names) : 'Desierto';
  });
  show('premios'); fitNames();
  const at = (ms, fn) => awardTimers.push(setTimeout(fn, ms));
  let t = 700;
  for (const n of [3, 2, 1]) {
    const full = places[n - 1].length > 0;
    at(t, () => slot(n).classList.add('in'));
    if (full) at(t + 480, () => { SON.toca('trofeo', n); buzz(n === 1 ? [120, 60, 220] : 70); });
    if (n === 1) { at(t + 850, () => SON.toca('jota')); at(t + 700, confetti); }
    t += full ? 1700 : 700;
  }
  at(t, () => scr.classList.add('done'));
}
function confetti(donde = '#pm-conf') {
  const col = ['#E8A317', '#A3213A', '#5E7F1E', '#2E6FB7', '#FFF6E0'];
  $(donde).innerHTML = Array.from({ length: 46 }, (_, i) =>
    `<i style="left:${(Math.random() * 100).toFixed(1)}%;background:${col[i % 5]};animation-delay:${(Math.random() * 1.6).toFixed(2)}s;animation-duration:${(2.4 + Math.random() * 2).toFixed(2)}s"></i>`).join('');
}
/* «¡Otra pieza!»: el anfitrión vuelve a montar el alboroque y los demás a elegir avatar, sin que nadie salga del convite. */
function otraPieza() {
  if (!S) return;
  stopAwards(); rest = 'edit';
  if (soyJefe()) { $('#in-room').value = S.room; renderSettings(); show('create'); sendGame({ t: 'nueva' }); }
  else { renderAvatars(); show('avatar'); }
}
function backToConvite() {
  if (!S || rest !== 'edit') return false;
  red().send({ t: 'hello', key: me.key, name: me.name, avatar: me.avatar, v: 1 });
  rest = 'ready'; render(true);
  return true;
}
/* Alto real de la ventana: en Safari 100vh cuenta también lo que tapa la barra. */
function setVh() {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;   // teclado abierto
  document.documentElement.style.setProperty('--vh', window.innerHeight / 100 + 'px');
  fitNames(); syncThumb(); rieles(); fitSala(); fitFicha();
}
window.addEventListener('resize', setVh); setVh();
document.addEventListener('focusout', () => setTimeout(setVh, 300));

/* ===================== RELOJ ===================== */
let laughEnd = 0, lastBeep = -1;
SON.si(() => prefs.sound);
function buzz(p) { if (!prefs.vib) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
setInterval(() => {
  if (!S) return;
  const left = Math.max(0, Math.ceil((localDeadline - Date.now()) / 1000));
  if (S.juego === 'pinta') { if (S.phase !== 'lobby') PINTA.reloj(left); }
  else if (S.phase === 'answer') {
    const t = $('#t-answer'); t.textContent = left; t.classList.toggle('hurry', left <= 5);
    $('#t-wait').textContent = left ? `(${left} s)` : '';
    if (left <= 5 && left > 0 && left !== lastBeep && current === 'answer') { lastBeep = left; SON.toca('tic', left);
      buzz([[90, 60, 90, 60, 160], [90, 60, 120], 110, 80, 60][left - 1]); }   // cada segundo aprieta más
    if (left === 0 && submittedRound !== S.round && current === 'answer') { buzz(300); SON.toca('tiempo'); submitAnswer(true); }
  } else if (S.phase === 'vote') {
    $('#t-vote').textContent = left;
    $('#t-wait').textContent = left ? `(${left} s)` : '';
    if (left === 0 && votedRound !== S.round && current === 'vote') submitVote();
  } else if (S.phase === 'end') {
    $('#t-laugh').textContent = Math.max(0, Math.ceil((laughEnd - Date.now()) / 1000));
    if (Date.now() >= laughEnd && !awardsOn && current === 'end' && $('#overlay').classList.contains('hidden')) showAwards();
  }
}, 200);

renderAvatars();
if (!Net.native && !Net.web && !ONLINE.page) document.title += ' (modo navegador)';

/* ===================== ACTUALIZACIONES (Releases de GitHub) ===================== */
const Upd = { info: null };
const hasUpd = () => !!(window.Android && Android.checkUpdate);
function cleanNotes(t) {
  return String(t || '').replace(/\r/g, '').replace(/[*_`#>]/g, '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 6).join('\n').slice(0, 400);
}
function offerUpdate(u) {
  const mb = u.size ? ' (' + (u.size / 1048576).toFixed(1) + ' MB)' : '';
  overlay('¡Hay versión nueva!\nTienes la ' + u.current + ' y ya está la ' + u.latest + mb + '.\n\n' + cleanNotes(u.notes),
    [['Actualizar', () => startUpdate(u)], ['Más tarde', () => { store.set('skipVer', u.latest); hideOverlay(); }]]);
}
function startUpdate(u) {
  if (!u || !u.url) return;
  overlay('Descargando la versión ' + u.latest + '…', []);
  Android.installUpdate(u.url);
}
if (hasUpd()) {
  $('#app-ver').textContent = Android.appVersion();
  $('#b-update').onclick = () => { toast('Mirando si hay versión nueva…'); Android.checkUpdate(true); };
  setTimeout(() => Android.checkUpdate(false), 1500);
} else {
  $('#upd-card').classList.add('hidden');
}

/* ===================== IPHONE: invitación con QR ===================== */
// Las IP privadas de wifi primero (192.168.x, 10.x, 172.16-31.x).
function inviteUrls() {
  if (!H || !H.webPort || !H.ips) return [];
  const ips = String(H.ips).split(',').map(x => x.trim()).filter(Boolean);
  const score = ip => /^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3;
  return ips.sort((a, b) => score(a) - score(b)).map(ip => 'http://' + ip + ':' + H.webPort + '/');
}
let inviteShown = '';
/* Panel de la izquierda: cómo se entra. Con QR si lo hay; si no, se dice dónde estamos. */
function renderInvite() {
  const urls = nube ? [Nube.enlace()] : inviteUrls(), hay = urls.length > 0;
  $('#qr-img').classList.toggle('hidden', !hay);
  $('#b-share').classList.toggle('hidden', !nube);
  $('#qr-title').textContent = nube ? Nube.code : hay ? '¿Hay iPhones en el convite?' : H ? '¡Alboroque montao!' : '¡Ya estás dentro!';
  $('#qr-title').classList.toggle('codigo', nube);
  $('#qr-desc').textContent = nube ? 'Este es el código. Mándalo, o que apunten la cámara aquí: se juega sin instalar nada.'
    : hay ? 'Que apunten la cámara aquí (misma wifi) y se abre el juego en Safari. Los Android lo ven en «Únete al convite».'
    : H ? 'Los demás lo verán en «Únete al convite» si están en la misma wifi.' + (S.ips ? ' Tu IP: ' + S.ips : '')
    : S.juego === 'pinta' ? 'Vete calentando el dedo y elige cuadrilla: con la flecha te pasas a la otra.'
    : 'Vete calentando el dedo, que hay que dibujar. Y acuérdate: se salva quien piensa como la mayoría.';
  $('#qr-url').textContent = nube ? urls[0].replace('https://', '') : urls.join('  ·  ');
  if (inviteShown !== urls.join()) { inviteShown = urls.join(); $('#qr-img').innerHTML = hay ? QR.svg(urls[0]) : ''; }
}
/* El nombre del alboroque, tan grande como quepa en el letrero; si es largo, en dos líneas */
function fitSala() {
  const el = $('#lobby-room'), w = el.clientWidth, alto = el.parentNode.clientHeight;
  if (!w) return;
  const r = document.createRange(); r.selectNodeContents(el);
  const cabe = f => { el.style.fontSize = f + 'px'; return r.getBoundingClientRect().width <= w; };
  let f = alto * 0.36;
  el.classList.remove('dos');
  while (f > alto * 0.27 && !cabe(f)) f -= 1;
  if (!cabe(f)) { el.classList.add('dos'); el.style.fontSize = alto * 0.235 + 'px'; }
}

/* ===================== DOS PANTALLAS (plegables) =====================
   Con el móvil a medio doblar, arriba van la pregunta, el reloj y el marcador (arriba.html) y abajo se juega.
   En Android parte la pantalla la app; en la web, el marco dos.html, que lleva dentro el juego. */
const DOS = (() => {
  const A = window.Android && Android.partir ? window.Android : null;
  const marco = !A && window.parent !== window;
  const di = o => window.parent.postMessage(o, location.origin);
  const LEMAS = { avatar: 'Elige quién eres y pon tu nombre', mode: 'Monta el alboroque o apúntate a uno', juego: '¿A qué jugamos?', crearp: 'Pinta y calla', create: 'Pon el alboroque a tu gusto', join: 'Busca el convite y ¡pa\' dentro!',
    settings: 'Ajustes', ranking: 'Los más ceporros de este móvil', credits: 'Hecho en La Mancha', minis: 'Minijuegos', aguava: '¡Agua va! ¡Cuidao con la cabeza!', tiro: 'Tiro de reja', moza: 'A por la moza', ropa: 'Los trajes del mozo', rejatop: 'Los más brutos tirando la reja' };
  let P = null, on = false, antes = '';
  function toca() {
    if (!P || prefs.dos === 'no' || (prefs.dos !== 'si' && !P.medio) || current === 'home' || current === 'aguava' || current === 'reja' || current === 'moza') return false;
    const alto = P.h - P.bottom;
    if (alto < 250) return false;
    // si la mitad de abajo es apaisada cabe todo; si es casi cuadrada, solo se parte durante la partida
    return P.w > alto * 1.25 || ['answer', 'wait', 'vote', 'results', 'end', 'pinta', 'pacabo', 'pfinal'].includes(current);
  }
  const ficha = (p, i, x) => Object.assign({ n: p.name, a: (avatarById(p.avatar) || AVATARS[0]).img, i, yo: p.id === myPid, fuera: !p.connected }, x);
  function estado() {
    if (current === 'avatar' || current === 'mode') return { txt: LEMAS[current], solo: 1, gente: [ficha({ id: myPid, name: me.name || (avatarById(me.avatar) || {}).n || '', avatar: me.avatar, connected: true }, '')] };
    if (!S || LEMAS[current]) return { logo: 1, txt: LEMAS[current] || '' };
    if (current === 'lobby') return { grande: 1, txt: (nube && Nube.code) || S.room, medios: 1, gente: S.players.map(p => ficha(p, '')) };
    if (S.juego === 'pinta') return PINTA.arriba();
    if (S.phase === 'end') return current === 'premios' ? { logo: 1, txt: '¡Entrega de premios!' }
      : { grande: 1, txt: '¡El Ceporro del Pueblo!', solo: (S.loser || []).length < 3, gente: (S.loser || []).map(id => ficha(playerById(id), '')) };
    if (!S.question) return { logo: 1, txt: '' };
    const c = CATS[S.question.c], k = S.phase === 'answer' ? 'answered' : S.phase === 'vote' ? 'voted' : '';
    return { q: S.question.q, cat: c.n, ci: c.ico, col: c.col, t: k ? Math.max(0, Math.ceil((localDeadline - Date.now()) / 1000)) : null,
      gente: [...S.players].sort((a, b) => b.score - a.score).map(p => ficha(p, p.score, { ok: !!(k && p[k]), mas: S.phase === 'results' && !!((S.result || {})[p.id] || {}).point })) };
  }
  function repasa() {
    const si = toca();
    if (si !== on) {
      on = si; antes = '';
      document.body.classList.toggle('dos', on);
      if (A) A.partir(on); else if (marco) di({ dos: 'partir', si: on });
    }
    if (!on) return;
    const e = estado(), j = JSON.stringify(e);
    if (j === antes) return;
    antes = j;
    if (A) A.arriba(j); else di({ dos: 'pinta', e });
  }
  /* Fuera de la app, el modo necesita el marco: se cambia de página, y solo si no hay partida en marcha */
  const doblado = () => !!(navigator.devicePosture && navigator.devicePosture.type === 'folded');
  function alMarco() {
    if (Net.native || marco || S || prefs.dos === 'no' || !(prefs.dos === 'si' || doblado())) return false;
    location.replace('dos.html' + location.search); return true;
  }
  function pinta() {
    document.querySelectorAll('#seg-dos button').forEach(b => b.classList.toggle('sel', b.dataset.v === prefs.dos));
    $('#dos-nota').textContent = { auto: 'Al dejar el móvil a medio doblar, la pregunta se va arriba y juegas abajo.', si: 'La pantalla se parte siempre que quepa, aunque el móvil no se doble.', no: 'Siempre a pantalla completa.' }[prefs.dos];
  }
  $('#seg-dos').onclick = e => { const b = e.target.closest('button'); if (!b) return; prefs.dos = b.dataset.v; store.set('prefs', prefs); pinta(); if (!alMarco()) repasa(); };
  return {
    pantalla(p) { P = p; repasa(); },
    sala(code) { if (marco) di({ dos: 'sala', code: code || '' }); },
    empieza() {
      pinta();
      if (A) { try { P = JSON.parse(A.pantalla()); } catch (e) {} if (P && !P.w) P = null; }
      else if (marco) { addEventListener('message', e => { if (e.source === window.parent && e.origin === location.origin && e.data && e.data.dos === 'pantalla') this.pantalla(e.data.p); }); di({ dos: 'hola' }); }
      else if (!Net.native) { if (alMarco()) return; if (navigator.devicePosture) navigator.devicePosture.addEventListener('change', alMarco); }
      setInterval(repasa, 150);
    },
  };
})();

/* ===================== IPHONE: entrar desde Safari ===================== */
if (Net.web) {
  // sin crear alboroques ni buscar: se entra directo al convite del móvil que sirve la página
  $('#b-confirm').onclick = () => {
    if (needName() || backToConvite()) return;
    overlay('Uniéndote al convite…', []);
    Net.connect();
  };
}
if (ONLINE.page) {
  ONLINE.sala = limpiaCodigo(new URLSearchParams(location.search).get('sala'));
  if (ONLINE.sala) { renderAvatars(); show('avatar'); toast('Convite ' + ONLINE.sala + ': elige avatar, pon tu nombre ¡y a jugar!'); }
}
if (Net.web || ONLINE.page) {
  // el iPhone no tiene botón de atrás del sistema: uno propio en las pantallas sueltas
  $('#web-back').onclick = () => window.onBack();
  // vibración: Safari no la tiene
  if (!navigator.vibrate) $('#pref-vib').closest('label').classList.add('hidden');
}
// Safari (y Chrome) solo dejan sonar el audio tras un toque: lo desbloqueamos al primero
document.addEventListener('pointerdown', () => {
  SON.arranca();
}, { capture: true });
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('#reac') && !['b-send', 'b-vote'].includes(b.id)) SON.toca('toque'); });
/* Muesca de la cámara: la app nos dice cuánto tapa para no poner letras debajo */
function muesca(m) { for (const k of ['t', 'l', 'r']) document.documentElement.style.setProperty('--n' + k, ((m && m[k]) || 0) + 'px'); setVh(); }
if (window.Android && Android.muesca) try { muesca(JSON.parse(Android.muesca())); } catch (e) {}
DOS.empieza();

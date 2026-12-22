'use strict';
/* ¡ERES MU CEPOOORRO! — lógica del juego.
 * El móvil que crea la sala es el árbitro (estado "H"); el resto son clientes.
 * El anfitrión también juega: sus acciones se procesan en local.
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
  return a ? `<img class="${cls}" src="${a.img}" alt="${esc(a.n)}">` : `<span class="${cls} emo">${esc(id || '❔')}</span>`;
}
const prefs = Object.assign({ sound: true, vib: true }, store.get('prefs', {}));
const VOTE_TIME = 40;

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
if (!Net.native && !Net.web) me.key += '-' + rnd();
if (Net.web) document.body.classList.add('web');

/* ===================== ESTADO ===================== */
let H = null;            // estado del árbitro (solo si soy anfitrión)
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
let pidSeq = 0;
function hostCreate(room) {
  H = { room, settings: { target: settings.target, time: settings.time, cats: playCats() }, phase: 'lobby', players: {}, order: [], round: 0, question: null,
        deadline: 0, answers: {}, votes: {}, result: null, loser: null, deck: [], timer: null, roundPlayers: [], ips: '' };
  document.body.classList.add('is-host');
  const p = hostAddPlayer(me.key, me.name, me.avatar, 'local');
  myPid = p.id;
  Net.host(room);
  hostPush();
}
function hostAddPlayer(key, name, avatar, cid) {
  let p = Object.values(H.players).find(x => x.key === key);
  if (p) Object.assign(p, { cid, connected: true, name, avatar });
  else { p = { id: 'p' + (++pidSeq), key, name, avatar, score: 0, cid, connected: true }; H.players[p.id] = p; H.order.push(p.id); }
  return p;
}
function hostPublic() {
  return {
    t: 'state', room: H.room, phase: H.phase, round: H.round, question: H.question, ips: H.ips,
    timeLeft: Math.max(0, H.deadline - Date.now()), settings: H.settings, result: H.result, loser: H.loser,
    players: H.order.map(id => { const p = H.players[id]; return { id, name: p.name, avatar: p.avatar, score: p.score, connected: p.connected,
      answered: id in H.answers, voted: id in H.votes, inRound: H.roundPlayers.includes(id), host: p.cid === 'local' }; }),
  };
}
function hostPush() { const st = hostPublic(); Net.broadcast(st); onState(st); }
function hostAnswersMsg() { return { t: 'answers', round: H.round, list: H.roundPlayers.map(id => ({ id, img: H.answers[id] || null })) }; }

function hostOnClient(cid, m) {
  if (m.t === 'hello') {
    const p = hostAddPlayer(m.key, String(m.name || 'Anónimo').slice(0, 14), String(m.avatar || '').slice(0, 16), cid);
    Net.sendTo(cid, { t: 'welcome', pid: p.id });
    if ((H.phase === 'vote' || H.phase === 'results' || H.phase === 'end') && H.round) Net.sendTo(cid, hostAnswersMsg());
    hostPush();
    return;
  }
  const p = Object.values(H.players).find(x => x.cid === cid);
  if (p) hostHandle(p.id, m);
}
function hostHandle(pid, m) {
  if (!H.players[pid]) return;
  if (m.t === 'answer' && H.phase === 'answer' && m.round === H.round && H.roundPlayers.includes(pid) && !(pid in H.answers)) {
    H.answers[pid] = typeof m.img === 'string' && m.img.startsWith('data:image/') ? m.img : null;
    hostPush(); hostCheckAnswered();
  } else if (m.t === 'vote' && H.phase === 'vote' && m.round === H.round && H.roundPlayers.includes(pid) && !(pid in H.votes)) {
    H.votes[pid] = (Array.isArray(m.picks) ? m.picks : []).filter(x => x !== pid && H.roundPlayers.includes(x));
    hostPush(); hostCheckVoted();
  }
}
function hostLeave(cid) {
  const p = Object.values(H.players).find(x => x.cid === cid);
  if (!p) return;
  p.connected = false;
  if (H.phase === 'lobby') { delete H.players[p.id]; H.order = H.order.filter(x => x !== p.id); }
  hostPush(); hostCheckAnswered(); hostCheckVoted();
}
const alive = id => H.players[id] && H.players[id].connected;
/* Memoria de preguntas jugadas (en el móvil anfitrión, entre partidas y salas):
   primero salen las nunca vistas; agotadas, las que hace más tiempo que salieron. */
function pickQuestion(cats) {
  const hist = store.get('hist', []);                // textos, de la más antigua a la más reciente
  // Primero la categoría (todas con la misma probabilidad, aunque unos mazos sean más gordos)
  // y luego la pregunta dentro de ella. Si hay varias, se evita repetir categoría seguida.
  const last = H && H.lastCat;
  const choices = cats.length > 1 ? cats.filter(c => c !== last) : cats;
  const cat = choices[Math.floor(Math.random() * choices.length)];
  if (H) H.lastCat = cat;
  const pool = QUESTIONS.filter(q => q.c === cat);
  const pos = new Map(hist.map((t, i) => [t, i]));
  const fresh = pool.filter(q => !pos.has(q.q));
  let q;
  if (fresh.length) q = fresh[Math.floor(Math.random() * fresh.length)];
  else {
    const old = pool.slice().sort((a, b) => pos.get(a.q) - pos.get(b.q));
    const oldest = old.slice(0, Math.max(1, Math.ceil(old.length / 3)));
    q = oldest[Math.floor(Math.random() * oldest.length)];
  }
  const h = hist.filter(t => t !== q.q); h.push(q.q);
  store.set('hist', h.slice(-QUESTIONS.length));
  return q;
}
function hostStartRound() {
  clearTimeout(H.timer);
  H.question = pickQuestion(H.settings.cats);
  H.round++; H.phase = 'answer'; H.answers = {}; H.votes = {}; H.result = null;
  H.roundPlayers = H.order.filter(alive);
  H.deadline = Date.now() + H.settings.time * 1000;
  H.timer = setTimeout(hostEndAnswer, H.settings.time * 1000 + 3500); // margen pa' que lleguen los dibujos
  hostPush();
}
function hostCheckAnswered() { if (H.phase === 'answer' && H.roundPlayers.every(id => (id in H.answers) || !alive(id))) hostEndAnswer(); }
function hostEndAnswer() {
  if (H.phase !== 'answer') return;
  clearTimeout(H.timer);
  H.phase = 'vote'; H.votes = {};
  H.deadline = Date.now() + VOTE_TIME * 1000;
  H.timer = setTimeout(hostEndVote, VOTE_TIME * 1000 + 2500);
  const a = hostAnswersMsg(); Net.broadcast(a); onAnswers(a);
  hostPush();
}
function hostCheckVoted() { if (H.phase === 'vote' && H.roundPlayers.every(id => (id in H.votes) || !alive(id))) hostEndVote(); }
function hostEndVote() {
  if (H.phase !== 'vote') return;
  clearTimeout(H.timer);
  const res = {};
  for (const id of H.roundPlayers) {
    const voters = Object.keys(H.votes).filter(v => v !== id);
    const n = voters.filter(v => H.votes[v].includes(id)).length;
    const blank = !H.answers[id];
    const point = blank || (voters.length > 0 && n * 2 > voters.length);
    res[id] = { n, voters: voters.length, blank, point };
    if (point) H.players[id].score++;
  }
  H.result = res;
  const max = Math.max(...H.order.map(id => H.players[id].score));
  if (max >= H.settings.target) { H.phase = 'end'; H.loser = H.order.filter(id => H.players[id].score === max); }
  else H.phase = 'results';
  H.deadline = 0;
  hostPush();
}
/* Tras los premios: mismo grupo, mismo alboroque, con los ajustes que haya puesto el anfitrión. */
function hostReopen(room) {
  H.room = room; Net.setRoom(room);
  H.settings = { target: settings.target, time: settings.time, cats: playCats() };
  rest = null; hostPush();
}
function hostNewGame() {
  clearTimeout(H.timer);
  for (const id of H.order) H.players[id].score = 0;
  H.order = H.order.filter(alive);
  for (const id in H.players) if (!H.order.includes(id)) delete H.players[id];
  Object.assign(H, { phase: 'lobby', round: 0, question: null, result: null, loser: null, answers: {}, votes: {}, roundPlayers: [], deadline: 0 });
  hostPush();
}

/* ===================== EVENTOS DE RED ===================== */
window.onNative = function (s) {
  const ev = JSON.parse(s);
  switch (ev.type) {
    case 'hosting': if (H) { H.ips = ev.ips; H.webPort = ev.webPort || 0; hostPush(); } break;
    case 'hostError': overlay('No se ha podido montar el alboroque: ' + ev.error, [['Vale', goHome]]); break;
    case 'clientJoin': break;
    case 'clientMsg': if (H) { try { hostOnClient(ev.cid, JSON.parse(ev.data)); } catch (e) { console.error(e); } } break;
    case 'clientLeave': if (H) hostLeave(ev.cid); break;
    case 'rooms': renderRooms(ev.list || []); break;
    case 'connected':
      lastConn = { ip: ev.ip, port: ev.port }; hideOverlay(); Net.stopDiscover();
      Net.send({ t: 'hello', key: me.key, name: me.name, avatar: me.avatar });
      break;
    case 'connectError': overlay('No hay manera de unirse a ese convite 😕 (' + ev.error + ')', [['Vale', hideOverlay]]); break;
    case 'msg': {
      const m = JSON.parse(ev.data);
      if (m.t === 'welcome') myPid = m.pid;
      else if (m.t === 'state') onState(m);
      else if (m.t === 'answers') onAnswers(m);
      break;
    }
    case 'update': {
      Upd.info = ev;
      if (ev.available) { if (ev.manual || (current === 'home' && store.get('skipVer', '') !== ev.latest)) offerUpdate(ev); }
      else if (ev.manual) toast('Ya tienes la última versión (' + ev.current + ') 👌');
      break;
    }
    case 'updateError': if (ev.manual) toast('No se ha podido comprobar. ¿Hay internet?'); break;
    case 'updProgress': $('#ov-text').textContent = 'Descargando la versión ' + (Upd.info ? Upd.info.latest : '') + '…' + (ev.pct >= 0 ? ' ' + ev.pct + '%' : ''); break;
    case 'updNeedPerm':
      overlay('Android pide permiso para que el juego instale su actualización.\n\nActiva «Permitir de esta fuente», vuelve aquí y pulsa Actualizar otra vez.',
        [['Actualizar', () => startUpdate(Upd.info)], ['Más tarde', hideOverlay]]);
      break;
    case 'updInstalling': overlay('Confirma la instalación en la ventana de Android 👇', [['Cerrar', hideOverlay]]); break;
    case 'updDone': hideOverlay(); break;
    case 'updCancelled': overlay('Actualización cancelada. Puedes hacerla cuando quieras desde Ajustes.', [['Vale', hideOverlay]]); break;
    case 'updFailed':
      overlay('No se ha podido actualizar 😕\n' + (ev.error || ''),
        [['Descargar en el navegador', () => { Android.openUrl(Upd.info ? (Upd.info.url || Upd.info.page) : ''); hideOverlay(); }], ['Cerrar', hideOverlay]]);
      break;
    case 'disconnected':
      if (leaving || H) break;
      overlay('Se ha perdío la conexión con el anfitrión 📵', [['Reconectar', reconnect], ['Salir', goHome]]);
      break;
  }
};
function reconnect() { if (lastConn) { overlay('Reconectando…', []); Net.connect(lastConn.ip, lastConn.port); } }

/* ===================== CLIENTE: RENDER ===================== */
const playerById = id => (S && S.players.find(p => p.id === id)) || { name: '¿?', avatar: '' };
function onAnswers(m) { answers = m; if (S && (S.phase === 'vote' || S.phase === 'results' || S.phase === 'end')) render(); }
function onState(st) {
  if (!myPid) return;
  const key = st.phase + ':' + st.round;
  const changed = key !== lastPhaseKey;
  lastPhaseKey = key;
  S = st;
  if (st.timeLeft) localDeadline = Date.now() + st.timeLeft;
  if (changed) {
    // partida nueva: las rondas vuelven a empezar por la 1, así que lo enviado antes ya no cuenta
    if (st.phase === 'lobby') { submittedRound = votedRound = -1; answers = { round: -1, list: [] }; }
    if (st.phase === 'answer') { picks = new Set(); clearPad(); }
    if (st.phase === 'vote') picks = new Set();
    if (st.phase === 'end') { laughEnd = Date.now() + LAUGH_TIME * 1000; awardsOn = false; recordGame(st); }
    if (st.phase !== 'lobby') { rest = null; stopAwards(); }
    if (st.phase === 'answer' || st.phase === 'end') buzz(st.phase === 'end' ? [200, 100, 200, 100, 400] : 80);
  }
  render(changed);
}

function pRow(p, extra = '') {
  return `<div class="p ${p.connected ? '' : 'off'}"><span class="av">${avHtml(p.avatar)}</span>
    <span class="nm ${p.id === myPid ? 'me' : ''}">${esc(p.name)}${p.host ? ' <span class="crown">👑</span>' : ''}</span>${extra}</div>`;
}
function qHtml() {
  const c = CATS[S.question.c];
  return { html: `<small>${c.ico} ${esc(c.n)}</small>${esc(S.question.q)}`, col: c.col };
}
function setQ(el) { const q = qHtml(); el.innerHTML = q.html; el.style.background = q.col; }

function render(changed) {
  if (!S) return;
  const meP = S.players.find(p => p.id === myPid);
  const inRound = meP && meP.inRound;
  // Entre pieza y pieza cada uno está a lo suyo: no se le saca de donde esté hasta que empiece la siguiente
  if (S.phase === 'lobby' && (rest === 'edit' || current === 'premios')) return;
  if (S.phase === 'end' && (rest === 'edit' || (awardsOn && !rest))) return;
  switch (rest === 'ready' ? 'lobby' : S.phase) {
    case 'lobby': {
      show('lobby');
      $('#lobby-room').textContent = S.room;
      $('#lobby-ip').textContent = H ? (S.ips ? 'Tu IP: ' + S.ips : '') : 'Dentro del convite';
      renderInvite();
      $('#lobby-players').innerHTML = S.players.map(p => pRow(p)).join('');
      const catTxt = S.settings.cats.length === Object.keys(CATS).length ? 'Mezcla de todo' : S.settings.cats.map(c => CATS[c].ico + ' ' + CATS[c].n).join(', ');
      $('#lobby-cfg').textContent = `Pierde quien llegue a ${S.settings.target} puntos · ${S.settings.time} s por pregunta · ${catTxt}`;
      $('#b-start').disabled = S.players.filter(p => p.connected).length < 2;
      $('#b-start').textContent = S.players.length < 3 ? '¡Empezar! (mejor con 3 o más)' : '¡Empezar!';
      break;
    }
    case 'answer': {
      if (!inRound) { showWait('Te toca esperar a la siguiente'); break; }
      if (submittedRound === S.round) { showWait('¡Enviao!'); break; }
      if (changed || !$('#s-answer').classList.contains('on')) {
        show('answer');
        const c = CATS[S.question.c];
        $('#qbar').style.background = c.col;
        $('#q-cat').textContent = c.ico + ' ' + c.n;
        $('#q-text').textContent = S.question.q;
        requestAnimationFrame(resizePad);
      }
      break;
    }
    case 'vote': {
      if (!inRound || votedRound === S.round || answers.round !== S.round) { showWait(inRound && votedRound === S.round ? '¡Votao!' : 'Esperando votos…'); break; }
      show('vote');
      setQ($('#vote-q'));
      $('#vote-grid').innerHTML = answers.list.map(a => {
        const p = playerById(a.id), mine = a.id === myPid;
        return `<div class="ans ${mine ? 'mine' : ''} ${picks.has(a.id) ? 'picked' : ''}" data-id="${esc(a.id)}">
          ${a.img ? `<img src="${a.img}" alt="">` : `<div class="blank">🤐<br>No ha contestao</div>`}
          <div class="who">${avHtml(p.avatar, 'avs')}<span>${mine ? 'Tu respuesta' : esc(p.name)}</span></div>
          <div class="stamp">¡CEPORRO!</div></div>`;
      }).join('');
      break;
    }
    case 'results': case 'end': {
      const grid = answers.round === S.round ? answers.list.map(a => {
        const p = playerById(a.id), r = (S.result || {})[a.id] || {};
        return `<div class="ans ${r.point ? 'point' : 'safe'}">
          ${a.img ? `<img src="${a.img}" alt="">` : `<div class="blank">🤐<br>No ha contestao</div>`}
          <span class="votes">${r.blank ? 'en blanco' : r.n + '/' + r.voters}</span>
          <div class="who">${avHtml(p.avatar, 'avs')}<span>${esc(p.name)}</span></div>
          <div class="stamp">+1 CEPORRO</div></div>`;
      }).join('') : '';
      const sorted = [...S.players].sort((a, b) => b.score - a.score);
      const score = sorted.map(p => pRow(p, `<span class="bar"><i style="width:${Math.min(100, p.score / S.settings.target * 100)}%"></i></span><span class="pts">${p.score}</span>`)).join('');
      if (S.phase === 'results') {
        show('results');
        setQ($('#res-q'));
        $('#res-grid').innerHTML = grid;
        $('#res-score').innerHTML = score;
      } else {
        show('end');
        $('#end-loser').innerHTML = (S.loser || []).map(id => { const p = playerById(id); return `<div>${avHtml(p.avatar, 'big-av')}${esc(p.name)}</div>`; }).join('');
        $('#end-score').innerHTML = score;
      }
      break;
    }
  }
}
function showWait(title) {
  show('wait');
  $('#wait-title').textContent = title;
  setQ($('#wait-q'));
  const k = S.phase === 'answer' ? 'answered' : 'voted';
  $('#wait-players').innerHTML = S.players.filter(p => p.inRound).map(p => pRow(p, `<span class="st">${p[k] ? '✅ listo' : '⏳'}</span>`)).join('');
}

/* ===================== PANTALLAS ===================== */
let current = 'home';
function show(id) {
  if (current === id) return;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + id));
  current = id;
  document.body.dataset.screen = id;
  if (id === 'avatar') requestAnimationFrame(() => { const c = $('#avatars .sel'); if (c) c.scrollIntoView({ block: 'center' }); syncThumb(); });
  if (id === 'join') { Net.discover(); renderRooms([]); } else Net.stopDiscover();
}
function overlay(text, buttons) {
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
  if (H) { clearTimeout(H.timer); Net.stopHost(); H = null; }
  Net.disconnect();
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
  const backTo = { avatar: 'home', mode: 'avatar', settings: 'home', ranking: 'home', credits: 'home', create: 'mode', join: 'mode' };
  if (backTo[current]) { show(backTo[current]); return 'ok'; }
  askLeave(); return 'ok';
};

/* ===================== INICIO ===================== */
function renderAvatars() {
  $('#avatars').innerHTML = AVATARS.map(a => `<button class="avcard ${a.id === me.avatar ? 'sel' : ''}" data-a="${a.id}">
    <img src="${a.img}" alt=""><span class="avname">${esc(a.n)}</span><i class="check">✔</i></button>`).join('');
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
function openHowto() { $('#howto').classList.add('open'); $('#howto').setAttribute('aria-hidden', 'false'); $('#howto .oc-body').scrollTop = 0; }
function closeHowto() { $('#howto').classList.remove('open'); $('#howto').setAttribute('aria-hidden', 'true'); }
const homeMenu = $('#home-menu');
const closeMenu = () => homeMenu.classList.remove('open');
$('#b-menu').onclick = () => homeMenu.classList.toggle('open');
$('#hm-shade').onclick = closeMenu;
$('#b-howto').onclick = () => { closeMenu(); openHowto(); };
$('#b-howto-close').onclick = closeHowto;
$('#b-confirm').onclick = () => {
  if (needName() || backToConvite()) return;
  const a = avatarById(me.avatar);
  $('#me-card').innerHTML = `${avHtml(me.avatar, 'me-av')}<div><b>${esc(me.name)}</b><small>${esc(a ? a.n : '')}</small></div>`;
  show('mode');
};
$('#b-create').onclick = () => { if (needName()) return; $('#in-room').value = 'Casa de ' + me.name; renderSettings(); show('create'); };
$('#b-join').onclick = () => { if (needName()) return; show('join'); };

/* ----- ajustes ----- */
$('#pref-sound').checked = prefs.sound; $('#pref-vib').checked = prefs.vib;
$('#pref-sound').onchange = e => { prefs.sound = e.target.checked; store.set('prefs', prefs); if (prefs.sound) beep(880, 0.1); };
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
  $('#rank-list').innerHTML = r.length ? `<div class="rk head"><span></span><span>Jugador</span><span>🐴 Veces<br>ceporro</span><span>Partidas</span></div>` +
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
    return `<button data-c="${k}" class="cr-row ${on ? 'sel' : ''}" ${settings.mix ? 'disabled' : ''}><span class="ck">${on ? '✓' : ''}</span><span class="em">${c.ico}</span><span class="tx">${esc(c.n)}</span><small>${Q[k].length}</small></button>`;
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
  if (H) hostReopen(room); else hostCreate(room);
};

function renderRooms(list) {
  const el = $('#rooms');
  if (!list.length) { el.innerHTML = '<p class="muted">Buscando alboroques en la wifi… 📡</p>'; return; }
  el.innerHTML = list.map(r => `<button data-ip="${esc(r.ip)}" data-port="${r.port}">🏠 ${esc(r.name)} <small>${Net.native ? esc(r.ip) : ''}</small></button>`).join('');
}
$('#rooms').onclick = e => { const b = e.target.closest('button'); if (!b) return; overlay('Conectando…', []); Net.connect(b.dataset.ip, +b.dataset.port); };
$('#b-ip').onclick = () => { const ip = $('#in-ip').value.trim(); if (!ip) return; overlay('Conectando…', []); Net.connect(ip, 47800); };

$('#b-start').onclick = () => H && hostStartRound();
$('#b-next').onclick = () => H && hostStartRound();
$('#b-again').onclick = () => showAwards();
$('#b-pieza').onclick = otraPieza;
$('#b-force').onclick = () => { if (!H) return; if (H.phase === 'answer') hostEndAnswer(); else if (H.phase === 'vote') hostEndVote(); };
$('#b-leave').onclick = askLeave;
$('#b-leave2').onclick = askLeave;

function sendGame(m) { if (H) hostHandle(myPid, m); else Net.send(m); }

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
function submitAnswer() {
  if (!S || S.phase !== 'answer' || submittedRound === S.round) return;
  submittedRound = S.round;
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
  card.classList.toggle('picked', picks.has(id));
};
$('#b-vote').onclick = () => submitVote();
function submitVote() {
  if (!S || S.phase !== 'vote' || votedRound === S.round) return;
  votedRound = S.round;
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
    if (full) at(t + 480, () => { beep(n === 1 ? 160 : 200, 0.12); buzz(n === 1 ? [120, 60, 220] : 70); });
    if (full && n > 1) at(t + 800, () => beep(n === 3 ? 520 : 660, 0.14));
    if (n === 1) { [523, 659, 784, 1047].forEach((f, i) => at(t + 800 + i * 150, () => beep(f, i === 3 ? 0.45 : 0.13))); at(t + 700, confetti); }
    t += full ? 1700 : 700;
  }
  at(t, () => scr.classList.add('done'));
}
function confetti() {
  const col = ['#E8A317', '#A3213A', '#5E7F1E', '#2E6FB7', '#FFF6E0'];
  $('#pm-conf').innerHTML = Array.from({ length: 46 }, (_, i) =>
    `<i style="left:${(Math.random() * 100).toFixed(1)}%;background:${col[i % 5]};animation-delay:${(Math.random() * 1.6).toFixed(2)}s;animation-duration:${(2.4 + Math.random() * 2).toFixed(2)}s"></i>`).join('');
}
/* «¡Otra pieza!»: el anfitrión vuelve a montar el alboroque y los demás a elegir avatar, sin que nadie salga del convite. */
function otraPieza() {
  if (!S) return;
  stopAwards(); rest = 'edit';
  if (H) { $('#in-room').value = H.room; renderSettings(); show('create'); hostNewGame(); }
  else { renderAvatars(); show('avatar'); }
}
function backToConvite() {
  if (!S || rest !== 'edit') return false;
  Net.send({ t: 'hello', key: me.key, name: me.name, avatar: me.avatar });
  rest = 'ready'; render(true);
  return true;
}
/* Alto real de la ventana: en Safari 100vh cuenta también lo que tapa la barra. */
function setVh() {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;   // teclado abierto
  document.documentElement.style.setProperty('--vh', window.innerHeight / 100 + 'px');
  fitNames(); syncThumb();
}
window.addEventListener('resize', setVh); setVh();
document.addEventListener('focusout', () => setTimeout(setVh, 300));

/* ===================== RELOJ ===================== */
let laughEnd = 0, lastBeep = -1, actx = null;
function beep(f, d) {
  if (!prefs.sound) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; g.gain.value = 0.07; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch (e) {}
}
function buzz(p) { if (!prefs.vib) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} }
setInterval(() => {
  if (!S) return;
  const left = Math.max(0, Math.ceil((localDeadline - Date.now()) / 1000));
  if (S.phase === 'answer') {
    const t = $('#t-answer'); t.textContent = left; t.classList.toggle('hurry', left <= 5);
    $('#t-wait').textContent = left ? `(${left} s)` : '';
    if (left <= 5 && left > 0 && left !== lastBeep && current === 'answer') { lastBeep = left; beep(700 + (5 - left) * 120, 0.08); }
    if (left === 0 && submittedRound !== S.round && current === 'answer') { buzz(300); submitAnswer(); }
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
if (!Net.native) document.title += ' (modo navegador)';

/* ===================== ACTUALIZACIONES (Releases de GitHub) ===================== */
const Upd = { info: null };
const hasUpd = () => !!(window.Android && Android.checkUpdate);
function cleanNotes(t) {
  return String(t || '').replace(/\r/g, '').replace(/[*_`#>]/g, '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 6).join('\n').slice(0, 400);
}
function offerUpdate(u) {
  const mb = u.size ? ' (' + (u.size / 1048576).toFixed(1) + ' MB)' : '';
  overlay('¡Hay versión nueva! 🎉\nTienes la ' + u.current + ' y ya está la ' + u.latest + mb + '.\n\n' + cleanNotes(u.notes),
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
function renderInvite() {
  const box = $('#lobby-qr'), urls = inviteUrls();
  if (!urls.length) { box.classList.add('hidden'); inviteShown = ''; return; }
  box.classList.remove('hidden');
  if (inviteShown === urls.join()) return;
  inviteShown = urls.join();
  $('#qr-img').innerHTML = QR.svg(urls[0]);
  $('#qr-url').textContent = urls.join('  ·  ');
}

/* ===================== IPHONE: entrar desde Safari ===================== */
if (Net.web) {
  // sin crear alboroques ni buscar: se entra directo al convite del móvil que sirve la página
  $('#b-confirm').onclick = () => {
    if (needName() || backToConvite()) return;
    overlay('Uniéndote al convite…', []);
    Net.connect();
  };
  // el iPhone no tiene botón de atrás del sistema: uno propio en las pantallas sueltas
  $('#web-back').onclick = () => window.onBack();
  // vibración: Safari no la tiene
  if (!navigator.vibrate) $('#pref-vib').closest('label').classList.add('hidden');
}
// Safari (y Chrome) solo dejan sonar el audio tras un toque: lo desbloqueamos al primero
document.addEventListener('pointerdown', () => {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {}
}, { once: true, capture: true });

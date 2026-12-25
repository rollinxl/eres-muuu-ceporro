'use strict';
/* EL ÁRBITRO — las reglas de la partida, sin saber nada de pantallas ni de redes.
 * Lo usan el móvil anfitrión (modo wifi, app.js) y el servidor de internet (online/worker.js).
 *   io.send(cid, msg)   manda a un jugador          io.all(msg)    manda a todos
 *   io.timer(ms|null)   avisa con tick() pasados ms  io.drop(cid)   cierra una conexión repetida
 *   io.hist(lista?)     lee o guarda las preguntas ya jugadas, de la más antigua a la más reciente
 */
(function (root) {
  const VOTE_TIME = 40, MAX_PLAYERS = 16;
  const AUSENTE = 12000;              // por internet: margen para volver antes de no esperarte más
  const { CATS, QUESTIONS } = root.CEPO;
  const IMG = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const okImg = s => typeof s === 'string' && s.length < 420000 && IMG.test(s);
  const REAC = ['😂', '👏', '🤦', '🐴', '🔥'];
  const CAMPOS = ['nube', 'boss', 'room', 'settings', 'phase', 'players', 'order', 'seq', 'round', 'question', 'deadline', 'due', 'pausa',
    'votes', 'result', 'loser', 'roundPlayers', 'lastCat', 'ips'];

  function cleanSettings(s, prev) {
    s = s || {};
    const cats = (Array.isArray(s.cats) ? s.cats : []).filter((c, i, a) => typeof c === 'string' && Object.prototype.hasOwnProperty.call(CATS, c) && a.indexOf(c) === i);
    return { target: [5, 7, 10, 15].includes(s.target) ? s.target : (prev ? prev.target : 10),
      time: [20, 30, 45, 60].includes(s.time) ? s.time : (prev ? prev.time : 30),
      cats: cats.length ? cats : (prev ? prev.cats : Object.keys(CATS)) };
  }
  const texto = (s, n, d) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) || d;

  /* Primero la categoría (todas con la misma probabilidad, sin repetir la anterior) y luego la pregunta:
     salen las nunca vistas y, agotadas, una de las que hace más tiempo que salieron. */
  function pickQuestion(cats, last, hist) {
    const choices = cats.length > 1 ? cats.filter(c => c !== last) : cats;
    const cat = choices[Math.floor(Math.random() * choices.length)];
    const pool = QUESTIONS.filter(q => q.c === cat), pos = new Map(hist.map((t, i) => [t, i]));
    const fresh = pool.filter(q => !pos.has(q.q));
    if (fresh.length) return fresh[Math.floor(Math.random() * fresh.length)];
    const old = pool.slice().sort((a, b) => pos.get(a.q) - pos.get(b.q));
    return old[Math.floor(Math.random() * Math.max(1, Math.ceil(old.length / 3)))];
  }

  class Arbitro {
    constructor(io, datos) {
      Object.assign(this, { nube: false, boss: null, room: '', settings: null, phase: 'lobby', players: {}, order: [], seq: 0, round: 0, question: null,
        deadline: 0, due: 0, pausa: false, votes: {}, result: null, loser: null, roundPlayers: [], lastCat: null, ips: '' }, datos);
      this.settings = cleanSettings(this.settings);
      this.answers = this.answers || {};
      this.io = io;
    }
    datos() { const o = {}; for (const k of CAMPOS) o[k] = this[k]; return o; }   // lo que se guarda (los dibujos, aparte)

    alive(id) { return !!(this.players[id] && this.players[id].connected); }
    vivos() { return this.order.filter(id => this.alive(id)); }
    porCid(cid) { return Object.values(this.players).find(p => p.connected && p.cid === cid); }
    /* Quien manda. En wifi, el móvil que la monta. Por internet, quien la creó, y si no está, el primero que siga dentro. */
    jefe() {
      if (!this.nube) { const p = this.porCid('local'); return p ? p.id : null; }
      const c = Object.values(this.players).find(p => p.key === this.boss);
      return c && c.connected ? c.id : (this.vivos()[0] || null);
    }
    addPlayer(key, name, avatar, cid) {
      let p = Object.values(this.players).find(x => x.key === key);
      if (p) {
        const viejo = p.connected && p.cid !== cid ? p.cid : null;
        Object.assign(p, { cid, connected: true, name, avatar, goneAt: 0 });
        if (viejo != null && this.io.drop) this.io.drop(viejo);
      } else {
        p = { id: 'p' + (++this.seq), key, name, avatar, score: 0, cid, connected: true, goneAt: 0 };
        this.players[p.id] = p; this.order.push(p.id);
      }
      return p;
    }
    publico() {
      const jefe = this.jefe();
      return {
        t: 'state', room: this.room, phase: this.phase, round: this.round, question: this.question, ips: this.ips,
        timeLeft: Math.max(0, this.deadline - Date.now()), settings: this.settings, result: this.result, loser: this.loser,
        players: this.order.map(id => { const p = this.players[id]; return { id, name: p.name, avatar: p.avatar, score: p.score, connected: p.connected,
          answered: id in this.answers, voted: id in this.votes, inRound: this.roundPlayers.includes(id), host: id === jefe }; }),
      };
    }
    push() { this.io.all(this.publico()); }
    msgAnswers() { return { t: 'answers', round: this.round, list: this.roundPlayers.map(id => ({ id, img: this.answers[id] || null })) }; }

    onClient(cid, m) {
      if (!m || typeof m !== 'object') return;
      if (m.t !== 'hello') { const p = this.porCid(cid); if (p) this.handle(p.id, m); return; }
      const key = String(m.key || '').slice(0, 60);
      if (key.length < 8) return;
      if (!Object.values(this.players).some(p => p.key === key) && this.order.length >= MAX_PLAYERS) { this.io.send(cid, { t: 'lleno' }); return; }
      const p = this.addPlayer(key, texto(m.name, 14, 'Anónimo'), texto(m.avatar, 16, ''), cid);
      this.io.send(cid, { t: 'welcome', pid: p.id });
      if (this.round && ['vote', 'results', 'end'].includes(this.phase)) this.io.send(cid, this.msgAnswers());
      if (this.pausa) { this.pausa = false; this.plazo(20000, 3500); }
      this.push();
    }
    handle(pid, m) {
      if (!this.players[pid]) return;
      const juega = this.roundPlayers.includes(pid);
      if (m.t === 'answer' && this.phase === 'answer' && m.round === this.round && juega && !(pid in this.answers)) {
        this.answers[pid] = okImg(m.img) ? m.img : null;
        this.push(); this.checkAnswered();
      } else if (m.t === 'vote' && this.phase === 'vote' && m.round === this.round && juega && !(pid in this.votes)) {
        this.votes[pid] = [...new Set(Array.isArray(m.picks) ? m.picks : [])].filter(x => x !== pid && this.roundPlayers.includes(x));
        this.push(); this.checkVoted();
      } else if (m.t === 'reac' && REAC.includes(m.e)) {
        const p = this.players[pid], now = Date.now();
        if (now - (p.reac || 0) < 400) return;
        p.reac = now; this.io.all({ t: 'reac', pid, e: m.e, n: Math.max(1, Math.min(9, m.n | 0)) });   // n = toques seguidos
      } else if (m.t === 'bye') this.leave(this.players[pid].cid, true);
      else if (pid === this.jefe()) this.mando(m);
    }
    /* Botones de quien manda */
    mando(m) {
      if (m.t === 'start') { if ((this.phase === 'lobby' || this.phase === 'results') && this.vivos().length > 1) this.startRound(); }
      else if (m.t === 'fuerza') { if (this.phase === 'answer') this.endAnswer(); else if (this.phase === 'vote') this.endVote(); }
      else if (m.t === 'nueva') { if (this.phase === 'end') this.newGame(); }
      else if (m.t === 'ajustes' && this.phase === 'lobby') {
        this.room = texto(m.room, 22, this.room); this.settings = cleanSettings(m.settings, this.settings);
        this.push();
      }
    }
    leave(cid, adios) {
      const p = this.porCid(cid);
      if (!p) return;
      p.connected = false; p.goneAt = adios || !this.nube ? 1 : Date.now();
      // Por internet no se borra a quien se corta en la espera: habrá salido un momento a mandar el enlace
      if (this.phase === 'lobby' && (adios || !this.nube)) { delete this.players[p.id]; this.order = this.order.filter(x => x !== p.id); }
      this.push(); this.checkAnswered(); this.checkVoted(); this.arm();
    }

    /* ----- plazos ----- */
    plazo(ms, margen) { this.deadline = Date.now() + ms; this.due = this.deadline + margen; this.arm(); }   // margen pa' que lleguen los dibujos
    seEspera(id) { const p = this.players[id]; return !!p && (p.connected || (this.nube && Date.now() - p.goneAt < AUSENTE)); }
    arm() {
      if (!this.due || this.pausa) { this.io.timer(null); return; }
      const now = Date.now();
      let next = this.due;
      if (this.nube) for (const id of this.roundPlayers) { const p = this.players[id]; if (p && !p.connected && p.goneAt + AUSENTE > now) next = Math.min(next, p.goneAt + AUSENTE); }
      this.io.timer(Math.max(0, next - now) + 20);
    }
    tick() {
      if (!this.due) return;
      if (this.nube && !this.vivos().length) { this.pausa = true; this.arm(); return; }   // no queda nadie: la partida espera
      if (Date.now() >= this.due) { if (this.phase === 'answer') this.endAnswer(); else if (this.phase === 'vote') this.endVote(); return; }
      this.checkAnswered(); this.checkVoted(); this.arm();
    }

    /* ----- rondas ----- */
    startRound() {
      const hist = this.io.hist();
      const q = this.question = pickQuestion(this.settings.cats, this.lastCat, hist);
      this.lastCat = q.c;
      this.io.hist(hist.filter(t => t !== q.q).concat(q.q).slice(-QUESTIONS.length));
      this.round++; this.phase = 'answer'; this.answers = {}; this.votes = {}; this.result = null;
      this.roundPlayers = this.vivos();
      this.plazo(this.settings.time * 1000, 3500);
      this.push();
    }
    completo(en) { return (!this.nube || this.vivos().length > 0) && this.roundPlayers.every(id => (id in en) || !this.seEspera(id)); }
    checkAnswered() { if (this.phase === 'answer' && this.completo(this.answers)) this.endAnswer(); }
    checkVoted() { if (this.phase === 'vote' && this.completo(this.votes)) this.endVote(); }
    endAnswer() {
      if (this.phase !== 'answer') return;
      this.phase = 'vote'; this.votes = {};
      this.plazo(VOTE_TIME * 1000, 2500);
      this.io.all(this.msgAnswers());
      this.push();
    }
    endVote() {
      if (this.phase !== 'vote') return;
      const res = {};
      for (const id of this.roundPlayers) {
        if (!this.players[id]) continue;
        const voters = Object.keys(this.votes).filter(v => v !== id);
        const n = voters.filter(v => this.votes[v].includes(id)).length;
        const blank = !this.answers[id];
        const point = blank || (voters.length > 0 && n * 2 > voters.length);
        res[id] = { n, voters: voters.length, blank, point };
        if (point) this.players[id].score++;
      }
      this.result = res;
      const max = Math.max(...this.order.map(id => this.players[id].score));
      if (max >= this.settings.target) { this.phase = 'end'; this.loser = this.order.filter(id => this.players[id].score === max); }
      else this.phase = 'results';
      this.deadline = this.due = 0; this.arm();
      this.push();
    }
    newGame() {
      for (const id of this.order) this.players[id].score = 0;
      this.order = this.vivos();
      for (const id in this.players) if (!this.order.includes(id)) delete this.players[id];
      Object.assign(this, { phase: 'lobby', round: 0, question: null, result: null, loser: null, answers: {}, votes: {}, roundPlayers: [], deadline: 0, due: 0 });
      this.arm(); this.push();
    }
  }
  Object.assign(root, { Arbitro, okImg, REAC });
})(globalThis);

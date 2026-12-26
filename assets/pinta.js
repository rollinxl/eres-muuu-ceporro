'use strict';
/* EL ÁRBITRO DE «PINTA Y CALLA» — dos cuadrillas, uno pinta y los suyos aciertan a gritos.
 * Aprovecha del árbitro del Ceporro la sala, quién entra y sale, quién manda y los plazos; aquí van los turnos, el robo y los puntos.
 * Fases: lobby → (elige → pinta → [robo] → acabo)… → final. La palabra solo se le manda a quien pinta.
 *   el dibujo viaja en trozos {t:'trazo', r, ops}:  [0,color,grosor] trazo nuevo · [1,x,y,x,y…] puntos (0-1000) · [2] deshacer · [3] borrar todo · [4] dedo levantado
 */
(function (root) {
  const P = root.PALABRAS_PINTA, T_ELIGE = 15, T_ROBO = 20, MAX_PUNTOS = 8000, COLORES = 6;
  const CAMPOS = ['equipos', 'toca', 'jugados', 'pintor', 'eqt', 'palabra', 'dif', 'ofrece', 'res', 'ganador'];
  const METAS = [7, 10, 15, 20], TIEMPOS = [45, 60, 90];
  const limpia = s => ({ juego: 'pinta', target: METAS.includes((s || {}).target) ? s.target : 10, time: TIEMPOS.includes((s || {}).time) ? s.time : 60,
    cats: Object.keys(root.CEPO.CATS) });   // cats: para que las versiones viejas del juego no se atraganten en la espera
  const ent = (n, a, b) => Math.max(a, Math.min(b, Math.round(+n) || 0));

  /* Aplica un trozo de dibujo a una lista de trazos. Lo usan el árbitro y los móviles. */
  function aplica(dib, ops) {
    for (const o of ops) {
      if (o[0] === 0) dib.push({ c: o[1], g: o[2], p: [] });
      else if (o[0] === 1) { const s = dib[dib.length - 1]; if (s) for (let i = 1; i < o.length; i++) s.p.push(o[i]); }
      else if (o[0] === 2) dib.pop();
      else if (o[0] === 3) dib.length = 0;
    }
  }
  /* Lo que llega de fuera: solo operaciones conocidas y números dentro del papel */
  function limpiaOps(ops) {
    const out = [];
    for (const o of (Array.isArray(ops) ? ops : []).slice(0, 80)) {
      if (!Array.isArray(o)) continue;
      if (o[0] === 0) out.push([0, ent(o[1], 0, COLORES - 1), ent(o[2], 0, 1)]);
      else if (o[0] === 1) { const n = Math.min(o.length - 1, 400) & ~1; if (n) out.push([1, ...o.slice(1, n + 1).map(v => ent(v, 0, 1000))]); }
      else if (o[0] === 2 || o[0] === 3 || o[0] === 4) out.push([o[0]]);
    }
    return out;
  }

  class Pinta extends root.Arbitro {
    constructor(io, datos) {
      super(io, datos);
      Object.assign(this, { equipos: [0, 0], toca: Math.random() < 0.5 ? 0 : 1, jugados: 0, pintor: null, eqt: 0, palabra: '', dif: 0, ofrece: [], res: null, ganador: null, dibujo: [] });
      for (const k of CAMPOS.concat('dibujo')) if (datos[k] !== undefined) this[k] = datos[k];
      this.settings = limpia(datos.settings);
    }
    datos() { const o = super.datos(); for (const k of CAMPOS) o[k] = this[k]; return o; }

    /* ----- cuadrillas ----- */
    de(eq) { return this.vivos().filter(id => this.players[id].eq === eq); }
    corta() { return this.de(1).length < this.de(0).length ? 1 : 0; }
    listas() { return this.de(0).length > 1 && this.de(1).length > 1; }
    addPlayer(key, name, avatar, cid) {
      const p = super.addPlayer(key, name, avatar, cid);
      p.viejo = cid !== 'local' && !(this.vEntra >= 1);      // una versión sin este juego: se ve en la lista, pero no cuenta
      if (p.viejo) p.eq = -1;
      else if (!(p.eq >= 0)) { p.eq = -1; p.eq = this.corta(); }
      if (p.pin === undefined) { const o = this.de(p.eq).filter(id => id !== p.id).map(id => this.players[id].pin || 0); p.pin = o.length ? Math.min(...o) : 0; }
      return p;
    }
    onClient(cid, m) {
      const entra = m && m.t === 'hello';
      if (entra) this.vEntra = m.v | 0;
      super.onClient(cid, m);
      const p = entra && this.porCid(cid);
      if (!p) return;
      if (this.phase !== 'lobby' && this.phase !== 'elige') this.io.send(cid, { t: 'dibujo', r: this.round, tr: this.dibujo });
      if (p.id === this.pintor) this.secreto();
    }
    mezcla() { const v = this.vivos().filter(id => !this.players[id].viejo); for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } v.forEach((id, i) => { this.players[id].eq = i % 2; }); }
    /* Si a una se le va la gente y a la otra le sobra, se pasa el último que llegó */
    equilibra() { for (const e of [0, 1]) while (this.de(e).length < 2 && this.de(1 - e).length > 2) { const l = this.de(1 - e); this.players[l[l.length - 1]].eq = e; } }

    publico() {
      const o = super.publico();
      for (const p of o.players) { const q = this.players[p.id]; p.eq = q.eq; if (q.viejo) p.viejo = true; }
      return Object.assign(o, { juego: 'pinta', equipos: this.equipos, pintor: this.pintor, eqt: this.eqt, dif: this.dif, res: this.res, ganador: this.ganador, ultimo: this.phase === 'acabo' && this.hayGanador() >= 0 });
    }
    secreto() {
      const p = this.players[this.pintor]; if (!p) return;
      if (this.phase === 'elige') this.io.send(p.cid, { t: 'palabra', r: this.round, ofrece: this.ofrece });
      else if (this.phase === 'pinta' || this.phase === 'robo') this.io.send(p.cid, { t: 'palabra', r: this.round, palabra: this.palabra });
    }

    /* ----- lo que mandan los jugadores ----- */
    handle(pid, m) {
      const p = this.players[pid]; if (!p || !m) return;
      const pinto = pid === this.pintor;
      if (m.t === 'trazo') {
        if (!pinto || this.phase !== 'pinta' || m.r !== this.round) return;
        const ops = limpiaOps(m.ops); if (!ops.length) return;
        if (this.dibujo.reduce((a, s) => a + s.p.length, 0) > MAX_PUNTOS * 2 || this.dibujo.length > 600) { if (!ops.some(o => o[0] === 2 || o[0] === 3)) return; }
        aplica(this.dibujo, ops);
        if (ops.some(o => o[0] > 1)) this.dibNuevo = true;   // para que el servidor lo guarde al levantar el dedo, no a cada punto
        this.io.all({ t: 'trazo', r: this.round, ops });
      } else if (m.t === 'equipo' && this.phase === 'lobby') {
        const q = m.pid && pid === this.jefe() ? this.players[m.pid] : p;
        if (q && !q.viejo && (m.eq === 0 || m.eq === 1)) { q.eq = m.eq; this.push(); }
      } else if (['elige', 'acierto', 'rendirse', 'fallo', 'anula'].includes(m.t)) {
        if (!pinto || m.r !== this.round) return;
        if (m.t === 'elige' && this.phase === 'elige') this.elige(ent(m.i, 0, 2));
        else if (m.t === 'acierto' && this.phase === 'pinta') this.cierra(this.eqt, 'acierto');
        else if (m.t === 'acierto' && this.phase === 'robo') this.cierra(1 - this.eqt, 'robo');
        else if (m.t === 'rendirse' && this.phase === 'pinta') this.robo();
        else if (m.t === 'fallo' && this.phase === 'robo') this.cierra(-1, 'nadie');
        else if (m.t === 'anula' && this.phase === 'acabo' && this.res.eq >= 0) { this.equipos[this.res.eq] -= this.res.pts; Object.assign(this.res, { eq: -1, pts: 0, motivo: 'anulao' }); this.push(); }
      } else super.handle(pid, m);
    }
    mando(m) {
      if (m.t === 'start' && this.phase === 'lobby') { if (this.listas()) this.turno(); }
      else if (m.t === 'start' && this.phase === 'acabo') {
        const g = this.hayGanador();
        if (g >= 0) { this.phase = 'final'; this.ganador = g; this.push(); } else this.turno();
      } else if (m.t === 'nueva' && (this.phase === 'final' || this.phase === 'acabo')) this.newGame();
      else if (m.t === 'mezcla' && this.phase === 'lobby') { this.mezcla(); this.push(); }
    }

    /* ----- turnos ----- */
    turno() {
      this.equilibra();
      if (!this.listas()) { this.push(); return; }
      const e = this.eqt = this.toca, l = this.de(e);
      this.pintor = l.reduce((a, b) => (this.players[b].pin < this.players[a].pin ? b : a));
      const hist = this.io.hist(), pos = new Map(hist.map((t, i) => [t, i]));
      this.ofrece = P.map(l => { const f = l.filter(w => !pos.has(w)), de = f.length ? f : l.slice().sort((a, b) => pos.get(a) - pos.get(b)).slice(0, Math.ceil(l.length / 3)); return de[Math.floor(Math.random() * de.length)]; });
      this.io.hist(hist.filter(t => !this.ofrece.includes(t)).concat(this.ofrece));
      Object.assign(this, { round: this.round + 1, phase: 'elige', palabra: '', dif: 0, res: null, dibujo: [], roundPlayers: [this.pintor] });
      this.plazo(T_ELIGE * 1000, 800);
      this.secreto(); this.push();
    }
    elige(i) {
      this.palabra = this.ofrece[i]; this.dif = i + 1; this.phase = 'pinta';
      this.plazo(this.settings.time * 1000, 1200);
      this.secreto(); this.push();
    }
    robo() {
      if (!this.de(1 - this.eqt).length) { this.cierra(-1, 'nadie'); return; }
      this.phase = 'robo'; this.plazo(T_ROBO * 1000, 1500); this.push();
    }
    cierra(eq, motivo) {
      if (eq >= 0) this.equipos[eq] += this.dif;
      this.res = { eq, pts: eq >= 0 ? this.dif : 0, motivo, palabra: this.palabra };
      const p = this.players[this.pintor];
      if (motivo !== 'ido') { this.jugados++; this.toca = 1 - this.eqt; }     // si se ha ido quien pintaba, repite su cuadrilla
      if (p) p.pin++;
      Object.assign(this, { phase: 'acabo', roundPlayers: [], deadline: 0, due: 0 });
      this.arm(); this.push();
    }
    /* Solo se acaba cuando las dos han pintado las mismas veces, y nunca en empate */
    hayGanador() { const [a, b] = this.equipos; return this.jugados % 2 === 0 && a !== b && Math.max(a, b) >= this.settings.target ? (a > b ? 0 : 1) : -1; }
    enTurno() { return this.phase === 'elige' || this.phase === 'pinta' || this.phase === 'robo'; }
    miraPintor() { if (this.enTurno() && !this.pausa && !this.seEspera(this.pintor)) { this.cierra(-1, 'ido'); return true; } return false; }

    leave(cid, adios) { super.leave(cid, adios); if (!this.nube || this.vivos().length) this.miraPintor(); }
    tick() {
      if (!this.due) return;
      if (this.nube && !this.vivos().length) { this.pausa = true; this.arm(); return; }
      if (this.miraPintor()) return;
      if (Date.now() < this.due) { this.arm(); return; }
      if (this.phase === 'elige') this.elige(0);
      else if (this.phase === 'pinta') this.robo();
      else if (this.phase === 'robo') this.cierra(-1, 'nadie');
    }
    newGame() {
      Object.assign(this, { equipos: [0, 0], jugados: 0, pintor: null, palabra: '', dif: 0, ofrece: [], res: null, ganador: null, dibujo: [], toca: Math.random() < 0.5 ? 0 : 1 });
      for (const id of this.order) this.players[id].pin = 0;
      super.newGame();
    }
  }
  const nuevoArbitro = (io, d) => d.settings && d.settings.juego === 'pinta' ? new Pinta(io, d) : new root.Arbitro(io, d);
  Object.assign(root, { Pinta, nuevoArbitro, aplicaTrazos: aplica, limpiaTrazos: limpiaOps });
})(globalThis);

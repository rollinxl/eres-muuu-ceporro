/* SERVIDOR DE PARTIDAS POR INTERNET (Cloudflare Workers + Durable Objects)
 * - La web del juego se sirve tal cual desde assets/.
 * - Cada alboroque es un objeto «Sala» con su árbitro: el mismo assets/arbitro.js que usa el móvil en modo wifi.
 * - Todo se guarda al momento, así que la sala puede dormirse entre mensajes. Media hora sin nadie dentro y se borra entera. */
import '../assets/questions.js';
import '../assets/arbitro.js';
import '../assets/palabras.js';
import '../assets/pinta.js';

const PALABRAS = ('AJO BOTA MIGA QUESO CEPA TRILLA PISTO GACHA MULA CABRA OVEJA GORRINO ERA PARRA TINAJA ALBARCA BOINA GARROTA MOLINO CARRO ' +
  'JARRA TORTA VINO UVA OLIVA TRIGO PAJA CORRAL GALLO LIEBRE PERDIZ CONEJO MANTA CENCERRO BOTIJO SARTEN CAZO MORTERO LUMBRE CHORIZO ' +
  'MORCILLA TOCINO LOMO ASADILLO AZAFRAN MELON PEPINO TOMATE CEBOLLA PIMIENTO SIEGA HOZ YUNTA ARADO NORIA POZO PATIO CUEVA BODEGA ROMERO').split(' ');
const CODIGO = /^[A-Z]{2,9}-\d{3}$/;
const VACIA = 30 * 60 * 1000;
const MAX_MSG = 450000;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const azar = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const sala = c => env.SALAS.get(env.SALAS.idFromName(c));
    if (url.pathname === '/api/crear') {
      if (req.method !== 'POST') return json({ error: 'método' }, 405);
      const cuerpo = await req.text();
      if (cuerpo.length > 120000) return json({ error: 'demasiado grande' }, 413);
      for (let i = 0; i < 6; i++) {
        const code = PALABRAS[azar(PALABRAS.length)] + '-' + (100 + azar(900));
        const r = await sala(code).fetch('https://sala/crear', { method: 'POST', body: cuerpo });
        if (r.status === 200) return json({ code, ...(await r.json()) });
        if (r.status !== 409) return json({ error: 'petición mala' }, 400);
      }
      return json({ error: 'no quedan códigos' }, 503);
    }
    const m = url.pathname.match(/^\/api\/sala\/([^/]+)$/);
    if (m) {
      const code = m[1].toUpperCase();
      return CODIGO.test(code) ? sala(code).fetch(req) : json({ error: 'no existe' }, 404);
    }
    return url.pathname.startsWith('/api/') ? json({ error: 'no existe' }, 404) : env.ASSETS.fetch(req);
  },
};

export class Sala {
  constructor(ctx, env) {
    this.ctx = ctx; this.A = null; this.emptyAt = 0; this.historial = []; this.guardadas = new Set();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(() => this.cargar());
  }
  io() {
    return {
      send: (cid, m) => { for (const ws of this.ctx.getWebSockets()) if (this.cid(ws) === cid) this.manda(ws, JSON.stringify(m)); },
      all: m => { const d = JSON.stringify(m); for (const ws of this.ctx.getWebSockets()) if (this.A.porCid(this.cid(ws))) this.manda(ws, d); },
      drop: cid => { for (const ws of this.ctx.getWebSockets()) if (this.cid(ws) === cid) try { ws.close(4001, 'has entrado desde otro sitio'); } catch (e) {} },
      timer: ms => { this.tickAt = ms == null ? 0 : Date.now() + ms; },
      hist: l => { if (l) { this.historial = l; this.histNuevo = true; } return this.historial; },
    };
  }
  cid(ws) { const a = ws.deserializeAttachment(); return a ? a.cid : null; }
  manda(ws, d) { try { ws.send(d); } catch (e) {} }

  async cargar() {
    const st = this.ctx.storage, d = await st.get('sala');
    if (!d) return;
    this.emptyAt = d.emptyAt; this.tickAt = d.tickAt; this.historial = (await st.get('hist')) || [];
    const answers = {};
    for (const [k, v] of await st.list({ prefix: 'a:' })) if (v.r === d.arb.round) { answers[k.slice(2)] = v.img; this.guardadas.add(k.slice(2) + ':' + v.r); }
    const dib = await st.get('dib');
    this.A = nuevoArbitro(this.io(), { ...d.arb, answers, dibujo: dib && dib.r === d.arb.round ? dib.tr : [] });
    // si el servidor se ha reiniciado, puede haber jugadores apuntados cuya conexión ya no existe
    const hay = new Set(this.ctx.getWebSockets().map(ws => this.cid(ws)));
    const idos = Object.values(this.A.players).filter(p => p.connected && !hay.has(p.cid));
    for (const p of idos) this.A.leave(p.cid);
    if (idos.length) await this.guardar();
  }
  async guardar() {
    const A = this.A, st = this.ctx.storage;
    if (!A) return;
    if (A.vivos().length) this.emptyAt = 0; else if (!this.emptyAt) this.emptyAt = Date.now() + VACIA;
    for (const id in A.answers) if (!this.guardadas.has(id + ':' + A.round)) { this.guardadas.add(id + ':' + A.round); st.put('a:' + id, { r: A.round, img: A.answers[id] }); }
    if (this.histNuevo) { this.histNuevo = false; st.put('hist', this.historial); }
    st.put('sala', { arb: A.datos(), emptyAt: this.emptyAt, tickAt: this.tickAt || 0 });
    const cuando = Math.min(this.tickAt || Infinity, this.emptyAt || Infinity);
    if (cuando !== Infinity) await st.setAlarm(cuando); else await st.deleteAlarm();
  }
  async alarm() {
    if (!this.A) return;
    const now = Date.now();
    if (this.emptyAt && now >= this.emptyAt && !this.A.vivos().length) {
      this.A = null; this.guardadas.clear();
      for (const ws of this.ctx.getWebSockets()) try { ws.close(4004, 'cerrado'); } catch (e) {}
      await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll();
      return;
    }
    if (this.tickAt && now >= this.tickAt) { this.tickAt = 0; this.A.tick(); }
    await this.guardar();
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/crear') {
      if (this.A) return json({}, 409);
      let m; try { m = JSON.parse(await req.text()); } catch (e) {}
      if (this.A) return json({}, 409);
      if (!m || typeof m.key !== 'string' || m.key.length < 8) return json({}, 400);
      const juego = m.settings && m.settings.juego === 'pinta' ? 'pinta' : 'ceporro';
      const textos = new Set(juego === 'pinta' ? globalThis.PALABRAS_PINTA.flat() : globalThis.CEPO.QUESTIONS.map(q => q.q));
      this.historial = (Array.isArray(m.hist) ? m.hist : []).filter(t => textos.delete(t));   // solo preguntas de verdad y sin repetir
      this.histNuevo = true; this.emptyAt = 0; this.tickAt = 0;
      this.A = nuevoArbitro(this.io(), { nube: true, boss: m.key.slice(0, 60), room: String(m.room || 'Alboroque').slice(0, 22), settings: m.settings });
      await this.guardar();
      return json({ juego });
    }
    if (!this.A) return json({ error: 'no existe' }, 404);
    if (req.headers.get('Upgrade') !== 'websocket') return json({ room: this.A.room, n: this.A.vivos().length });
    if (this.ctx.getWebSockets().length >= 40) return json({ error: 'lleno' }, 429);
    const [cliente, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ cid: crypto.randomUUID() });
    return new Response(null, { status: 101, webSocket: cliente });
  }
  async webSocketMessage(ws, data) {
    if (!this.A || typeof data !== 'string' || data.length > MAX_MSG) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    this.A.onClient(this.cid(ws), m);
    if (m && m.t === 'trazo') {      // el dibujo en directo: se guarda aparte y solo al acabar cada trazo
      if (this.A.dibNuevo) { this.A.dibNuevo = false; await this.ctx.storage.put('dib', { r: this.A.round, tr: this.A.dibujo }); }
    } else if (m && m.t !== 'reac') await this.guardar();
  }
  async webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch (e) {} await this.fuera(ws); }
  async webSocketError(ws) { await this.fuera(ws); }
  async fuera(ws) { if (this.A) { this.A.leave(this.cid(ws)); await this.guardar(); } }
}

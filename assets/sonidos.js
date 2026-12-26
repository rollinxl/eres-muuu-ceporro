'use strict';
/* Sonidos del juego. Casi todos se fabrican al vuelo imitando guitarra, bombo, cencerro, palillos y un burro; los grabados están en muestras.js.
 * SON.toca('nombre', dato) — respeta el interruptor de sonido de Ajustes. */
const SON = (function () {
  let ac = null, sal = null, activo = () => true;
  const cuerdas = {};
  function monta(ctx) {
    const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5;
    const g = ctx.createGain(); g.gain.value = 0.8; g.connect(c); c.connect(ctx.destination);
    return g;
  }
  function arranca() {
    try {
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); sal = monta(ac); }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) {}
    return ac;
  }
  const env = (x, t, v, d, a = 0.004) => { const g = x.c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(x.o); return g; };
  function ruido(x, t, d, dest) {
    if (!cuerdas.ruido || cuerdas.ruido.sampleRate !== x.c.sampleRate) {
      const b = cuerdas.ruido = x.c.createBuffer(1, x.c.sampleRate, x.c.sampleRate), q = b.getChannelData(0);
      for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1;
    }
    const s = x.c.createBufferSource(); s.buffer = cuerdas.ruido; s.connect(dest); s.start(t, Math.random() * 0.4, d);
  }
  /* ----- instrumentos ----- */
  function guitarra(x, t, f, v = 0.5) {           // cuerda pulsada (Karplus-Strong)
    const r = x.c.sampleRate, k = f + '@' + r;
    if (!cuerdas[k]) {
      const n = Math.round(r / f), l = Math.round(r * 1.3), b = x.c.createBuffer(1, l, r), q = b.getChannelData(0);
      let u = 0;
      for (let i = 0; i < n; i++) { u = 0.5 * u + 0.5 * (Math.random() * 2 - 1); q[i] = u * 1.6; }
      for (let i = n; i < l; i++) q[i] = 0.996 * 0.5 * (q[i - n] + q[Math.max(0, i - n - 1)]);
      for (let i = 0; i < 400; i++) q[l - 1 - i] *= i / 400;
      cuerdas[k] = b;
    }
    const s = x.c.createBufferSource(), g = x.c.createGain(); s.buffer = cuerdas[k]; g.gain.value = v; s.connect(g); g.connect(x.o); s.start(t);
  }
  const rasgueo = (x, t, fs, v = 0.35, paso = 0.022) => fs.forEach((f, i) => guitarra(x, t + i * paso, f, v));
  function bombo(x, t, v = 0.9, f = 130) {
    const o = x.c.createOscillator(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.38, t + 0.13);
    o.connect(env(x, t, v, 0.32)); o.start(t); o.stop(t + 0.4); palo(x, t, v * 0.25, 900);
  }
  function palo(x, t, v = 0.5, f = 2300, d = 0.035) {   // palillos, palmas, garrotazos
    const b = x.c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.6;
    b.connect(env(x, t, v * 2, d, 0.001)); ruido(x, t, d + 0.05, b);
  }
  function cencerro(x, t, f = 620, v = 0.3) {
    [[1, 1], [1.51, 0.7], [2.29, 0.45], [3.13, 0.3], [4.21, 0.18]].forEach(([m, w]) => {
      const o = x.c.createOscillator(); o.type = 'triangle'; o.frequency.value = f * m; o.connect(env(x, t, v * w, 0.42 / Math.sqrt(m), 0.002)); o.start(t); o.stop(t + 0.6); });
    palo(x, t, v * 0.4, f * 4, 0.012);
  }
  function voz(x, t, f0, f1, d, v, a, b) {        // garganta: sierra por dos formantes
    const o = x.c.createOscillator(), vib = x.c.createOscillator(), vg = x.c.createGain(), g = x.c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + d);
    vib.frequency.value = 27; vg.gain.value = f0 * 0.05; vib.connect(vg); vg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.04); g.gain.setValueAtTime(v, t + d * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + d); g.connect(x.o);
    [a, b].forEach((q, i) => { const p = x.c.createBiquadFilter(); p.type = 'bandpass'; p.frequency.value = q; p.Q.value = 4; o.connect(p); const w = x.c.createGain(); w.gain.value = i ? 0.8 : 1.6; p.connect(w); w.connect(g); });
    o.start(t); vib.start(t); o.stop(t + d + 0.02); vib.stop(t + d + 0.02);
  }
  function rebuzno(x, t, v = 0.7, veces = 2) {
    for (let i = 0; i < veces; i++) { const u = t + i * 0.72; voz(x, u, 470, 640, 0.27, v * 0.75, 1300, 2500); voz(x, u + 0.29, 250, 175, 0.38, v, 700, 1150); }
  }
  const sonando = {};
  function carga(c, n, hecho) {                   // prepara un sonido grabado y avisa cuando está
    const k = 'm-' + n, m = MUESTRAS[n]; if (cuerdas[k]) { if (hecho) hecho(cuerdas[k]); return; }
    const s = atob(m.mp3 || m.d || m);
    if (m.mp3) {
      const b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
      c.decodeAudioData(b.buffer, q => { cuerdas[k] = q; if (hecho) hecho(q); }, () => {}); return;
    }
    const l = s.length >> 1, b = c.createBuffer(1, l, m.r || 44100), q = b.getChannelData(0);
    for (let i = 0; i < l; i++) { const w = s.charCodeAt(i * 2) | s.charCodeAt(i * 2 + 1) << 8; q[i] = (w > 32767 ? w - 65536 : w) / 32768; }
    cuerdas[k] = b; if (hecho) hecho(b);
  }
  const muestra = (x, t, n, v) => carga(x.c, n, b => {
    const s = x.c.createBufferSource(), g = x.c.createGain(); s.buffer = b; g.gain.value = v; s.connect(g); g.connect(x.o); s.start(Math.max(t, x.c.currentTime)); sonando[n] = { s, g };
  });
  /* ----- lo que suena en cada momento ----- */
  const LA = [110, 164.8, 220, 277.2, 329.6], MI = [82.4, 164.8, 207.7, 246.9, 329.6], RE = [146.8, 220, 293.7, 370];
  const R = {
    toque: (x, t) => palo(x, t, 0.4, 1500, 0.02),
    pregunta: (x, t) => { bombo(x, t, 0.5); rasgueo(x, t + 0.05, MI); rasgueo(x, t + 0.32, LA); palo(x, t + 0.32, 0.2); },
    enviao: (x, t) => { guitarra(x, t, 329.6, 0.45); guitarra(x, t + 0.09, 440, 0.45); guitarra(x, t + 0.18, 554.4, 0.45); },
    tic: (x, t, n) => { palo(x, t, 0.55); palo(x, t + 0.09, 0.4, 2700); if (n <= 3) cencerro(x, t, 880 - n * 90, 0.24); if (n === 1) palo(x, t + 0.18, 0.55); },
    tiempo: (x, t) => { cencerro(x, t, 420, 0.4); cencerro(x, t + 0.2, 420, 0.4); bombo(x, t + 0.2, 0.7); },
    votar: (x, t) => { for (let i = 0; i < 7; i++) palo(x, t + i * 0.045, 0.16 + i * 0.03, 3600, 0.022); rasgueo(x, t + 0.36, RE, 0.32); },   // botella de anís y rasgueo
    salto: (x, t) => muestra(x, t, 'salto', 1.2),
    moneda: (x, t) => muestra(x, t, 'moneda', 0.5),
    zombi: (x, t) => muestra(x, t, 'zombi', 0.8),
    yeja: (x, t) => muestra(x, t, 'yeja', 5.5),
    explota: (x, t) => muestra(x, t, 'explota', 0.9),
    premio: (x, t) => muestra(x, t, 'premio', 0.7),
    marca: (x, t) => bombo(x, t, 1.4, 190),
    desmarca: (x, t) => palo(x, t, 0.8, 1100),
    ceporro: (x, t) => { bombo(x, t, 0.7); rebuzno(x, t + 0.12, 0.6, 2); },
    salvao: (x, t) => { [329.6, 440, 554.4, 659.3].forEach((f, i) => guitarra(x, t + i * 0.09, f, 0.4)); [0.4, 0.55, 0.7].forEach(u => palo(x, t + u, 0.35, 1500, 0.05)); },
    final: (x, t) => { for (let i = 0; i < 10; i++) bombo(x, t + i * 0.1, 0.25 + i * 0.05, 120); rebuzno(x, t + 1.15, 0.75, 3); cencerro(x, t + 1.1, 500, 0.3); },
    trofeo: (x, t, n) => { bombo(x, t, 0.9, n === 1 ? 110 : 140); cencerro(x, t + 0.3, n === 3 ? 520 : 660, 0.25); },
    jota: (x, t) => { [440, 554.4, 659.3, 554.4, 659.3, 880].forEach((f, i) => { guitarra(x, t + i * 0.13, f, 0.45); palo(x, t + i * 0.13, i % 3 ? 0.18 : 0.4); }); rasgueo(x, t + 0.82, LA.concat(440), 0.35); bombo(x, t + 0.82, 0.8); cencerro(x, t + 0.82, 880, 0.2); },
    '😂': (x, t) => [0, 1, 2, 3].forEach(i => voz(x, t + i * 0.13, 330 - i * 22, 250 - i * 18, 0.09, 0.4, 850, 1300)),
    '👏': (x, t) => { [0, 0.16, 0.32, 0.4].forEach(u => palo(x, t + u, 0.45, 1400, 0.05)); rasgueo(x, t + 0.4, RE, 0.22); },
    '🤦': (x, t) => { palo(x, t, 1.6, 700, 0.07); bombo(x, t, 1.2, 200); },
    '🐴': (x, t) => rebuzno(x, t, 0.45, 1),
    '🔥': (x, t) => { const b = x.c.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = 3500; b.connect(env(x, t, 0.2, 0.6, 0.05)); ruido(x, t, 0.55, b); [0.1, 0.23, 0.31, 0.45].forEach(u => palo(x, t + u, 0.25, 3000, 0.01)); }
  };
  return {
    si: f => { activo = f; }, arranca, R, monta,
    carga(...l) { if (arranca()) l.forEach(n => { try { carga(ac, n); } catch (e) {} }); },
    calla(n) { const q = sonando[n]; if (!q) return; delete sonando[n]; try { q.g.gain.setTargetAtTime(0, ac.currentTime, 0.02); q.s.stop(ac.currentTime + 0.12); } catch (e) {} },
    toca(n, dato) { if (!R[n] || !activo() || !arranca()) return; try { R[n]({ c: ac, o: sal }, ac.currentTime + 0.01, dato); } catch (e) {} }
  };
})();

/* TIRO DE REJA: la física. La usan igual el móvil y el servidor del ranking (online/worker.js), que vuelve a calcular cada tiro.
 * La reja sale de la mano a ALTURA metros, con el ángulo y la fuerza elegidos; la frenan la gravedad y el aire.
 * PARA CAMBIAR LO LEJOS QUE LLEGA: V (velocidad a tope de fuerza). PARA QUE VUELE MÁS O MENOS RATO: G. */
(function (raiz) {
  const G = 3.35, V = 13.4, FLOJO = 0.38, AIRE = 0.0022, ALTURA = 1.2, DT = 1 / 120;   // FLOJO: lo que sale con la barra a cero
  const redondo = (a, f) => [Math.round(Math.min(80, Math.max(8, a)) * 10) / 10, Math.round(Math.min(1, Math.max(0, f)) * 1000) / 1000];
  function lanza(ang, fza) {
    const [a, f] = redondo(ang, fza), v = V * (FLOJO + (1 - FLOJO) * f), r = a * Math.PI / 180;
    return { x: 0, y: ALTURA, vx: v * Math.cos(r), vy: v * Math.sin(r), t: 0, cae: false };
  }
  function paso(s) {                                  // un paso de 1/120 s; al tocar el suelo se queda justo en el punto de caída
    const v = Math.hypot(s.vx, s.vy), x = s.x, y = s.y;
    s.vx -= AIRE * v * s.vx * DT; s.vy -= (G + AIRE * v * s.vy) * DT;
    s.x += s.vx * DT; s.y += s.vy * DT; s.t += DT;
    if (s.y <= 0) { s.x = x + (s.x - x) * y / (y - s.y); s.y = 0; s.cae = true; }
    return s;
  }
  const metros = s => Math.round(s.x * 100) / 100;
  function mide(ang, fza) { const s = lanza(ang, fza); let alto = 0; while (!s.cae && s.t < 60) { paso(s); if (s.y > alto) alto = s.y; } return { d: metros(s), t: s.t, alto }; }
  raiz.REJA = { lanza, paso, metros, mide, redondo, DT };
})(globalThis);

'use strict';
/* Dibujos de la casa, en vez de emojis. ic('burro') devuelve el dibujo; en el HTML se pone <i data-ic="burro"></i>.
 * Los que son imagen (webp) salen del paquete de iconos. */
const ICONOS = (function () {
  const boina = (c = '#c8202b', l = '#f0665f') => `<path d="M9 36Q8 13 48 11Q90 11 92 33Q92 43 78 42Q50 36 23 43Q10 45 9 36Z" fill="${c}"/><path d="M50 11Q50 5 55 3" fill="none" stroke-width="6"/><path d="M22 27Q32 19 46 18" fill="none" stroke="${l}" stroke-width="4"/>`;
  const cara = dentro => `<circle cx="15" cy="57" r="8" fill="#f2a86f"/><circle cx="85" cy="57" r="8" fill="#f2a86f"/><path d="M18 44Q16 92 50 95Q84 92 82 44Z" fill="#f7b985"/>${dentro}${boina()}`;
  const ojos = (dx, dy) => `<circle cx="36" cy="51" r="8" fill="#fff" stroke-width="3.5"/><circle cx="64" cy="51" r="8" fill="#fff" stroke-width="3.5"/><circle cx="${36 + dx}" cy="${51 + dy}" r="2.8" fill="#17100b" stroke="none"/><circle cx="${64 + dx}" cy="${51 + dy}" r="2.8" fill="#17100b" stroke="none"/>`;
  const nariz = '<ellipse cx="50" cy="62" rx="9.5" ry="7.5" fill="#ee7259"/>';
  const grano = (x, y, a) => `<ellipse cx="${x}" cy="${y}" rx="6.5" ry="11" transform="rotate(${a} ${x} ${y})" fill="#f6c33c" stroke-width="4"/>`;
  const D = {
    risa: `<circle cx="15" cy="57" r="8" fill="#f2a86f"/><circle cx="85" cy="57" r="8" fill="#f2a86f"/>
    <path d="M18 44Q16 92 50 95Q84 92 82 44Z" fill="#f7b985"/>
    <path d="M30 66Q50 60 70 66Q70 89 50 90Q30 89 30 66Z" fill="#7d1220"/><path d="M38 84Q50 74 62 84Q57 89 50 89Q43 89 38 84Z" fill="#ef6a6a" stroke-width="2.5"/>
    <path d="M39 64.5V73H47V63.4M54 63.4V72H62V64.4" fill="#fff6d8" stroke-width="3"/>
    <path d="M25 50Q32 41 39 50M61 50Q68 41 75 50" fill="none"/>
    <ellipse cx="50" cy="55" rx="9.5" ry="7.5" fill="#ee7259"/>
    <path d="M20 56Q9 66 13 72Q18 77 22 71Q24 66 20 56ZM80 56Q91 66 87 72Q82 77 78 71Q76 66 80 56Z" fill="#62c3f0" stroke-width="3"/>
    <path d="M9 36Q8 13 48 11Q90 11 92 33Q92 43 78 42Q50 36 23 43Q10 45 9 36Z" fill="#c8202b"/><path d="M50 11Q50 5 55 3" fill="none" stroke-width="6"/><path d="M22 27Q32 19 46 18" fill="none" stroke="#f0665f" stroke-width="4"/>`,
    burro: `<path d="M31 36Q12 25 13 4Q32 7 42 29Z" fill="#8c8580"/><path d="M69 36Q88 25 87 4Q68 7 58 29Z" fill="#8c8580"/>
    <path d="M30 29Q20 20 19 11Q30 16 36 27ZM70 29Q80 20 81 11Q70 16 64 27Z" fill="#f0a99c" stroke-width="2"/>
    <path d="M27 38Q28 22 50 22Q72 22 73 38L76 62Q84 92 50 95Q16 92 24 62Z" fill="#a59d96"/>
    <path d="M38 27Q40 10 50 12Q46 5 58 6Q55 12 63 14Q60 20 63 27Q56 36 50 31Q44 37 38 27Z" fill="#4a3426"/>
    <circle cx="38" cy="43" r="8.5" fill="#fff"/><circle cx="62" cy="43" r="8.5" fill="#fff"/><circle cx="41" cy="45" r="2.6" fill="#17100b"/><circle cx="59" cy="41" r="2.6" fill="#17100b"/>
    <path d="M22 70Q24 56 50 56Q76 56 78 70Q80 94 50 96Q20 94 22 70Z" fill="#e8dccb"/>
    <ellipse cx="40" cy="64" rx="2.6" ry="3.6" fill="#17100b" stroke="none"/><ellipse cx="60" cy="64" rx="2.6" ry="3.6" fill="#17100b" stroke="none"/>
    <path d="M30 74Q50 69 70 74Q69 91 50 92Q31 91 30 74Z" fill="#7d1220"/><path d="M38 72.4V82H50V71.4H62V82H50" fill="#fff6d8" stroke-width="3"/><path d="M50 71.5V82M62 82V72.4" stroke-width="3"/>`,
    triste: cara(ojos(0, 3) + nariz + '<path d="M35 83Q50 70 65 83" fill="none" stroke-width="5.5"/><path d="M26 38Q34 38 41 43M74 38Q66 38 59 43" fill="none"/><path d="M73 62Q66 72 70 76Q74 79 78 75Q79 70 73 62Z" fill="#62c3f0" stroke-width="3"/>'),
    callao: cara(ojos(4, -2) + nariz + '<path d="M31 80H69" fill="none" stroke-width="5"/><path d="M38 74V86M46 74V86M54 74V86M62 74V86" fill="none" stroke-width="4"/>'),
    boina: `<g transform="translate(0 24)">${boina('#2f2723', '#7b6a60')}</g>`,
    cencerro: '<path d="M32 26Q32 6 50 6Q68 6 68 26" fill="none" stroke-width="13"/><path d="M32 26Q32 6 50 6Q68 6 68 26" fill="none" stroke="#a5562a" stroke-width="6"/><circle cx="50" cy="86" r="9" fill="#8a5a20"/><path d="M30 25H70Q76 25 77 33L87 74Q88 81 80 81H20Q12 81 13 74L23 33Q24 25 30 25Z" fill="#e8a317"/><path d="M17 66H83" fill="none"/><path d="M34 36L27 60" fill="none" stroke="#ffe08a" stroke-width="6"/>',
    movil: '<g transform="rotate(-10 50 50)"><rect x="29" y="9" width="42" height="82" rx="9" fill="#3a2c22"/><rect x="36" y="19" width="28" height="55" rx="3" fill="#8fd3ee"/><circle cx="50" cy="82.500" r="3" fill="#fff6e0" stroke="none"/></g><path d="M14 30Q4 42 14 54M86 46Q96 58 86 70" fill="none" stroke="#a3213a" stroke-width="7"/>',
    plegable: '<path d="M14 24L50 14L86 24V48L50 42L14 48Z" fill="#8fd3ee"/><path d="M14 52L50 46L86 52V80L50 88L14 80Z" fill="#fff6e0"/><path d="M10 50L50 43.500L90 50" fill="none" stroke-width="8"/><path d="M30 66Q40 58 48 68T70 66" fill="none" stroke="#a3213a" stroke-width="5"/>',
    escoba: '<path d="M78 8L51 47" fill="none" stroke-width="13"/><path d="M78 8L51 47" fill="none" stroke="#c07a35" stroke-width="6"/><path d="M41 40L62 55Q60 80 40 95Q18 90 8 70Q30 62 41 40Z" fill="#f0c04a"/><path d="M36 50L57 65" fill="none" stroke="#a3213a" stroke-width="6"/><path d="M34 62L20 76M43 68L31 87M51 73L43 88" fill="none" stroke-width="3.5"/>',
    molino: '<path d="M34 46L28 95H72L66 46Z" fill="#fff6e0"/><path d="M31 47Q34 26 50 25Q66 26 69 47Z" fill="#a5562a"/><path d="M44 95V79Q50 71 56 79V95Z" fill="#6b3a1c"/><g transform="rotate(20 50 40)"><path d="M50 40V2M50 40V78M50 40H12M50 40H88" fill="none" stroke-width="4"/><path d="M50 4H62V30H50ZM50 76H38V50H50ZM14 40V28H40V40ZM86 40V52H60V40Z" fill="#f3d79a" stroke-width="3.500"/></g><circle cx="50" cy="40" r="5" fill="#e8a317"/>',
    carta: '<rect x="8" y="22" width="84" height="58" rx="6" fill="#fff1cf"/><path d="M10 26L50 56L90 26" fill="none"/><circle cx="50" cy="56" r="13" fill="#c8202b"/><path d="M44 57L49 62L57 51" fill="none" stroke="#fff1cf" stroke-width="5"/>',
    lapiz: '<path d="M10 90L17 66L70 13Q76 7 83 14L87 18Q93 24 87 30L34 83Z" fill="#e8a317"/><path d="M10 90L17 66L34 83Z" fill="#f7d9a8"/><path d="M10 90L13 80L20 87Z" fill="#17100b"/><path d="M62 21L79 38" fill="none"/><path d="M70 13Q76 7 83 14L87 18Q93 24 87 30L79 38L62 21Z" fill="#c8202b"/><path d="M25 74L66 33" fill="none" stroke="#a86d0a" stroke-width="3.5"/>',
    deshacer: '<path d="M38 12L8 38L38 64V47Q74 44 78 82Q79 88 85 86Q92 82 92 72Q88 28 38 29Z" fill="#e8a317"/>',
    atras: '<path d="M46 12L8 50L46 88V65H90V35H46Z" fill="#fff6e0"/>',
    reloj: '<circle cx="50" cy="11" r="7" fill="none" stroke-width="5"/><rect x="43" y="17" width="14" height="10" fill="#c98d14"/><circle cx="50" cy="59" r="35" fill="#e8a317"/><circle cx="50" cy="59" r="26" fill="#fff6e0"/><path d="M50 42V59L63 67" fill="none" stroke-width="6"/>',
    arena: '<path d="M26 14H74Q74 38 55 50Q74 62 74 86H26Q26 62 45 50Q26 38 26 14Z" fill="#dff3f8"/><path d="M34 30H66Q62 40 50 48Q38 40 34 30ZM32 84Q36 68 50 64Q64 68 68 84Z" fill="#e8a317" stroke-width="2.5"/><path d="M20 11H80M20 89H80" fill="none" stroke-width="14"/><path d="M20 11H80M20 89H80" fill="none" stroke="#a5562a" stroke-width="6"/>',
    listo: '<circle cx="50" cy="50" r="42" fill="#5e7f1e"/><path d="M29 52L44 67L72 35" fill="none" stroke-width="17"/><path d="M29 52L44 67L72 35" fill="none" stroke="#fff6e0" stroke-width="9"/>',
    espiga: `<path d="M50 97Q48 70 50 40" fill="none" stroke-width="10"/><path d="M50 97Q48 70 50 40" fill="none" stroke="#a9781a" stroke-width="4"/>${grano(35, 66, -32)}${grano(65, 66, 32)}${grano(34, 46, -32)}${grano(66, 46, 32)}${grano(36, 27, -28)}${grano(64, 27, 28)}${grano(50, 16, 0)}`,
    jarra: '<path d="M68 40H80Q92 40 92 53V65Q92 78 80 78H68" fill="none" stroke-width="13"/><path d="M68 40H80Q92 40 92 53V65Q92 78 80 78H68" fill="none" stroke="#dff3f8" stroke-width="5"/><path d="M16 30H70V87Q70 94 63 94H23Q16 94 16 87Z" fill="#f2a91c"/><path d="M31 48V80M43 48V80M55 48V80" fill="none" stroke="#ffd873" stroke-width="5"/><path d="M12 32Q6 18 20 17Q24 4 38 10Q50 2 58 13Q74 11 74 25Q76 37 64 37Q58 46 50 38Q40 46 33 38Q22 46 12 32Z" fill="#fff"/>',
    guindilla: '<path d="M62 27Q88 26 86 48Q82 78 40 91Q22 96 8 90Q38 80 44 56Q46 30 62 27Z" fill="#d8202b"/><path d="M75 40Q76 58 54 73" fill="none" stroke="#ff8d86" stroke-width="5"/><path d="M56 33Q60 20 73 21Q88 22 88 36Q80 30 74 36Q66 28 56 33Z" fill="#5e9a24"/><path d="M73 22Q72 12 82 5" fill="none" stroke-width="11"/><path d="M73 22Q72 12 82 5" fill="none" stroke="#5e9a24" stroke-width="4.5"/>',
    cuadrilla: `<g transform="translate(38 2) scale(.62)">${cara(ojos(-3, 0) + nariz + '<path d="M34 77Q50 90 66 77" fill="none" stroke-width="5.500"/>')}</g><g transform="translate(-1 32) scale(.67)"><path d="M18 44Q16 92 50 95Q84 92 82 44Z" fill="#f2a86f"/>${ojos(3, -1)}${nariz}<path d="M33 74H67Q64 90 50 90Q36 90 33 74Z" fill="#7d1220"/>${boina('#2e6fb7', '#8fc0ee')}</g>`
  };
  const img = { bota: 1, garrota: 1, sarten: 1, bombo: 1, oveja: 1, botijo: 1 };
  const uno = n => img[n] ? `<img class="ic" src="icons/${n}.webp" alt="">` : n === 'premio' ? '<img class="ic" src="img/premio-1.webp" alt="">'
    : D[n] ? `<svg class="ic" viewBox="0 0 100 100" aria-hidden="true"><g stroke="#17100b" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${D[n]}</g></svg>` : '';
  return { uno, todos: Object.keys(D) };
})();
const ic = ICONOS.uno;
document.querySelectorAll('[data-ic]').forEach(e => { e.outerHTML = ic(e.dataset.ic); });

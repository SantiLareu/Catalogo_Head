// Performance Flow oscuro (head-2027-performance-flow-integration T2): la
// gramática del artboard aprobado
// (design/head-2027-motion-background/lab/artboard-source/flow/), sin cambios.
// Cada estela es una medialuna afinada que gira alrededor del pivote lejano de su
// arco (transform-origin) y se desvanece en los extremos; las ondas de impacto
// laten con un golpe easeOut y un descanso, en fases que nunca coinciden. Sólo
// transform y opacity, en bucles simples que Motion entrega a WAAPI.

const ARC_340 = 'M7.1 0.4 L10.6 21.4 L13.7 42.5 L16.2 63.7 L18.3 84.9 L19.8 106.2 L20.9 127.4 L21.4 148.7 L21.5 170.0 L21.0 191.3 L20.1 212.5 L18.6 233.8 L16.7 254.9 L14.3 276.1 L11.4 297.1 L8.0 318.1 L4.1 339.0 L3.8 339.0 L7.5 318.0 L10.6 297.0 L13.2 275.9 L15.3 254.8 L16.9 233.6 L17.9 212.4 L18.5 191.2 L18.5 170.0 L18.1 148.8 L17.1 127.6 L15.7 106.4 L13.7 85.3 L11.3 64.3 L8.3 43.3 L4.8 22.4 L0.9 1.6Z';
const ARC_420 = 'M6.2 0.4 L9.9 26.4 L13.2 52.6 L15.9 78.7 L18.0 104.9 L19.7 131.2 L20.8 157.4 L21.4 183.7 L21.5 210.0 L21.0 236.3 L20.0 262.5 L18.5 288.8 L16.5 314.9 L13.9 341.1 L10.9 367.2 L7.3 393.2 L3.2 419.1 L2.9 419.1 L6.8 393.1 L10.1 367.1 L12.8 341.0 L15.0 314.8 L16.7 288.6 L17.9 262.4 L18.5 236.2 L18.5 210.0 L18.1 183.8 L17.1 157.6 L15.6 131.4 L13.5 105.3 L10.9 79.2 L7.8 53.2 L4.1 27.3 L-0.0 1.4Z';
const ARC_260 = 'M11.1 0.2 L13.7 16.3 L15.9 32.4 L17.8 48.6 L19.2 64.9 L20.4 81.1 L21.1 97.4 L21.5 113.7 L21.5 130.0 L21.1 146.3 L20.3 162.5 L19.2 178.8 L17.7 195.0 L15.8 211.1 L13.6 227.2 L11.0 243.3 L8.1 259.3 L7.8 259.2 L10.5 243.2 L12.8 227.1 L14.7 211.0 L16.3 194.8 L17.4 178.6 L18.2 162.4 L18.5 146.2 L18.5 130.0 L18.2 113.8 L17.4 97.6 L16.2 81.4 L14.7 65.3 L12.8 49.2 L10.5 33.2 L7.9 17.2 L4.9 1.3Z';
const ARC_360 = 'M6.9 0.4 L10.5 22.7 L13.6 45.0 L16.2 67.5 L18.2 89.9 L19.8 112.4 L20.8 134.9 L21.4 157.5 L21.5 180.0 L21.0 202.5 L20.1 225.0 L18.6 247.5 L16.7 269.9 L14.2 292.3 L11.3 314.6 L7.9 336.9 L4.0 359.1 L3.7 359.0 L7.4 336.8 L10.5 314.5 L13.1 292.2 L15.2 269.8 L16.8 247.4 L17.9 224.9 L18.5 202.5 L18.5 180.0 L18.1 157.5 L17.1 135.1 L15.7 112.7 L13.7 90.3 L11.2 68.0 L8.2 45.8 L4.7 23.6 L0.7 1.5Z';
const ARC_280 = 'M10.2 0.2 L13.0 17.6 L15.4 35.0 L17.4 52.4 L19.0 69.9 L20.2 87.4 L21.0 104.9 L21.5 122.5 L21.5 140.0 L21.1 157.5 L20.3 175.0 L19.1 192.5 L17.5 210.0 L15.5 227.4 L13.2 244.7 L10.4 262.0 L7.3 279.2 L7.0 279.2 L9.9 261.9 L12.4 244.6 L14.4 227.2 L16.1 209.8 L17.3 192.4 L18.1 174.9 L18.5 157.5 L18.5 140.0 L18.1 122.5 L17.3 105.1 L16.1 87.7 L14.5 70.3 L12.5 53.0 L10.1 35.7 L7.3 18.5 L4.0 1.4Z';
const ARC_440 = 'M5.9 0.4 L9.7 27.7 L13.0 55.1 L15.7 82.5 L17.9 109.9 L19.6 137.4 L20.8 164.9 L21.4 192.5 L21.5 220.0 L21.0 247.5 L20.0 275.0 L18.5 302.5 L16.4 329.9 L13.8 357.3 L10.7 384.7 L7.0 411.9 L2.9 439.1 L2.6 439.1 L6.5 411.9 L9.9 384.6 L12.7 357.2 L15.0 329.8 L16.7 302.4 L17.8 274.9 L18.5 247.5 L18.5 220.0 L18.1 192.5 L17.1 165.1 L15.5 137.7 L13.4 110.3 L10.8 83.0 L7.6 55.7 L3.9 28.5 L-0.4 1.4Z';

const swoosh = (side, className, dur, sweep, ph, a, left, top, height, origin, path) => ({
  side, track: 'swoosh', className, dur, sweep, ph, a, left, top, width: 40, height, origin, path
});
const ring = (side, className, ph, top) => ({ side, track: 'ring', className, ph, top });

// Orden del artboard: por lado, primero las estelas y después las ondas. Las
// clases f-desk y f-echo se ocultan en mobile (≤ 768 px): quedan 6 pistas.
export const FLOW_TRACKS = Object.freeze([
  swoosh('l', 'f-swoosh', 5.6, 36.9, 0.1, 1, 20, 'calc(50% - 170px)', 340, '-880px 170px', ARC_340),
  swoosh('l', 'f-swoosh f-echo f-desk', 5.6, 36.9, 0.6, 0.6, 20, 'calc(50% - 170px)', 340, '-880px 170px', ARC_340),
  swoosh('l', 'f-swoosh f-accent', 7.4, 24.5, 0.55, 0.95, 2, 'calc(34% - 210px)', 420, '-1280px 210px', ARC_420),
  swoosh('l', 'f-swoosh f-desk', 4.6, 50.5, 0.8, 0.75, 30, 'calc(72% - 130px)', 260, '-680px 130px', ARC_260),
  swoosh('l', 'f-swoosh f-desk f-echo', 4.6, 50.5, 0.3, 0.45, 30, 'calc(72% - 130px)', 260, '-680px 130px', ARC_260),
  ring('l', 'f-ring', 0.2, 'calc(28% - 110px)'),
  ring('l', 'f-ring f-desk', 0.65, 'calc(80% - 110px)'),
  swoosh('r', 'f-swoosh f-accent', 6.2, 32.7, 0.35, 1, 14, 'calc(42% - 180px)', 360, '-980px 180px', ARC_360),
  swoosh('r', 'f-swoosh f-accent f-echo f-desk', 6.2, 32.7, 0.85, 0.6, 14, 'calc(42% - 180px)', 360, '-980px 180px', ARC_360),
  swoosh('r', 'f-swoosh', 4.9, 45.3, 0.05, 0.9, 26, 'calc(68% - 140px)', 280, '-740px 140px', ARC_280),
  swoosh('r', 'f-swoosh f-desk', 8.1, 22.7, 0.7, 0.75, -2, 'calc(22% - 220px)', 440, '-1380px 220px', ARC_440),
  swoosh('r', 'f-swoosh f-desk f-echo', 8.1, 22.7, 0.2, 0.45, -2, 'calc(22% - 220px)', 440, '-1380px 220px', ARC_440),
  ring('r', 'f-ring', 0.45, 'calc(60% - 110px)'),
  ring('r', 'f-ring f-desk', 0.9, 'calc(14% - 110px)')
]);

// Trayectorias tenues de cada lado (el lado derecho es el izquierdo espejado).
export const FLOW_SIDE_PATHS = Object.freeze({
  l: [
    { className: 'f-path', cx: -860, cy: '50%', r: 900 },
    { className: 'f-path f-accent', cx: -1278, cy: '34%', r: 1300 },
    { className: 'f-path f-desk', cx: -650, cy: '72%', r: 700 }
  ],
  r: [
    { className: 'f-path f-accent', cx: -966, cy: '42%', r: 1000 },
    { className: 'f-path', cx: -714, cy: '68%', r: 760 },
    { className: 'f-path f-desk', cx: -1382, cy: '22%', r: 1400 }
  ]
});

// Dos bandas esculpidas estáticas (cara de luz y de sombra) y dos trazos, en un
// viewBox de 1440 × 900 estirado al escenario.
export const FLOW_BANDS = Object.freeze([
  { className: 'f-band f-band--shade', d: 'M-40 960C200 830 380 770 640 712S1140 560 1480 236L1480 300C1150 600 880 700 650 760S230 900 -40 1020Z' },
  { className: 'f-band', d: 'M-40 900C180 760 360 700 620 640S1120 470 1480 120L1480 250C1140 560 860 650 640 720S220 860 -40 980Z' },
  { className: 'f-band f-band--shade f-band--thin', d: 'M-40 590C210 500 430 466 700 402S1190 186 1480 46L1480 80C1200 230 940 430 700 450S220 560 -40 630Z' },
  { className: 'f-band f-band--thin', d: 'M-40 520C200 430 420 400 700 330S1180 120 1480 -20L1480 40C1190 190 940 380 700 410S220 520 -40 600Z' }
]);
export const FLOW_TRACES = Object.freeze([
  'M-40 760C300 640 560 600 820 500S1260 260 1480 60',
  'M-40 330C260 250 520 230 780 170S1240 40 1480 -40'
]);

// Keyframes del artboard (script.js): la estela barre ±sweep y aparece/desaparece;
// la onda crece de .3 a 1.2 mientras se apaga. Un objeto nuevo por animación.
export function flowKeyframes(track) {
  if (track.track === 'ring') {
    return { transform: ['scale(0.3)', 'scale(1.2)', 'scale(1.2)'], opacity: [0.85, 0, 0] };
  }
  const { sweep, a } = track;
  return {
    transform: [`rotate(${sweep}deg)`, `rotate(${sweep * 0.56}deg)`, `rotate(${-sweep * 0.56}deg)`, `rotate(${-sweep}deg)`],
    opacity: [0, a, a, 0]
  };
}

// Bucles infinitos simples (sin repeatType 'mirror', que Motion corre en JS).
export function flowTrackOptions(track) {
  if (track.track === 'ring') {
    return { duration: 5.4, ease: ['easeOut', 'linear'], times: [0, 0.6, 1], repeat: Infinity };
  }
  return { duration: track.dur, ease: 'linear', times: [0, 0.22, 0.78, 1], repeat: Infinity };
}

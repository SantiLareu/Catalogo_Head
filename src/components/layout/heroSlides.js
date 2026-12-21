import { getProductTargetId } from '../../utils/navigation.js';

// Escenas de la portada B — Evolution Performance. La escena 1 (T7/T11) es la
// foto 16:9 de la campaña 2026 de Coello en dos anchos, integrada con la intro
// Impact Frame; no cambia. Las escenas 2–5 (head-2027-pop T2) usan el material
// POP entregado, copiado sin recodificar en assets/editorial/head-2027/pop/:
// pósters verticales que se muestran enteros sobre un paspartú CSS con los
// colores de cada campaña, y videos que sólo se piden al reproducirlos.
// head-2027-pop-refinement T1: Coello y Balls muestran el póster y, a su lado,
// su video (`kind: 'paired'`, con controles); Speed lo reproduce sobre su
// miniatura (`kind: 'inline'`). Pedido posterior: los tres arrancan
// silenciados; el sonido lo activa el usuario. head-2027-verified-pop-video:
// un video sólo se descarga y verifica al montarse, nunca en la carga
// inicial. Pedido posterior: al entrar a una escena con video (rotación o
// flecha), a la vista, se pide sólo ese video y arranca silenciado; si no
// arranca en HERO_VIDEO_AUTOSTART_MS quedan la portada y su botón.
const coello960 = new URL(
  '../../../assets/editorial/head-2027/2026-padel-coello-heroHeader-960.webp',
  import.meta.url
).href;
const coello1600 = new URL(
  '../../../assets/editorial/head-2027/2026-padel-coello-heroHeader-1600.webp',
  import.meta.url
).href;
const coelloPoster = new URL('../../../assets/editorial/head-2027/pop/coello-poster.webp', import.meta.url).href;
const coelloVideo = new URL('../../../assets/editorial/head-2027/pop/coello-collection.mp4', import.meta.url).href;
const extremePoster = new URL('../../../assets/editorial/head-2027/pop/extreme-collection.webp', import.meta.url).href;
const ballsPoster = new URL('../../../assets/editorial/head-2027/pop/balls-poster.webp', import.meta.url).href;
const ballsVideo = new URL('../../../assets/editorial/head-2027/pop/balls.mp4', import.meta.url).href;
const speedPoster = new URL('../../../assets/editorial/head-2027/pop/speed-poster.webp', import.meta.url).href;
const speedVideo = new URL('../../../assets/editorial/head-2027/pop/speed-collection.mp4', import.meta.url).href;

export const HERO_AUTOPLAY_INTERVAL_MS = 3000;

// Plazo absoluto del arranque automático de un video (descarga, verificación
// y play() incluidos): el progreso de la descarga no lo extiende.
export const HERO_VIDEO_AUTOSTART_MS = 6000;

// Póster vertical entero (contain), centrado sobre su paspartú.
function popImage(src, width, height, alt, mat) {
  return { src, width, height, alt, fit: 'contain', mat, position: '50% 50%', mobilePosition: '50% 50%' };
}

export const heroSlides = Object.freeze([
  {
    id: 'coello',
    title: 'Arturo Coello y la Coello Pro 2026',
    credit: 'Foto campaña 2026',
    source: 'assets/2026-padel-coello-heroHeader.jpg',
    image: {
      src: coello960,
      srcSet: `${coello960} 960w, ${coello1600} 1600w`,
      width: 1600,
      height: 900,
      alt: 'Arturo Coello en una cancha de pádel, en posición de espera con su pala HEAD',
      position: '50% 20%',
      mobilePosition: '47% 16%'
    },
    focal: [0.485, 0.205],
    link: { label: 'Coello Pro 2026', productId: 'COELLO PRO 2026' }
  },
  {
    id: 'coello-collection',
    title: 'Coello Collection',
    credit: 'Coello Collection',
    image: popImage(
      coelloPoster,
      759,
      1280,
      'Arturo Coello sentado en un banco sobre un fondo bordó, con su pala HEAD, bajo el título COELLO',
      'linear-gradient(180deg,#2a1316 0%,#5e1f30 48%,#4a0a1b 100%)'
    ),
    // La Coello Junior 2026 es la primera pala de la colección Coello en el
    // catálogo (ID literal de generated/catalog.json).
    link: { label: 'Colección Coello', productId: 'COELLO JUNIOR 2026' },
    // El póster es vertical y el video horizontal: van uno al lado del otro.
    video: { kind: 'paired', src: coelloVideo, width: 1280, height: 720, label: 'Ver campaña', title: 'Video de la campaña Coello Collection' }
  },
  {
    id: 'extreme',
    title: 'Extreme Collection',
    credit: 'Extreme Collection',
    image: popImage(
      extremePoster,
      778,
      1280,
      'Paletas HEAD Extreme en verde lima, gris y negro, con los textos EXTREME y POWER HAS EVOLVED',
      'linear-gradient(180deg,#b3e397 0%,#93a593 50%,#1f2026 100%)'
    ),
    // No hay subcategoría Extreme en el catálogo: el usuario eligió la
    // categoría Paletas pádel como destino.
    link: { label: 'Paletas pádel', target: 'categoria-paletas-padel' }
  },
  {
    id: 'balls',
    title: 'Padel Balls',
    credit: 'Padel Balls',
    image: popImage(
      ballsPoster,
      738,
      1313,
      'Tubos de pelotas HEAD Padel Pro S+ y Padel Pro+ con dos pelotas, sobre un fondo dorado',
      'linear-gradient(180deg,#8d8063 0%,#b39456 50%,#c38521 100%)'
    ),
    video: { kind: 'paired', src: ballsVideo, width: 478, height: 850, label: 'Ver video', title: 'Video de Padel Balls' }
  },
  {
    id: 'speed',
    title: 'Speed Collection',
    credit: 'Speed Collection',
    image: popImage(
      speedPoster,
      478,
      850,
      'Pala HEAD Speed negra con el logo blanco y el texto SPEED, A NEW ERA',
      'linear-gradient(180deg,#adc9bb 0%,#b4cdbf 50%,#8b9d93 100%)'
    ),
    video: { kind: 'inline', src: speedVideo, width: 478, height: 850, label: 'Reproducir video' }
  }
]);

// Devuelve el hash de destino sólo si existe en el catálogo activo. Los IDs de
// producto se codifican con getProductTargetId, igual que ProductCard.
export function getSlideHref(slide, validTargetIds) {
  const link = slide?.link;
  if (!link) return null;
  const targetId = link.productId != null ? getProductTargetId(link.productId) : link.target;
  return targetId && validTargetIds.has(targetId) ? `#${targetId}` : null;
}

// `introActive` arranca en true cuando la intro puede reproducirse al cargar:
// así la escena siguiente no se pide ni rota antes de que la intro se resuelva.
// `videoKinds` dice, por escena, si tiene video: 'inline' (Speed, sobre su
// miniatura), 'paired' (Coello y Balls, junto al póster) o null. Los dos
// arrancan silenciados. `saveData` es el ahorro de datos del navegador: con
// él, como con movimiento reducido, los videos esperan el pedido del usuario.
export function createCarouselState({
  titles,
  reducedMotion = false,
  introActive = false,
  saveData = false,
  videoKinds = []
}) {
  return {
    titles,
    count: titles.length,
    index: 0,
    // head-2027-pop-refinement S2: no hay pausa global. La rotación sólo
    // depende del movimiento reducido del sistema, la intro, la primera foto
    // y la pestaña visible; flechas, swipe, hover o foco no la detienen.
    reducedMotion,
    saveData,
    inView: false,
    pageVisible: true,
    introActive,
    heroReady: false,
    // Foco de teclado en la acción propia de la escena (enlace o botón): la
    // escena espera mientras dure, para no cambiar el destino bajo la tecla.
    actionFocus: false,
    announcement: '',
    loaded: [0],
    videoKinds,
    // Video de la escena activa: `videoRequested` es una reproducción pedida
    // por el usuario; `videoAuto`, el único intento automático que se arma al
    // entrar a la escena (nunca se rearma en la misma escena); `videoStatus`
    // sale de los eventos reales del elemento,
    // `videoStarted` marca que ya hubo imagen, `videoSound` refleja el sonido
    // real del elemento (sólo lo enciende el usuario) y `videoSession`
    // identifica cada montaje para descartar eventos viejos.
    videoRequested: false,
    videoAuto: false,
    videoStatus: 'idle',
    videoStarted: false,
    videoSound: false,
    videoSession: 0
  };
}

function withLoaded(loaded, index) {
  return loaded.includes(index) ? loaded : [...loaded, index];
}

function resetVideo(state) {
  return {
    videoRequested: false,
    videoAuto: false,
    videoStatus: 'idle',
    videoStarted: false,
    videoSound: false,
    videoSession: state.videoSession + 1
  };
}

function activeVideoKind(state) {
  return state.videoKinds[state.index] ?? null;
}

// Entrar a una escena con video la arma para un único arranque automático
// sólo si se la ve en ese momento: a la vista, con la pestaña visible, sin
// intro, sin movimiento reducido y sin ahorro de datos.
function canAutoStart(state, index) {
  return (
    state.videoKinds[index] != null &&
    state.inView &&
    state.pageVisible &&
    !state.introActive &&
    !state.reducedMotion &&
    !state.saveData
  );
}

// Cambiar de escena reemplaza su acción (soltando la espera por foco) y su
// video. Sólo el cambio del usuario se anuncia; el automático es silencioso.
function goTo(state, index, announce) {
  const nextIndex = ((index % state.count) + state.count) % state.count;
  return {
    ...state,
    ...resetVideo(state),
    videoAuto: canAutoStart(state, nextIndex),
    index: nextIndex,
    actionFocus: false,
    loaded: withLoaded(state.loaded, nextIndex),
    announcement: announce
      ? `Escena ${nextIndex + 1} de ${state.count}: ${state.titles[nextIndex]}`
      : ''
  };
}

function setFlag(state, key, value) {
  return state[key] === value ? state : { ...state, [key]: value };
}

// Salir de vista, ocultar la pestaña o pasar a movimiento reducido (o a
// ahorro de datos) libera el video de la escena y descarta el pedido o el
// intento automático, que no se rearma. Un video ya terminado conserva su
// estado para avanzar igual.
function leaveVideo(state) {
  if (activeVideoKind(state) == null || state.videoStatus === 'ended') return state;
  return { ...state, ...resetVideo(state) };
}

const VIDEO_STATUS = {
  'video-playing': 'playing',
  'video-paused': 'paused',
  'video-blocked': 'blocked',
  'video-error': 'error',
  'video-ended': 'ended',
  'video-stalled': 'stalled'
};

function videoEvent(state, action) {
  const status = VIDEO_STATUS[action.type];
  if (action.session !== state.videoSession || activeVideoKind(state) == null) return state;
  if (state.videoStatus === status) return state;
  // Un archivo fallido o terminado no vuelve a pausarse ni a trabarse, y el
  // rechazo de play() que acompaña a un archivo fallido no es un bloqueo.
  if (state.videoStatus === 'error' && status !== 'playing') return state;
  if (state.videoStatus === 'ended') return state;
  if (status === 'stalled' && state.videoStatus !== 'idle' && state.videoStatus !== 'playing') return state;
  return {
    ...state,
    videoStatus: status,
    videoStarted: state.videoStarted || status === 'playing',
    videoRequested: status === 'ended' ? false : state.videoRequested
  };
}

export function carouselReducer(state, action) {
  switch (action.type) {
    case 'next':
      return goTo(state, state.index + 1, action.source === 'user');
    case 'prev':
      return goTo(state, state.index - 1, action.source === 'user');
    case 'auto':
      return goTo(state, state.index + 1, false);
    case 'preload': {
      // Pide la escena siguiente sólo cuando la rotación ya está habilitada.
      const loaded = withLoaded(state.loaded, (state.index + 1) % state.count);
      return loaded === state.loaded ? state : { ...state, loaded };
    }
    case 'action-focus':
      return setFlag(state, 'actionFocus', Boolean(action.value));
    case 'reduced-motion': {
      const next = setFlag(state, 'reducedMotion', Boolean(action.value));
      // Suelta el intento automático (pendiente o ya reproduciendo); un video
      // pedido por el usuario sigue.
      return next !== state && next.reducedMotion && !next.videoRequested ? leaveVideo(next) : next;
    }
    case 'save-data': {
      const next = setFlag(state, 'saveData', Boolean(action.value));
      return next !== state && next.saveData && !next.videoRequested ? leaveVideo(next) : next;
    }
    case 'in-view': {
      const next = setFlag(state, 'inView', Boolean(action.value));
      return next !== state && !next.inView ? leaveVideo(next) : next;
    }
    case 'page-visible': {
      const next = setFlag(state, 'pageVisible', Boolean(action.value));
      return next !== state && !next.pageVisible ? leaveVideo(next) : next;
    }
    case 'intro':
      return setFlag(state, 'introActive', Boolean(action.value));
    case 'hero-ready':
      return setFlag(state, 'heroReady', true);
    case 'video-request': {
      const kind = activeVideoKind(state);
      if (kind == null) return state;
      // En Coello y Balls el video reemplaza al botón que tenía el foco.
      const actionFocus = kind === 'paired' ? false : state.actionFocus;
      const plan = getInlineVideoPlan(state);
      // Arranque automático en curso: el pedido toma el mismo montaje y la
      // misma descarga (sin plazo de 6 s; rige la vigilancia de siempre).
      if (plan.autoPending) return { ...state, videoRequested: true, actionFocus };
      // Bloqueado o pausado: el mismo elemento reproduce dentro del gesto del
      // usuario. Terminado, con error o sin montar: un montaje nuevo arranca
      // desde el principio.
      if (plan.mount && (state.videoStatus === 'blocked' || state.videoStatus === 'paused')) {
        return { ...state, videoRequested: true, videoStatus: 'idle', actionFocus };
      }
      return { ...state, ...resetVideo(state), videoRequested: true, actionFocus };
    }
    case 'video-playing':
    case 'video-paused':
    case 'video-blocked':
    case 'video-error':
    case 'video-ended':
    case 'video-stalled':
      return videoEvent(state, action);
    case 'video-timeout':
      // Vencido el plazo sin arrancar (el controlador ya soltó elemento y
      // descarga): quedan la portada y su botón y la misma escena no se
      // rearma. Vale para todo montaje automático de esta sesión, sea cual
      // sea el último evento, para que la escena nunca quede colgada; nunca
      // para uno tomado o pedido por el usuario, terminado o viejo.
      if (
        action.session !== state.videoSession ||
        !state.videoAuto ||
        state.videoRequested ||
        !getInlineVideoPlan(state).mount
      ) {
        return state;
      }
      return { ...state, ...resetVideo(state) };
    case 'video-sound':
      // Sonido real del elemento montado (botón o controles nativos). No toca
      // el estado del video ni la sesión: nada se recarga ni avanza.
      if (action.session !== state.videoSession || activeVideoKind(state) == null) return state;
      return setFlag(state, 'videoSound', Boolean(action.value));
    default:
      return state;
  }
}

// El video de la escena activa sólo se monta a la vista, con la pestaña
// visible, sin intro y pedido por el usuario o por el intento automático al
// entrar a la escena (sin montaje no hay descarga; arranca silenciado). Un
// archivo con error o terminado se desmonta; bloqueado, pausado o trabado
// queda montado para reanudar en el mismo elemento. `autoPending` es el
// intento automático que todavía no arrancó: corre el plazo de 6 s y la
// escena conserva su botón, sin sonido. `showPlay` ofrece reproducir:
// «Reproducir video» de Speed (también pausado) o el botón del hueco de
// Coello y Balls (pausados, quedan sus controles nativos). `soundControl`
// muestra «Activar sonido»/«Silenciar video» con el video montado, salvo
// bloqueado o pendiente; `sound` es el sonido real de ese montaje.
export function getInlineVideoPlan(state) {
  const kind = activeVideoKind(state);
  const gatesOpen = kind != null && state.inView && state.pageVisible && !state.introActive;
  const wanted = state.videoRequested || state.videoAuto;
  const mount = gatesOpen && wanted && state.videoStatus !== 'ended' && state.videoStatus !== 'error';
  const blocked = mount && state.videoStatus === 'blocked';
  const autoPending = mount && !state.videoRequested && state.videoStatus === 'idle';
  let showPlay = false;
  if (kind === 'inline') showPlay = !mount || blocked || autoPending || state.videoStatus === 'paused';
  else if (kind === 'paired') showPlay = !mount || blocked || autoPending;
  return {
    kind,
    mount,
    autoPending,
    started: mount && state.videoStarted,
    showPlay,
    soundControl: mount && !blocked && !autoPending,
    sound: mount && state.videoSound,
    session: state.videoSession
  };
}

// Un video montado que arranca ('idle') o se reproduce retiene su escena: no
// hay corte a los 3 s. El arranque pedido está acotado por la vigilancia del
// controlador (heroPromoMedia.js), que lo da por trabado sin datos; el
// automático, además, por HERO_VIDEO_AUTOSTART_MS.
const HOLDING_STATUSES = new Set(['idle', 'playing']);

// La rotación corre siempre (cada 3 s) con la primera foto lista, la pestaña
// visible, sin intro y sin movimiento reducido, también fuera de vista. Sólo
// un video que de verdad arranca o se reproduce la retiene hasta su `ended`
// real, que avanza en el acto. Pausado, bloqueado, con error, trabado o sin
// montar, la escena vuelve a durar 3 s. El foco de teclado en la acción de la
// escena la retiene mientras dure.
export function getAutoplayDelay(state) {
  const canRotate =
    state.count > 1 &&
    !state.reducedMotion &&
    state.heroReady &&
    state.pageVisible &&
    !state.introActive &&
    !state.actionFocus;
  if (!canRotate) return null;
  if (activeVideoKind(state) == null) return HERO_AUTOPLAY_INTERVAL_MS;
  if (state.videoStatus === 'ended') return 0;
  return getInlineVideoPlan(state).mount && HOLDING_STATUSES.has(state.videoStatus)
    ? null
    : HERO_AUTOPLAY_INTERVAL_MS;
}

export function scheduleAutoplay(delay, onAdvance, timers = globalThis) {
  if (delay == null) return undefined;
  const id = timers.setTimeout(onAdvance, delay);
  return () => timers.clearTimeout(id);
}

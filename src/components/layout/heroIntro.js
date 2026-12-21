// Intro Impact Frame (T7, S56–S59): título y línea roja → apertura sobre
// Coello → destello y pista roja → corte a la portada real. Candidata
// provisional: Web Animations API nativa (sin runtime ni media nueva), porque
// la geometría se calcula al reproducir y `cancel()` devuelve cada elemento a
// su estado natural. WAAPI y CSS no mostraron diferencias en laboratorio (L4).
// Sólo anima transform y opacity.

export const INTRO_DURATION_MS = 2100;
// Si la foto de la portada no está lista en este plazo desde el montaje, no
// hay intro: se suelta el telón y queda el catálogo, que cargó debajo.
export const INTRO_START_CUTOFF_MS = 1200;
export const INTRO_SAFETY_TIMEOUT_MS = INTRO_DURATION_MS + 900;

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const ENTRY_HASHES = new Set(['', '#', '#inicio']);
const PASSIVE_KEYS = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta']);
const BOOT_INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
const IGNORED_TARGETS = '[data-intro-skip]';

const EASE = 'cubic-bezier(.2, 0, 0, 1)';
const EASE_IN = 'cubic-bezier(.4, 0, 1, 1)';
const EASE_OUT = 'cubic-bezier(0, 0, .2, 1)';
// La capa llega a opacidad plena en este punto de su entrada; ahí el telón
// previo ya no se ve y cede, sobre la misma línea de tiempo.
const OVERLAY_OPAQUE_AT = 0.04;

// Telón previo: el negro del primer cuadro de la intro, pintado desde el
// primer render (ImpactFrameIntro.jsx) para que el catálogo no destelle antes
// de la intro. Se suelta una sola vez y nunca vuelve a mostrarse.
export function releaseIntroCover(cover) {
  if (cover) cover.hidden = true;
}

export function readIntroEnvironment(win = window, doc = document) {
  return {
    hash: win.location?.hash ?? '',
    reducedMotion: Boolean(win.matchMedia?.(REDUCED_MOTION_QUERY)?.matches),
    supportsAnimate: typeof win.Element?.prototype?.animate === 'function',
    hidden: doc.visibilityState === 'hidden',
    scrollY: win.scrollY || 0
  };
}

export function getIntroBlocker({
  hash = '',
  reducedMotion = false,
  supportsAnimate = false,
  hidden = false,
  scrollY = 0,
  interacted = false
} = {}) {
  if (reducedMotion) return 'reduced-motion';
  if (!supportsAnimate) return 'unsupported';
  if (!ENTRY_HASHES.has(hash)) return 'deep-link';
  if (hidden) return 'hidden';
  if (interacted) return 'interacted';
  if (scrollY > 1) return 'scrolled';
  return null;
}

export function parseObjectPosition(value = '') {
  const parts = String(value).trim().split(/\s+/);
  const parsed = parts.slice(0, 2).map((part) =>
    part.endsWith('%') ? Number.parseFloat(part) / 100 : Number.NaN
  );
  return parsed.length === 2 && parsed.every(Number.isFinite) ? parsed : [0.5, 0.5];
}

export function computeIntroGeometry({ viewport, rect, natural, objectPosition, focal }) {
  const vw = viewport.width;
  const vh = viewport.height;
  const { left: x0, top: y0, width: W, height: H } = rect;
  const nw = natural.width || 1600;
  const nh = natural.height || 900;
  const k = Math.max(W / nw, H / nh);
  const dw = nw * k;
  const dh = nh * k;
  const fx = (W - dw) * objectPosition[0] + focal[0] * dw;
  const fy = (H - dh) * objectPosition[1] + focal[1] * dh;
  const s = Math.max(vw / W, vh / H) * 1.45;
  const tx = Math.min(-x0, Math.max(vw - x0 - s * W, vw / 2 - x0 - s * fx));
  const ty = Math.min(-y0, Math.max(vh - y0 - s * H, vh * 0.42 - y0 - s * fy));
  const ey = y0 + ty + s * fy;
  const sh = Math.max(24, vh * 0.065);
  return {
    vw,
    vh,
    x0,
    y0,
    W,
    H,
    s,
    tx,
    ty,
    ey,
    sh,
    xL: vw * 0.12,
    xR: vw * 0.88,
    runwayTop: Math.min(vh - 8, ey + sh + 12)
  };
}

const px = (value) => `${Math.round(value * 10) / 10}px`;
const translate = (x, y, scale) =>
  `translate(${px(x)}, ${px(y)})${scale ? ` scale(${Math.round(scale * 1000) / 1000})` : ''}`;

function segment(start, end, from, to, easing = EASE) {
  const frames = [{ offset: 0, ...from }];
  if (start > 0) frames.push({ offset: start, ...from });
  frames[frames.length - 1].easing = easing;
  frames.push({ offset: end, ...to });
  if (end < 1) frames.push({ offset: 1, ...to });
  return frames;
}

export function buildIntroTracks(g, nodes) {
  const tracks = [];
  const add = (el, keyframes) => {
    if (el) tracks.push({ el, keyframes });
  };

  // Entrada breve de la capa; debajo, el telón negro la sostiene hasta que
  // llega a opacidad plena, así el catálogo no se ve a través de la rampa.
  add(nodes.overlay, [{ offset: 0, opacity: 0 }, { offset: OVERLAY_OPAQUE_AT, opacity: 1 }, { offset: 1, opacity: 1 }]);
  add(nodes.cover, [
    { offset: 0, opacity: 1 },
    { offset: OVERLAY_OPAQUE_AT, opacity: 1 },
    { offset: OVERLAY_OPAQUE_AT, opacity: 0 },
    { offset: 1, opacity: 0 }
  ]);

  // 1 · Título (0–700 ms): HEAD sube, la línea roja se dibuja, rótulo de temporada.
  nodes.typeLetters.forEach((el, i) => {
    const start = 0.03 + i * 0.033;
    add(el, segment(start, start + 0.22, { transform: 'translateY(112%)' }, { transform: 'translateY(0%)' }));
  });
  add(nodes.type, segment(0.34, 0.5, { transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.7)', opacity: 0 }, EASE_IN));
  add(nodes.rule, [
    { offset: 0, transform: 'scaleX(0)', opacity: 1 },
    { offset: 0.08, transform: 'scaleX(0)', opacity: 1, easing: EASE },
    { offset: 0.3, transform: 'scaleX(1)', opacity: 1 },
    { offset: 0.4, transform: 'scaleX(1)', opacity: 1, easing: EASE_IN },
    { offset: 0.48, transform: 'scaleX(1)', opacity: 0 },
    { offset: 1, transform: 'scaleX(1)', opacity: 0 }
  ]);
  add(nodes.meta, [
    { offset: 0, opacity: 0 },
    { offset: 0.08, opacity: 0 },
    { offset: 0.2, opacity: 1 },
    { offset: 0.34, opacity: 1 },
    { offset: 0.44, opacity: 0 },
    { offset: 1, opacity: 0 }
  ]);

  // 2 · Apertura (630–1000 ms): los obturadores abren una ranura sobre la
  // mirada; 3 · la abren hasta el recuadro exacto de la portada.
  const shutter = (el, closed, slit, cover) => add(el, [
    { offset: 0, transform: closed, opacity: 1 },
    { offset: 0.3, transform: closed, opacity: 1, easing: EASE },
    { offset: 0.46, transform: slit, opacity: 1 },
    { offset: 0.56, transform: slit, opacity: 1, easing: EASE },
    { offset: 0.8, transform: cover, opacity: 1, easing: EASE_OUT },
    { offset: 0.97, transform: cover, opacity: 0 },
    { offset: 1, transform: cover, opacity: 0 }
  ]);
  const [top, bottom, left, right] = nodes.shutters;
  shutter(top, translate(0, g.ey - g.vh), translate(0, g.ey - g.sh - g.vh), translate(0, g.y0 - g.vh));
  shutter(bottom, translate(0, g.ey), translate(0, g.ey + g.sh), translate(0, g.y0 + g.H));
  shutter(left, translate(g.vw / 2 - g.vw, 0), translate(g.xL - g.vw, 0), translate(g.x0 - g.vw, 0));
  shutter(right, translate(g.vw / 2, 0), translate(g.xR, 0), translate(g.x0 + g.W, 0));
  add(nodes.frame, [
    { offset: 0, transform: translate(g.tx, g.ty, g.s * 1.06), opacity: 1 },
    { offset: 0.5, transform: translate(g.tx, g.ty, g.s), opacity: 1, easing: EASE },
    { offset: 0.8, transform: translate(0, 0, 1), opacity: 1, easing: 'linear' },
    { offset: 0.86, transform: translate(0, 0, 1), opacity: 0 },
    { offset: 1, transform: translate(0, 0, 1), opacity: 0 }
  ]);
  add(nodes.light, [
    { offset: 0, opacity: 0, transform: 'translateX(-60%)' },
    { offset: 0.48, opacity: 0, transform: 'translateX(-60%)' },
    { offset: 0.58, opacity: 1, transform: 'translateX(-12%)' },
    { offset: 0.74, opacity: 0, transform: 'translateX(60%)' },
    { offset: 1, opacity: 0, transform: 'translateX(60%)' }
  ]);
  // 3 · Pista roja bajo la ranura.
  add(nodes.runway, [
    { offset: 0, transform: 'scaleX(0)', opacity: 1 },
    { offset: 0.5, transform: 'scaleX(0)', opacity: 1, easing: EASE },
    { offset: 0.66, transform: 'scaleX(1)', opacity: 1 },
    { offset: 0.72, transform: 'scaleX(1)', opacity: 1, easing: EASE_IN },
    { offset: 0.8, transform: 'scaleX(1)', opacity: 0 },
    { offset: 1, transform: 'scaleX(1)', opacity: 0 }
  ]);
  add(nodes.bg, segment(0.8, 0.97, { opacity: 1 }, { opacity: 0 }, EASE_OUT));

  // 4 · Corte a la portada (1680–2100 ms): la capa cede a la portada idéntica
  // y el texto real aterriza. Todos los fotogramas finales son el estado natural.
  add(nodes.heroShade, segment(0.8, 0.95, { opacity: 0 }, { opacity: 1 }));
  nodes.heroTitleLetters.forEach((el, i) => {
    const start = 0.78 + i * 0.02;
    add(el, segment(start, start + 0.16, { transform: 'translateY(105%)' }, { transform: 'translateY(0%)' }));
  });
  add(nodes.heroRunway, segment(0.82, 0.98, { transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }));
  nodes.heroFades.forEach((el, i) => {
    const start = 0.82 + Math.min(i, 5) * 0.012;
    add(el, segment(start, start + 0.12, { opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0px)' }));
  });
  return tracks;
}

export function collectIntroNodes(overlay, hero, cover = null) {
  if (!overlay || !hero) return null;
  const one = (root, selector) => root.querySelector(selector);
  const all = (root, selector) => [...root.querySelectorAll(selector)];
  return {
    overlay,
    cover,
    bg: one(overlay, '.impact-intro-bg'),
    frame: one(overlay, '.impact-intro-frame'),
    frameImg: one(overlay, '.impact-intro-frame img'),
    light: one(overlay, '.impact-intro-light'),
    shutters: ['top', 'bottom', 'left', 'right'].map((side) => one(overlay, `[data-shutter="${side}"]`)),
    runway: one(overlay, '.impact-intro-runway'),
    type: one(overlay, '.impact-intro-type'),
    typeLetters: all(overlay, '.impact-intro-type > span'),
    rule: one(overlay, '.impact-intro-rule'),
    meta: one(overlay, '.impact-intro-meta'),
    heroMedia: one(hero, '[data-intro-media]'),
    heroImg: one(hero, '[data-intro-media] img'),
    heroShade: one(hero, '[data-intro-shade]'),
    heroTitleLetters: all(hero, '[data-intro-title] > span'),
    heroRunway: one(hero, '[data-intro-runway]'),
    heroFades: all(hero, '[data-intro-fade]')
  };
}

function isImageReady(img) {
  return Boolean(img?.complete && img.naturalWidth > 0);
}

function isIgnoredTarget(target) {
  return Boolean(typeof target?.closest === 'function' && target.closest(IGNORED_TARGETS));
}

// Reproduce la intro sobre la foto ya cargada de la portada. Devuelve
// `stop(reason)` o null si no puede reproducirse (falla segura: nada queda
// oculto; el telón se suelta). Al terminar, por cualquier motivo, el telón se
// suelta en el mismo instante en que se cancelan las animaciones. Cualquier input, Escape, pestaña oculta, navegación, cambio real
// del viewport o cambio a movimiento reducido la corta; Tab no, para no
// atrapar el foco. Un `resize` con el mismo ancho y alto (Chrome Android lo
// emitió a los 26 ms de arrancar) no desalinea la geometría y no la corta.
export function playImpactFrameIntro({ nodes, win = window, doc = document, onEnd }) {
  const env = readIntroEnvironment(win, doc);
  if (
    !nodes || env.reducedMotion || !env.supportsAnimate || env.hidden ||
    !isImageReady(nodes.heroImg) || !nodes.heroMedia || !nodes.frameImg
  ) {
    releaseIntroCover(nodes?.cover);
    return null;
  }

  let animations = [];
  let ended = false;
  let safetyTimer = 0;
  const motionQuery = win.matchMedia?.(REDUCED_MOTION_QUERY);
  const viewport = { width: win.innerWidth, height: win.innerHeight };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish('skip');
      return;
    }
    if (PASSIVE_KEYS.has(event.key)) return;
    if (isIgnoredTarget(event.target) && (event.key === 'Enter' || event.key === ' ')) return;
    finish('input');
  };
  const onPointer = (event) => {
    if (!isIgnoredTarget(event.target)) finish('input');
  };
  const onFocusIn = (event) => {
    if (!isIgnoredTarget(event.target)) finish('input');
  };
  const onWheel = () => finish('input');
  const onScroll = () => {
    if ((win.scrollY || 0) > 1) finish('input');
  };
  const onVisibility = () => {
    if (doc.visibilityState === 'hidden') finish('hidden');
  };
  const onResize = () => {
    if (win.innerWidth !== viewport.width || win.innerHeight !== viewport.height) finish('resize');
  };
  const onNavigation = () => finish('navigation');
  const onMotion = (event) => {
    if (event.matches) finish('reduced-motion');
  };
  const docListeners = [
    ['keydown', onKeyDown],
    ['pointerdown', onPointer],
    ['focusin', onFocusIn],
    ['visibilitychange', onVisibility]
  ];
  const winListeners = [
    ['wheel', onWheel],
    ['touchmove', onWheel],
    ['scroll', onScroll],
    ['resize', onResize],
    ['hashchange', onNavigation],
    ['popstate', onNavigation]
  ];

  const release = () => {
    docListeners.forEach(([type, listener]) => doc.removeEventListener(type, listener, true));
    winListeners.forEach(([type, listener]) => win.removeEventListener(type, listener));
    motionQuery?.removeEventListener?.('change', onMotion);
    if (safetyTimer) win.clearTimeout(safetyTimer);
    releaseIntroCover(nodes.cover);
    animations.forEach((animation) => {
      try {
        animation.cancel();
      } catch {
        // Una animación ya cancelada no debe impedir la limpieza del resto.
      }
    });
    nodes.overlay.classList.remove('is-playing');
  };

  function finish(reason) {
    if (ended) return;
    ended = true;
    release();
    onEnd?.(reason);
  }

  try {
    const img = nodes.heroImg;
    const style = win.getComputedStyle(img);
    nodes.frameImg.src = img.currentSrc || img.src;
    nodes.frameImg.style.objectPosition = style.objectPosition;
    const rect = nodes.heroMedia.getBoundingClientRect();
    const geometry = computeIntroGeometry({
      viewport,
      rect,
      natural: { width: img.naturalWidth, height: img.naturalHeight },
      objectPosition: parseObjectPosition(style.objectPosition),
      focal: (nodes.heroMedia.dataset.focal || '0.5,0.3').split(',').map(Number)
    });
    Object.assign(nodes.frame.style, {
      left: px(rect.left),
      top: px(rect.top),
      width: px(rect.width),
      height: px(rect.height)
    });
    if (nodes.runway) {
      Object.assign(nodes.runway.style, {
        left: px(geometry.xL),
        top: px(geometry.runwayTop),
        width: px(geometry.xR - geometry.xL)
      });
    }
    nodes.overlay.classList.add('is-playing');
    for (const { el, keyframes } of buildIntroTracks(geometry, nodes)) {
      animations.push(el.animate(keyframes, { duration: INTRO_DURATION_MS, fill: 'both' }));
    }
  } catch {
    ended = true;
    release();
    return null;
  }

  docListeners.forEach(([type, listener]) => doc.addEventListener(type, listener, true));
  winListeners.forEach(([type, listener]) => win.addEventListener(type, listener, { passive: true }));
  motionQuery?.addEventListener?.('change', onMotion);
  safetyTimer = win.setTimeout(() => finish('timeout'), INTRO_SAFETY_TIMEOUT_MS);
  Promise.all(animations.map((animation) => animation.finished)).then(
    () => finish('complete'),
    () => {}
  );
  return finish;
}

// Arranque al cargar: sólo sin deep link ni movimiento reducido, después del
// doble rAF, con la foto de la portada decodificada antes del corte y sin
// input ni scroll del usuario. No espera el first-contentful-paint: el telón
// tapa el catálogo desde el primer render. No pide media nueva. `onDecline`
// avisa una vez si decide no reproducir (para soltar el telón y liberar el
// carrusel). Devuelve `cancel()`.
export function bootImpactFrameIntro({
  img,
  hash,
  start,
  onDecline,
  win = window,
  doc = document,
  cutoffMs = INTRO_START_CUTOFF_MS
}) {
  if (!img || getIntroBlocker({ ...readIntroEnvironment(win, doc), hash })) {
    onDecline?.();
    return () => {};
  }

  let done = false;
  let framesPainted = false;
  let decoding = false;
  let frameId = 0;

  const cancel = () => {
    if (done) return;
    done = true;
    win.cancelAnimationFrame?.(frameId);
    win.clearTimeout(cutoffTimer);
    BOOT_INPUT_EVENTS.forEach((type) => win.removeEventListener(type, decline, true));
    img.removeEventListener?.('load', attempt);
  };

  function decline() {
    if (done) return;
    cancel();
    onDecline?.();
  }

  function attempt() {
    if (done || decoding || !framesPainted || !isImageReady(img)) return;
    decoding = true;
    Promise.resolve()
      .then(() => img.decode?.())
      .catch(() => {})
      .then(() => {
        if (done) return;
        if (getIntroBlocker(readIntroEnvironment(win, doc))) {
          decline();
          return;
        }
        cancel();
        start();
      });
  }

  const cutoffTimer = win.setTimeout(decline, cutoffMs);
  BOOT_INPUT_EVENTS.forEach((type) => win.addEventListener(type, decline, true));
  img.addEventListener?.('load', attempt);
  frameId = win.requestAnimationFrame(() => {
    frameId = win.requestAnimationFrame(() => {
      framesPainted = true;
      attempt();
    });
  });
  return cancel;
}

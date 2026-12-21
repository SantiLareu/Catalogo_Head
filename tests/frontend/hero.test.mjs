// T7 (S45–S59, S61, S66) y T11 (S70–S77): portada B con carrusel editorial
// automático cada 3 s y la intro Impact Frame. head-2027-pop T2 (S3–S22):
// cinco escenas con material POP y video de Speed en el carrusel.
// head-2027-pop-refinement T1 (S2–S4, S7, S8): rotación continua sin pausa
// global, espera al fin real de un video en curso, «Colección Coello» hacia la
// Coello Junior 2026 y videos de Coello y Balls junto a su póster. Pedido
// posterior: Coello, Balls y Speed arrancan solos y sin sonido al entrar a su
// escena; el sonido es una elección del usuario para ese montaje.
// head-2027-verified-pop-video T1 (S2, S5): la portada vuelve a ser estática;
// un video sólo se monta (y se descarga y verifica) cuando el usuario lo pide,
// nunca por la rotación ni al entrar a la escena. Pedido posterior: al entrar
// a una escena con video a la vista se pide sólo ese video y arranca
// silenciado, con un plazo absoluto de 6 s; sin arranque quedan la portada y
// su botón, y la misma escena no se rearma. Prueba los
// contratos observables de los módulos puros que usan Hero.jsx e
// ImpactFrameIntro.jsx, con reloj y DOM falsos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as heroSlidesModule from '../../src/components/layout/heroSlides.js';
import {
  HERO_AUTOPLAY_INTERVAL_MS,
  carouselReducer,
  createCarouselState,
  getAutoplayDelay,
  getInlineVideoPlan,
  getSlideHref,
  heroSlides,
  scheduleAutoplay
} from '../../src/components/layout/heroSlides.js';
import {
  INTRO_DURATION_MS,
  INTRO_SAFETY_TIMEOUT_MS,
  INTRO_START_CUTOFF_MS,
  bootImpactFrameIntro,
  buildIntroTracks,
  computeIntroGeometry,
  getIntroBlocker,
  parseObjectPosition,
  playImpactFrameIntro
} from '../../src/components/layout/heroIntro.js';
import { getCatalogTargetIds, getProductTargetId } from '../../src/utils/navigation.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const catalog = JSON.parse(readFileSync(path.join(repoRoot, 'generated/catalog.json'), 'utf8'));
const flush = () => new Promise((resolve) => setImmediate(resolve));

// Reloj determinista: setTimeout, clearTimeout y requestAnimationFrame.
function createClock() {
  let now = 0;
  let seq = 0;
  const timers = new Map();
  const frames = new Map();
  return {
    setTimeout(callback, delay = 0) {
      seq += 1;
      timers.set(seq, { callback, at: now + delay });
      return seq;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    requestAnimationFrame(callback) {
      seq += 1;
      frames.set(seq, callback);
      return seq;
    },
    cancelAnimationFrame(id) {
      frames.delete(id);
    },
    frame() {
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach((callback) => callback(now));
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, timer]) => timer.at <= end)
          .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].callback();
      }
      now = end;
    },
    get pending() {
      return timers.size;
    }
  };
}

// Espejo de los efectos de Hero.jsx: un único timeout por [delay, index] y
// precarga de la escena siguiente sólo mientras la rotación está habilitada;
// y el plazo absoluto del arranque automático, uno por [autoPending, session].
function createCarouselHarness(state, clock) {
  let current = state;
  let cleanup = null;
  let deps = null;
  let deadline = null;
  let deadlineDeps = null;
  const syncDeadline = () => {
    const { autoPending, session } = getInlineVideoPlan(current);
    if (deadlineDeps && deadlineDeps[0] === autoPending && deadlineDeps[1] === session) return;
    if (deadline) deadline();
    deadlineDeps = [autoPending, session];
    deadline = autoPending
      ? scheduleAutoplay(
        heroSlidesModule.HERO_VIDEO_AUTOSTART_MS,
        () => dispatch({ type: 'video-timeout', session }),
        clock
      ) || null
      : null;
  };
  const sync = () => {
    syncDeadline();
    const delay = getAutoplayDelay(current);
    if (deps && deps[0] === delay && deps[1] === current.index) return;
    if (cleanup) cleanup();
    deps = [delay, current.index];
    if (delay != null) current = carouselReducer(current, { type: 'preload' });
    cleanup = scheduleAutoplay(delay, () => dispatch({ type: 'auto' }), clock) || null;
  };
  const dispatch = (action) => {
    current = carouselReducer(current, action);
    sync();
  };
  sync();
  return {
    dispatch,
    get state() {
      return current;
    }
  };
}

const COELLO_COLLECTION_INDEX = 1;
const BALLS_INDEX = 3;
const SPEED_INDEX = 4;

function readyCarousel(options = {}) {
  let state = createCarouselState({
    titles: heroSlides.map((slide) => slide.title),
    videoKinds: heroSlides.map((slide) => slide.video?.kind ?? null),
    ...options
  });
  state = carouselReducer(state, { type: 'hero-ready' });
  state = carouselReducer(state, { type: 'in-view', value: true });
  return state;
}

// Llega a la escena pedida con el avance automático (silencioso).
function atScene(index, options) {
  let state = readyCarousel(options);
  while (state.index !== index) state = carouselReducer(state, { type: 'auto' });
  return state;
}

// La escena después de su intento automático vencido: póster y botón,
// sin video montado (el punto de partida de un pedido manual).
function idleAt(index, options) {
  const state = atScene(index, options);
  const { autoPending, session } = getInlineVideoPlan(state);
  return autoPending ? carouselReducer(state, { type: 'video-timeout', session }) : state;
}

// Pide el video de la escena (botón del hueco o «Reproducir video»).
function requestedAt(index, options) {
  return carouselReducer(idleAt(index, options), { type: 'video-request' });
}

// Una escena nueva sólo intenta su propio arranque automático, si tiene video.
function assertOnlyOwnAutoStart(state, message) {
  const plan = getInlineVideoPlan(state);
  const hasVideo = heroSlides[state.index].video != null;
  assert.deepEqual([plan.mount, plan.autoPending, state.videoRequested], [hasVideo, hasVideo, false], message);
}

// ---------------------------------------------------------------- slides

test('la portada tiene exactamente cinco escenas en orden y la escena 1 queda intacta', () => {
  assert.equal(heroSlides.length, 5);
  assert.deepEqual(heroSlides.map((slide) => slide.id), ['coello', 'coello-collection', 'extreme', 'balls', 'speed']);
  assert.equal('HERO_PRODUCT_IMAGE' in heroSlidesModule, false, 'la foto de la pala ya no se monta sobre Coello');
  const first = heroSlides[0];
  const { src, srcSet, ...image } = first.image;
  assert.deepEqual(
    { id: first.id, title: first.title, credit: first.credit, source: first.source, focal: first.focal, link: first.link, video: first.video, image },
    {
      id: 'coello',
      title: 'Arturo Coello y la Coello Pro 2026',
      credit: 'Foto campaña 2026',
      source: 'assets/2026-padel-coello-heroHeader.jpg',
      focal: [0.485, 0.205],
      link: { label: 'Coello Pro 2026', productId: 'COELLO PRO 2026' },
      video: undefined,
      image: {
        width: 1600,
        height: 900,
        alt: 'Arturo Coello en una cancha de pádel, en posición de espera con su pala HEAD',
        position: '50% 20%',
        mobilePosition: '47% 16%'
      }
    }
  );
  assert.equal(path.basename(fileURLToPath(src)), '2026-padel-coello-heroHeader-960.webp');
  assert.deepEqual(
    srcSet.split(',').map((item) => {
      const [url, descriptor] = item.trim().split(' ');
      return `${path.basename(fileURLToPath(url))} ${descriptor}`;
    }),
    ['2026-padel-coello-heroHeader-960.webp 960w', '2026-padel-coello-heroHeader-1600.webp 1600w']
  );
  assert.equal(first.image.fit, undefined, 'la escena 1 conserva el recorte cover');
});

const POP_DIR = path.join(repoRoot, 'assets/editorial/head-2027/pop');

test('las escenas POP usan la copia única del material entregado; Coello y Balls emparejan póster y video', () => {
  const expected = {
    'coello-collection': {
      poster: ['coello-poster.webp', 759, 1280],
      video: ['paired', 'coello-collection.mp4', 1280, 720, 'Ver campaña'],
      link: { label: 'Colección Coello', productId: 'COELLO JUNIOR 2026' }
    },
    extreme: { poster: ['extreme-collection.webp', 778, 1280], link: { label: 'Paletas pádel', target: 'categoria-paletas-padel' } },
    balls: { poster: ['balls-poster.webp', 738, 1313], video: ['paired', 'balls.mp4', 478, 850, 'Ver video'] },
    speed: { poster: ['speed-poster.webp', 478, 850], video: ['inline', 'speed-collection.mp4', 478, 850, 'Reproducir video'] }
  };
  for (const slide of heroSlides.slice(1)) {
    const want = expected[slide.id];
    assert.ok(want, slide.id);
    const [file, width, height] = want.poster;
    assert.ok(slide.image.src.startsWith('file:'), `${slide.id}: asset local resuelto por new URL`);
    assert.equal(fileURLToPath(slide.image.src), path.join(POP_DIR, file), slide.id);
    assert.equal(slide.image.srcSet, undefined, `${slide.id}: un solo archivo, sin derivados`);
    assert.deepEqual([slide.image.width, slide.image.height], [width, height], `${slide.id}: dimensiones reales`);
    assert.ok(height > width, `${slide.id}: vertical`);
    assert.equal(slide.image.fit, 'contain', `${slide.id}: se muestra entera, sin recorte`);
    assert.match(slide.image.mat, /^linear-gradient\(/, `${slide.id}: paspartú con colores de la campaña`);
    assert.doesNotMatch(slide.image.mat, /url\(/, `${slide.id}: el paspartú es sólo CSS`);
    assert.ok(slide.image.alt.length > 20, `${slide.id}: texto alternativo`);
    assert.ok(slide.title && slide.credit, slide.id);
    assert.deepEqual(slide.link, want.link, `${slide.id}: acción de la banda`);
    if (want.video) {
      const [kind, videoFile, videoWidth, videoHeight, label] = want.video;
      assert.deepEqual(
        { kind: slide.video.kind, file: path.basename(fileURLToPath(slide.video.src)), width: slide.video.width, height: slide.video.height, label: slide.video.label },
        { kind, file: videoFile, width: videoWidth, height: videoHeight, label }
      );
      assert.equal(path.dirname(fileURLToPath(slide.video.src)), POP_DIR);
    } else {
      assert.equal(slide.video, undefined, slide.id);
    }
  }
  assert.equal(heroSlides.filter((slide) => slide.video?.kind === 'inline').length, 1, 'sólo Speed arranca solo');
  assert.deepEqual(heroSlides.filter((slide) => slide.video?.kind === 'paired').map((slide) => slide.id), ['coello-collection', 'balls']);
  assert.equal(heroSlides.some((slide) => slide.video?.kind === 'dialog'), false, 'Coello y Balls ya no abren un modal');
  assert.ok(heroSlides[1].video.title && heroSlides[3].video.title, 'nombre accesible del video');
  // Coello: póster vertical y video horizontal; Balls: los dos verticales.
  assert.ok(heroSlides[1].video.width > heroSlides[1].video.height);
  assert.ok(heroSlides[3].video.height > heroSlides[3].video.width);
});

const srcSetFiles = (slide) => slide.image.srcSet.split(',').map((item) => {
  const [url, descriptor] = item.trim().split(' ');
  return { url, width: Number.parseInt(descriptor, 10) };
});

test('la foto de la escena 1 sigue siendo el derivado local del repo, sin base64 ni red externa', () => {
  const editorialDir = path.join(repoRoot, 'assets/editorial/head-2027');
  for (const slide of heroSlides.slice(0, 1)) {
    const files = srcSetFiles(slide);
    assert.equal(files.length, 2, `${slide.id}: dos anchos`);
    assert.equal(slide.image.src, files[0].url, `${slide.id}: src es la variante chica`);
    assert.ok(files[0].width < files[1].width, `${slide.id}: srcSet ordenado`);
    for (const { url } of files) {
      assert.ok(url.startsWith('file:'), `${slide.id}: ${url} debe resolverse como asset local`);
      const filePath = fileURLToPath(url);
      assert.equal(path.dirname(filePath), editorialDir, `${slide.id}: ${filePath}`);
      assert.ok(existsSync(filePath), `falta ${filePath}`);
      assert.ok(statSync(filePath).size < 160_000, `${filePath} pesa demasiado`);
    }
    assert.equal(slide.image.width, files[1].width, `${slide.id}: width es el ancho mayor`);
    assert.equal(Math.round((slide.image.width / slide.image.height) * 1000), 1778, `${slide.id}: 16:9 estable`);
    assert.ok(slide.image.alt.length > 10, `${slide.id}: texto alternativo`);
  }
  assert.match(path.basename(fileURLToPath(heroSlides[0].image.src)), /^2026-padel-coello-heroHeader-960\.webp$/);
});

test('la escena 1 conserva su original y su rótulo; las POP se rotulan con el nombre de su campaña', () => {
  assert.equal(heroSlides[0].credit, 'Foto campaña 2026');
  assert.ok(existsSync(path.join(repoRoot, heroSlides[0].source)));
  assert.deepEqual(heroSlides.slice(1).map((slide) => [slide.title, slide.credit]), [
    ['Coello Collection', 'Coello Collection'],
    ['Extreme Collection', 'Extreme Collection'],
    ['Padel Balls', 'Padel Balls'],
    ['Speed Collection', 'Speed Collection']
  ]);
  for (const slide of heroSlides) {
    assert.doesNotMatch(`${slide.credit} ${slide.image.alt}`, /oficial/i, slide.id);
  }
});

test('los enlaces de las escenas apuntan a destinos reales del catálogo, con IDs literales', () => {
  const validTargetIds = getCatalogTargetIds(catalog.categories, catalog.products);
  // Extreme: no hay subcategoría Extreme en el catálogo; el usuario eligió
  // la categoría Paletas pádel (head-2027-pop T2).
  assert.deepEqual(heroSlides.map((slide) => getSlideHref(slide, validTargetIds)), [
    `#${getProductTargetId('COELLO PRO 2026')}`,
    `#${getProductTargetId('COELLO JUNIOR 2026')}`,
    '#categoria-paletas-padel',
    null,
    null
  ]);
  assert.deepEqual(heroSlides[2].link, { label: 'Paletas pádel', target: 'categoria-paletas-padel' });
  assert.equal(getProductTargetId('COELLO PRO 2026'), 'producto-COELLO_20PRO_202026');
  assert.equal(getProductTargetId('COELLO JUNIOR 2026'), 'producto-COELLO_20JUNIOR_202026');
  assert.deepEqual(heroSlides.map((slide) => getSlideHref(slide, new Set())), [null, null, null, null, null]);
});

test('«Colección Coello» lleva a la Coello Junior 2026, la primera pala habilitada de la colección Coello', () => {
  const coelloPaddles = catalog.products
    .filter((product) => product.enabled !== false && product.category === 'paletas-padel' && /^COELLO /.test(product.id))
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
  assert.equal(coelloPaddles[0].id, 'COELLO JUNIOR 2026', 'ID literal del catálogo generado');
  assert.equal(heroSlides[COELLO_COLLECTION_INDEX].link.productId, coelloPaddles[0].id);
  assert.equal(heroSlides[COELLO_COLLECTION_INDEX].link.label, 'Colección Coello');
});

// ------------------------------------------------------------- carrusel

test('estado inicial: primera escena y sólo la primera foto; el estado no tiene pausa global, hover ni modal', () => {
  const state = createCarouselState({ titles: ['a', 'b', 'c'] });
  assert.equal(state.index, 0);
  assert.equal(state.count, 3);
  assert.deepEqual(state.loaded, [0]);
  assert.equal(state.announcement, '');
  for (const key of ['playing', 'hovered', 'dialogIndex', 'dialogIndexes']) {
    assert.equal(key in state, false, `sin «${key}»`);
  }
  assert.equal('isMotionRunning' in heroSlidesModule, false, 'no hay pausa global que consultar');
  assert.equal(getAutoplayDelay(carouselReducer(state, { type: 'hero-ready' })), 3000);
  const reduced = createCarouselState({ titles: ['a', 'b'], reducedMotion: true });
  assert.equal(getAutoplayDelay(carouselReducer(reduced, { type: 'hero-ready' })), null);
});

test('anterior y siguiente envuelven y anuncian la escena elegida por el usuario', () => {
  let state = createCarouselState({ titles: ['Coello', 'Paletas', 'Calzado'] });
  state = carouselReducer(state, { type: 'prev', source: 'user' });
  assert.equal(state.index, 2);
  assert.equal(state.announcement, 'Escena 3 de 3: Calzado');
  state = carouselReducer(state, { type: 'next', source: 'user' });
  assert.equal(state.index, 0);
  assert.equal(state.announcement, 'Escena 1 de 3: Coello');
  assert.deepEqual([...state.loaded].sort(), [0, 2]);
});

test('el avance automático no anuncia nada', () => {
  let state = createCarouselState({ titles: ['Coello', 'Paletas', 'Calzado'] });
  state = carouselReducer(state, { type: 'next', source: 'user' });
  state = carouselReducer(state, { type: 'auto' });
  assert.equal(state.index, 2);
  assert.equal(state.announcement, '');
});

test('autoplay: avanza cada 3 s (2999 ms todavía no), envuelve y deja un solo temporizador', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(createCarouselState({ titles: ['a', 'b', 'c'] }), clock);
  carousel.dispatch({ type: 'hero-ready' });
  carousel.dispatch({ type: 'in-view', value: true });
  assert.equal(HERO_AUTOPLAY_INTERVAL_MS, 3000);
  assert.equal(getAutoplayDelay(carousel.state), 3000);
  clock.advance(2999);
  assert.equal(carousel.state.index, 0);
  clock.advance(1);
  assert.equal(carousel.state.index, 1);
  assert.equal(clock.pending, 1);
  clock.advance(2999);
  assert.equal(carousel.state.index, 1);
  clock.advance(1);
  assert.equal(carousel.state.index, 2);
  clock.advance(3000);
  assert.equal(carousel.state.index, 0);
  assert.equal(clock.pending, 1);
  assert.equal(carousel.state.announcement, '', 'el avance automático es silencioso');
});

test('rotación: las escenas sin video duran 3 s; una con video espera a lo sumo 6 s su arranque y, sin arranque, 3 s más', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(readyCarousel(), clock);
  const visited = [];
  for (let step = 0; step < heroSlides.length * 2; step += 1) {
    const { index } = carousel.state;
    const kind = heroSlides[index].video?.kind ?? null;
    let plan = getInlineVideoPlan(carousel.state);
    assert.deepEqual(
      [plan.kind, plan.mount, plan.autoPending, plan.showPlay, plan.soundControl, plan.sound],
      [kind, kind != null, kind != null, kind != null, false, false],
      `escena ${index + 1}: póster y, si hay video, su botón mientras se pide solo`
    );
    if (kind != null) {
      assert.equal(getAutoplayDelay(carousel.state), null, 'espera el arranque');
      clock.advance(5999);
      assert.equal(carousel.state.index, index);
      clock.advance(1);
      plan = getInlineVideoPlan(carousel.state);
      assert.deepEqual([plan.mount, plan.showPlay], [false, true], `escena ${index + 1}: sin arranque quedan póster y botón`);
    }
    assert.equal(getAutoplayDelay(carousel.state), 3000);
    clock.advance(2999);
    assert.equal(carousel.state.index, index);
    clock.advance(1);
    visited.push(index);
    assert.equal(carousel.state.index, (index + 1) % heroSlides.length, 'pasa a la escena siguiente');
    assert.equal(carousel.state.announcement, '', 'en silencio');
  }
  assert.deepEqual(visited, [0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
});

test('a pedido: Coello, Balls y Speed montan su video sin sonido y retienen su escena hasta el fin real', () => {
  for (const index of [COELLO_COLLECTION_INDEX, BALLS_INDEX, SPEED_INDEX]) {
    const clock = createClock();
    const carousel = createCarouselHarness(idleAt(index), clock);
    assert.equal(getInlineVideoPlan(carousel.state).mount, false, 'tras el intento automático, sin pedido no hay video');
    carousel.dispatch({ type: 'video-request' });
    const plan = getInlineVideoPlan(carousel.state);
    assert.deepEqual([plan.mount, plan.started, plan.showPlay, plan.sound], [true, false, false, false], `escena ${index + 1}: sin sonido`);
    assert.equal(getAutoplayDelay(carousel.state), null, 'arrancando: no se corta a los 3 s');
    assert.equal(clock.pending, 0);
    carousel.dispatch({ type: 'video-playing', session: plan.session });
    assert.equal(getInlineVideoPlan(carousel.state).started, true);
    clock.advance(60_000);
    assert.equal(carousel.state.index, index, 'el clip no se corta');
    carousel.dispatch({ type: 'video-ended', session: plan.session });
    assert.equal(getInlineVideoPlan(carousel.state).mount, false, 'al terminar se libera el video');
    clock.advance(0);
    assert.equal(carousel.state.index, (index + 1) % heroSlides.length, 'pasa a la escena siguiente');
    assert.equal(carousel.state.announcement, '', 'en silencio');
    assertOnlyOwnAutoStart(carousel.state, 'la escena siguiente sólo intenta su propio arranque');
  }
});

// Flechas y swipe despachan la misma acción { source: 'user' } (Hero.jsx).
for (const type of ['next', 'prev']) {
  test(`«${type}» del usuario (flecha o swipe) cambia y anuncia la escena; la rotación sigue cada 3 s desde ahí`, () => {
    const clock = createClock();
    const carousel = createCarouselHarness(readyCarousel(), clock);
    clock.advance(3000);
    assert.equal(carousel.state.index, 1);
    clock.advance(2000);
    carousel.dispatch({ type, source: 'user' });
    const chosen = type === 'next' ? 2 : 0;
    assert.equal(carousel.state.index, chosen);
    assert.match(carousel.state.announcement, new RegExp(`^Escena ${chosen + 1} de 5: `));
    assert.equal(clock.pending, 1, 'un temporizador nuevo para la escena elegida');
    clock.advance(2999);
    assert.equal(carousel.state.index, chosen, 'los 3 s cuentan desde la escena elegida');
    clock.advance(1);
    assert.equal(carousel.state.index, chosen + 1, 'la flecha no detiene la rotación');
    assert.equal(carousel.state.announcement, '', 'el avance automático sigue siendo silencioso');
    const arrived = getInlineVideoPlan(carousel.state);
    if (arrived.mount) {
      assert.equal(getAutoplayDelay(carousel.state), null, 'una escena con video espera su clip');
      carousel.dispatch({ type: 'video-ended', session: arrived.session });
      clock.advance(0);
    } else {
      clock.advance(3000);
    }
    assert.equal(carousel.state.index, chosen + 2);
  });
}

test('S2: hover, foco, menú o cualquier otra señal de la página no detienen la rotación', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(readyCarousel(), clock);
  clock.advance(1000);
  for (const action of [
    { type: 'hover', value: true },
    { type: 'focus-enter' },
    { type: 'stop-motion' },
    { type: 'open-dialog' },
    { type: 'action-focus', value: false },
    { type: 'pause' },
    { type: 'play' },
    { type: 'reset' },
    { type: 'preload' }
  ]) {
    carousel.dispatch(action);
  }
  clock.advance(1999);
  assert.equal(carousel.state.index, 0);
  clock.advance(1);
  assert.equal(carousel.state.index, 1, 'el temporizador en curso no se reinició');
  // Coello Collection espera a lo sumo 6 s su arranque y después dura 3 s.
  clock.advance(6000);
  assert.equal(getInlineVideoPlan(carousel.state).mount, false);
  clock.advance(3000);
  assert.equal(carousel.state.index, 2);
  clock.advance(3000);
  assert.equal(carousel.state.index, 3);
});

test('las acciones de la pausa global, el hover y el modal ya no existen: son no-ops', () => {
  const state = readyCarousel();
  for (const type of ['stop-motion', 'resume-motion', 'focus-enter', 'hover', 'open-dialog', 'close-dialog', 'pause', 'play', 'reset']) {
    assert.equal(carouselReducer(state, { type, value: true }), state, type);
  }
});

test('fuera de vista: la rotación estática sigue cada 3 s sin pedir ni montar ningún video', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(readyCarousel(), clock);
  carousel.dispatch({ type: 'in-view', value: false });
  for (const index of [1, 2, 3, 4]) {
    clock.advance(3000);
    assert.equal(carousel.state.index, index);
    assert.equal(getInlineVideoPlan(carousel.state).mount, false, `escena ${index + 1}: sin video fuera de vista`);
  }
  assert.equal(getAutoplayDelay(carousel.state), 3000, 'Speed sin video a la vista dura como una estática');
  clock.advance(3000);
  assert.equal(carousel.state.index, 0);
  clock.advance(3000);
  assert.equal(carousel.state.index, COELLO_COLLECTION_INDEX);
  carousel.dispatch({ type: 'video-request' });
  assert.equal(getInlineVideoPlan(carousel.state).mount, false, 'un pedido fuera de vista no monta el video');
  assert.equal(carousel.state.announcement, '');
});

test('pestaña oculta: no agenda (el navegador la suspende) y al volver retoma 3 s desde la escena activa', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(readyCarousel(), clock);
  clock.advance(2000);
  carousel.dispatch({ type: 'page-visible', value: false });
  assert.equal(getAutoplayDelay(carousel.state), null);
  assert.equal(clock.pending, 0);
  clock.advance(60_000);
  assert.equal(carousel.state.index, 0);
  carousel.dispatch({ type: 'page-visible', value: true });
  clock.advance(2999);
  assert.equal(carousel.state.index, 0);
  clock.advance(1);
  assert.equal(carousel.state.index, 1);
});

test('autoplay: no rota ni precarga durante la intro, con la pestaña oculta o antes de la primera foto', () => {
  const titles = heroSlides.map((slide) => slide.title);
  const notReady = createCarouselState({ titles });
  assert.equal(getAutoplayDelay(notReady), null, 'sin primera foto lista');

  const ready = readyCarousel();
  assert.equal(getAutoplayDelay(ready), 3000);
  for (const [action, label] of [
    [{ type: 'intro', value: true }, 'intro activa'],
    [{ type: 'page-visible', value: false }, 'pestaña oculta']
  ]) {
    const clock = createClock();
    const carousel = createCarouselHarness(carouselReducer(ready, action), clock);
    assert.equal(getAutoplayDelay(carousel.state), null, label);
    clock.advance(20000);
    assert.equal(carousel.state.index, 0, label);
    assert.deepEqual(carousel.state.loaded, [0], `${label}: no se pide la escena siguiente`);
  }

  const clock = createClock();
  const carousel = createCarouselHarness(carouselReducer(ready, { type: 'intro', value: true }), clock);
  carousel.dispatch({ type: 'intro', value: false });
  assert.deepEqual(carousel.state.loaded, [0, 1], 'precarga la siguiente al habilitarse la rotación');
  clock.advance(3000);
  assert.equal(carousel.state.index, 1);
});

test('autoplay: con la intro pendiente al montar no rota ni pide la escena siguiente hasta que se resuelve', () => {
  const clock = createClock();
  const pending = readyCarousel({ introActive: true });
  assert.equal(pending.introActive, true);
  const carousel = createCarouselHarness(pending, clock);
  clock.advance(20000);
  assert.equal(carousel.state.index, 0);
  assert.deepEqual(carousel.state.loaded, [0], 'la escena 2 no compite con la intro ni con la carga inicial');
  carousel.dispatch({ type: 'intro', value: false });
  assert.deepEqual(carousel.state.loaded, [0, 1]);
  clock.advance(2999);
  assert.equal(carousel.state.index, 0, 'los 3 s se cuentan desde el fin de la intro');
  clock.advance(1);
  assert.equal(carousel.state.index, 1);
  assert.equal(createCarouselState({ titles: ['a', 'b'] }).introActive, false);
});

test('intro activa: ningún video se monta, ni Speed ni uno pedido', () => {
  const speed = carouselReducer(atScene(SPEED_INDEX), { type: 'intro', value: true });
  assert.equal(getInlineVideoPlan(speed).mount, false);
  let coello = carouselReducer(atScene(COELLO_COLLECTION_INDEX), { type: 'intro', value: true });
  coello = carouselReducer(coello, { type: 'video-request' });
  assert.equal(getInlineVideoPlan(coello).mount, false);
});

test('movimiento reducido: sin rotación ni autoplay; flechas y videos a pedido siguen disponibles', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(readyCarousel({ reducedMotion: true }), clock);
  clock.advance(60_000);
  assert.equal(carousel.state.index, 0);
  assert.equal(clock.pending, 0);
  carousel.dispatch({ type: 'next', source: 'user' });
  assert.equal(carousel.state.index, COELLO_COLLECTION_INDEX);
  assert.equal(carousel.state.announcement, 'Escena 2 de 5: Coello Collection');
  assert.equal(getInlineVideoPlan(carousel.state).mount, false);
  assert.equal(getInlineVideoPlan(carousel.state).showPlay, true, 'el hueco ofrece reproducir');
  carousel.dispatch({ type: 'video-request' });
  let plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.kind, plan.mount, plan.sound], ['paired', true, false], 'el video pedido se reproduce igual, sin sonido');
  carousel.dispatch({ type: 'video-playing', session: plan.session });
  carousel.dispatch({ type: 'video-ended', session: plan.session });
  clock.advance(60_000);
  assert.equal(carousel.state.index, COELLO_COLLECTION_INDEX, 'al terminar no cambia de escena solo');
  assert.equal(getInlineVideoPlan(carousel.state).mount, false, 'vuelve a ofrecer el video');
  carousel.dispatch({ type: 'prev', source: 'user' });
  carousel.dispatch({ type: 'prev', source: 'user' });
  assert.equal(carousel.state.index, SPEED_INDEX);
  plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.showPlay], [false, true], 'Speed: miniatura y «Reproducir video», sin autoplay');
  carousel.dispatch({ type: 'video-request' });
  assert.equal(getInlineVideoPlan(carousel.state).mount, true);
  clock.advance(60_000);
  assert.equal(carousel.state.index, SPEED_INDEX);
});

test('un cambio a movimiento reducido detiene la rotación sin cortar un video pedido; al volver, nada arranca solo', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(atScene(SPEED_INDEX), clock);
  carousel.dispatch({ type: 'reduced-motion', value: true });
  assert.deepEqual([getInlineVideoPlan(carousel.state).mount, getInlineVideoPlan(carousel.state).showPlay], [false, true]);
  clock.advance(60_000);
  assert.equal(carousel.state.index, SPEED_INDEX);
  carousel.dispatch({ type: 'reduced-motion', value: false });
  assert.equal(getInlineVideoPlan(carousel.state).mount, false, 'Speed no arranca solo');
  clock.advance(3000);
  assert.equal(carousel.state.index, 0, 'y la rotación continúa sin una pausa pegajosa');

  const requested = createCarouselHarness(requestedAt(SPEED_INDEX), createClock());
  const { session } = getInlineVideoPlan(requested.state);
  requested.dispatch({ type: 'video-playing', session });
  requested.dispatch({ type: 'reduced-motion', value: true });
  const plan = getInlineVideoPlan(requested.state);
  assert.deepEqual([plan.mount, plan.session], [true, session], 'el video pedido por el usuario sigue');
});

// ----------------------------------------------- Coello y Balls emparejados

test('Coello y Balls: al entrar muestran su botón de reproducción; el pedido monta el video sin sonido sólo a la vista, con la pestaña visible y sin intro', () => {
  for (const index of [COELLO_COLLECTION_INDEX, BALLS_INDEX]) {
    const idle = getInlineVideoPlan(idleAt(index));
    assert.deepEqual(
      [idle.kind, idle.mount, idle.showPlay, idle.sound, idle.soundControl],
      ['paired', false, true, false, false],
      `escena ${index + 1}: sin pedido, sólo «Ver campaña»/«Ver video»`
    );
    assert.equal(getAutoplayDelay(idleAt(index)), 3000);
    const base = requestedAt(index);
    const plan = getInlineVideoPlan(base);
    assert.deepEqual(
      [plan.kind, plan.mount, plan.showPlay, plan.sound, plan.soundControl],
      ['paired', true, false, false, true],
      `escena ${index + 1}: video pedido, silenciado, con su botón de sonido`
    );
    assert.equal(getAutoplayDelay(base), null, 'arrancando: no se corta a los 3 s');
    for (const [action, label] of [
      [{ type: 'in-view', value: false }, 'fuera de vista'],
      [{ type: 'page-visible', value: false }, 'pestaña oculta'],
      [{ type: 'intro', value: true }, 'intro activa']
    ]) {
      const closed = getInlineVideoPlan(carouselReducer(base, action));
      assert.deepEqual([closed.mount, closed.sound, closed.soundControl], [false, false, false], label);
      assert.equal(closed.showPlay, true, `${label}: el hueco ofrece reproducir`);
    }
    assert.equal(getInlineVideoPlan(carouselReducer(base, { type: 'reduced-motion', value: true })).mount, true, 'movimiento reducido no corta un pedido');
  }
  for (const index of [0, 2]) {
    const plan = getInlineVideoPlan(atScene(index));
    assert.deepEqual([plan.mount, plan.showPlay, plan.sound, plan.soundControl], [false, false, false, false], `escena ${index + 1}`);
  }
  assert.equal(getInlineVideoPlan(readyCarousel()).mount, false, 'nada en la carga inicial');
  assert.equal(getInlineVideoPlan(readyCarousel({ reducedMotion: true })).mount, false);
});

test('Coello y Balls: reproduciendo, la escena espera hasta el fin real y entonces avanza', () => {
  for (const index of [COELLO_COLLECTION_INDEX, BALLS_INDEX]) {
    const clock = createClock();
    const carousel = createCarouselHarness(requestedAt(index), clock);
    const plan = getInlineVideoPlan(carousel.state);
    assert.equal(plan.mount, true);
    assert.equal(getAutoplayDelay(carousel.state), null, 'arrancando: el arranque no corta el clip');
    clock.advance(60_000);
    assert.equal(carousel.state.index, index);
    carousel.dispatch({ type: 'video-playing', session: plan.session });
    clock.advance(120_000);
    assert.equal(carousel.state.index, index, 'reproduciendo: la escena espera');
    carousel.dispatch({ type: 'video-ended', session: plan.session });
    assert.equal(getInlineVideoPlan(carousel.state).mount, false, 'terminado: se libera');
    clock.advance(0);
    assert.equal(carousel.state.index, index + 1, 'al terminar pasa a la escena siguiente');
    assert.equal(carousel.state.announcement, '');
    assertOnlyOwnAutoStart(carousel.state, 'la escena siguiente sólo intenta su propio arranque');
  }
});

test('Coello y Balls: pausado, bloqueado, con error o trabado vuelve al ritmo de 3 s', () => {
  for (const type of ['video-paused', 'video-blocked', 'video-error', 'video-stalled']) {
    const clock = createClock();
    const carousel = createCarouselHarness(requestedAt(COELLO_COLLECTION_INDEX), clock);
    const { session } = getInlineVideoPlan(carousel.state);
    if (type !== 'video-blocked' && type !== 'video-error') carousel.dispatch({ type: 'video-playing', session });
    clock.advance(10_000);
    carousel.dispatch({ type, session });
    assert.equal(getAutoplayDelay(carousel.state), 3000, type);
    assert.equal(getInlineVideoPlan(carousel.state).mount, type !== 'video-error', `${type}: sólo el error desmonta`);
    assert.equal(
      getInlineVideoPlan(carousel.state).showPlay,
      type === 'video-blocked' || type === 'video-error',
      `${type}: el hueco ofrece reproducir sólo si no hay elemento usable o el navegador lo bloqueó`
    );
    clock.advance(2999);
    assert.equal(carousel.state.index, COELLO_COLLECTION_INDEX, type);
    clock.advance(1);
    assert.equal(carousel.state.index, 2, `${type}: sin rotación colgada`);
    assert.equal(getInlineVideoPlan(carousel.state).mount, false, `${type}: se libera al dejar la escena`);
  }
});

test('Coello y Balls: reanudar con los controles nativos vuelve a esperar el fin del video', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(requestedAt(BALLS_INDEX), clock);
  const { session } = getInlineVideoPlan(carousel.state);
  carousel.dispatch({ type: 'video-playing', session });
  carousel.dispatch({ type: 'video-paused', session });
  assert.equal(getInlineVideoPlan(carousel.state).showPlay, false, 'pausado: quedan los controles nativos, sin tapar el video');
  clock.advance(2000);
  carousel.dispatch({ type: 'video-playing', session });
  assert.equal(getAutoplayDelay(carousel.state), null);
  clock.advance(60_000);
  assert.equal(carousel.state.index, BALLS_INDEX);
  carousel.dispatch({ type: 'video-stalled', session });
  carousel.dispatch({ type: 'video-playing', session });
  assert.equal(getAutoplayDelay(carousel.state), null, 'un trabón que se recupera sigue esperando');
  carousel.dispatch({ type: 'video-ended', session });
  clock.advance(0);
  assert.equal(carousel.state.index, SPEED_INDEX);
});

test('Coello y Balls: con error, tocar de nuevo reintenta con un montaje nuevo', () => {
  let state = requestedAt(COELLO_COLLECTION_INDEX);
  const first = getInlineVideoPlan(state).session;
  state = carouselReducer(state, { type: 'video-error', session: first });
  assert.equal(carouselReducer(state, { type: 'video-blocked', session: first }), state, 'el rechazo de play() no tapa el error');
  state = carouselReducer(state, { type: 'video-request' });
  const retry = getInlineVideoPlan(state);
  assert.equal(retry.mount, true);
  assert.notEqual(retry.session, first);
});

test('Coello y Balls: salir de vista u ocultar la pestaña libera el video pedido; la rotación sigue fuera de vista', () => {
  for (const leave of [{ type: 'in-view', value: false }, { type: 'page-visible', value: false }]) {
    const clock = createClock();
    const carousel = createCarouselHarness(requestedAt(COELLO_COLLECTION_INDEX), clock);
    const { session } = getInlineVideoPlan(carousel.state);
    carousel.dispatch({ type: 'video-playing', session });
    carousel.dispatch({ type: 'video-sound', session, value: true });
    carousel.dispatch(leave);
    assert.equal(getInlineVideoPlan(carousel.state).mount, false, `${leave.type}: liberado en el acto`);
    assert.equal(carouselReducer(carousel.state, { type: 'video-ended', session }), carousel.state, 'eventos tardíos ignorados');
    if (leave.type === 'in-view') {
      clock.advance(3000);
      assert.equal(carousel.state.index, 2, 'fuera de vista sigue rotando');
    } else {
      carousel.dispatch({ ...leave, value: true });
      assert.deepEqual(
        [getInlineVideoPlan(carousel.state).mount, getInlineVideoPlan(carousel.state).showPlay],
        [false, true],
        'al volver no arranca solo: ofrece reproducir'
      );
      carousel.dispatch({ type: 'video-request' });
      const back = getInlineVideoPlan(carousel.state);
      assert.equal(back.mount, true);
      assert.notEqual(back.session, session, 'con un montaje nuevo');
      assert.equal(back.sound, false, 'y sin sonido: el sonido elegido era del montaje liberado');
    }
  }
});

test('Coello y Balls: la flecha deja el video al instante; eventos del video dejado no mueven la escena nueva', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(requestedAt(COELLO_COLLECTION_INDEX), clock);
  const { session } = getInlineVideoPlan(carousel.state);
  carousel.dispatch({ type: 'video-playing', session });
  carousel.dispatch({ type: 'next', source: 'user' });
  assert.equal(carousel.state.index, 2);
  assert.equal(getInlineVideoPlan(carousel.state).mount, false);
  for (const type of ['video-ended', 'video-playing', 'video-paused', 'video-stalled', 'video-blocked', 'video-error']) {
    assert.equal(carouselReducer(carousel.state, { type, session }), carousel.state, type);
  }
  clock.advance(3000);
  assert.equal(carousel.state.index, BALLS_INDEX);
});

// --------------------------------------------------------------- Speed

test('Speed: sin pedido muestra su miniatura y «Reproducir video»; el pedido se monta sólo con su escena activa, a la vista, pestaña visible y sin intro', () => {
  const idle = getInlineVideoPlan(idleAt(SPEED_INDEX));
  assert.deepEqual({ mount: idle.mount, showPlay: idle.showPlay }, { mount: false, showPlay: true });
  const base = requestedAt(SPEED_INDEX);
  assert.deepEqual(
    { mount: getInlineVideoPlan(base).mount, showPlay: getInlineVideoPlan(base).showPlay },
    { mount: true, showPlay: false }
  );
  for (const [action, label] of [
    [{ type: 'in-view', value: false }, 'fuera de vista'],
    [{ type: 'page-visible', value: false }, 'pestaña oculta'],
    [{ type: 'intro', value: true }, 'intro activa']
  ]) {
    assert.equal(getInlineVideoPlan(carouselReducer(base, action)).mount, false, label);
  }
  for (const index of [0, 2]) {
    const other = { ...base, index };
    assert.equal(getInlineVideoPlan(other).mount, false, `escena ${index + 1}`);
    assert.equal(getInlineVideoPlan(other).showPlay, false, `escena ${index + 1}`);
  }
  assert.equal(getInlineVideoPlan(readyCarousel()).mount, false, 'nada en la carga inicial');
  assert.equal(getInlineVideoPlan(createCarouselState({ titles: ['a', 'b'] })).mount, false, 'sin escena de video');
});

// ------------------------------------------------------------- sonido

test('sonido: cada montaje arranca silenciado; activarlo no reinicia, no vuelve a pedir ni mueve la escena; la escena siguiente vuelve a silenciar', () => {
  for (const index of [COELLO_COLLECTION_INDEX, BALLS_INDEX, SPEED_INDEX]) {
    const clock = createClock();
    const carousel = createCarouselHarness(requestedAt(index), clock);
    const plan = getInlineVideoPlan(carousel.state);
    const { session } = plan;
    assert.deepEqual([plan.mount, plan.sound, plan.soundControl], [true, false, true], `escena ${index + 1}`);
    carousel.dispatch({ type: 'video-playing', session });
    const playing = carousel.state;
    carousel.dispatch({ type: 'video-sound', session, value: true });
    let next = getInlineVideoPlan(carousel.state);
    assert.deepEqual(
      [next.mount, next.session, next.started, next.showPlay, next.sound],
      [true, session, true, false, true],
      'el mismo montaje, ya reproduciendo, ahora con sonido'
    );
    assert.equal(carousel.state.index, index);
    assert.equal(carousel.state.videoStatus, playing.videoStatus, 'el estado del video no cambia');
    assert.deepEqual(carousel.state.loaded, playing.loaded, 'no pide nada');
    assert.equal(getAutoplayDelay(carousel.state), null, 'sigue esperando el fin del clip');
    assert.equal(clock.pending, 0, 'no agenda un avance');
    assert.equal(carousel.state.announcement, '');
    assert.equal(carouselReducer(carousel.state, { type: 'video-sound', session, value: true }), carousel.state, 'idempotente');
    assert.equal(carouselReducer(carousel.state, { type: 'video-sound', session: session - 1, value: false }), carousel.state, 'un montaje viejo no lo cambia');
    carousel.dispatch({ type: 'video-sound', session, value: false });
    assert.equal(getInlineVideoPlan(carousel.state).sound, false, 'silenciar de nuevo');
    carousel.dispatch({ type: 'video-sound', session, value: true });

    // Pausado vale la regla de 3 s; cambiar el sonido no reinicia ese plazo.
    carousel.dispatch({ type: 'video-paused', session });
    assert.equal(getInlineVideoPlan(carousel.state).sound, true);
    clock.advance(2000);
    carousel.dispatch({ type: 'video-sound', session, value: false });
    carousel.dispatch({ type: 'video-sound', session, value: true });
    assert.equal(clock.pending, 1);
    clock.advance(999);
    assert.equal(carousel.state.index, index, 'el sonido no adelanta la escena');
    clock.advance(1);
    assert.equal(carousel.state.index, (index + 1) % heroSlides.length, 'ni la retrasa');
    next = getInlineVideoPlan(carousel.state);
    assert.equal(next.sound, false, 'la escena siguiente arranca sin sonido');
    assert.notEqual(next.session, session);
  }

  // Bloqueado: el mismo elemento reproduce en el gesto y conserva su sonido;
  // un archivo fallido se reintenta con un montaje nuevo y sin sonido.
  let state = requestedAt(BALLS_INDEX);
  const { session } = getInlineVideoPlan(state);
  state = carouselReducer(state, { type: 'video-sound', session, value: true });
  state = carouselReducer(state, { type: 'video-blocked', session });
  assert.deepEqual([getInlineVideoPlan(state).showPlay, getInlineVideoPlan(state).soundControl], [true, false], 'bloqueado: reproducir, no sonido');
  state = carouselReducer(state, { type: 'video-request' });
  assert.deepEqual([getInlineVideoPlan(state).session, getInlineVideoPlan(state).sound, getInlineVideoPlan(state).soundControl], [session, true, true]);
  state = carouselReducer(state, { type: 'video-error', session });
  state = carouselReducer(state, { type: 'video-request' });
  assert.deepEqual([getInlineVideoPlan(state).mount, getInlineVideoPlan(state).sound], [true, false]);
  assert.notEqual(getInlineVideoPlan(state).session, session);

  // Sin video en la escena, el aviso de sonido no hace nada.
  const still = readyCarousel();
  assert.equal(carouselReducer(still, { type: 'video-sound', session: still.videoSession, value: true }), still);
});

test('Coello y Balls bloqueados: el hueco ofrece reproducir en el mismo elemento y la escena dura 3 s; al reproducir vuelve a esperar el fin', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(requestedAt(BALLS_INDEX), clock);
  const { session } = getInlineVideoPlan(carousel.state);
  carousel.dispatch({ type: 'video-blocked', session });
  let plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.showPlay, plan.soundControl, plan.session], [true, true, false, session]);
  assert.equal(getAutoplayDelay(carousel.state), 3000);
  clock.advance(2000);
  carousel.dispatch({ type: 'video-request' });
  plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.showPlay, plan.soundControl, plan.session], [true, false, true, session], 'mismo elemento');
  assert.equal(getAutoplayDelay(carousel.state), null);
  clock.advance(60_000);
  assert.equal(carousel.state.index, BALLS_INDEX);
  carousel.dispatch({ type: 'video-playing', session });
  carousel.dispatch({ type: 'video-ended', session });
  clock.advance(0);
  assert.equal(carousel.state.index, SPEED_INDEX);
});

test('Speed: bloqueado o con error vuelve a 3 s, con «Reproducir video» usable mientras está activa', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(requestedAt(SPEED_INDEX), clock);
  const { session } = getInlineVideoPlan(carousel.state);
  carousel.dispatch({ type: 'video-blocked', session });
  let plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.showPlay, plan.started, plan.session], [true, true, false, session], 'mismo elemento para reproducir dentro del gesto');
  assert.equal(getAutoplayDelay(carousel.state), 3000);
  clock.advance(2000);
  carousel.dispatch({ type: 'video-request' });
  plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.showPlay, plan.session], [true, false, session]);
  assert.equal(getAutoplayDelay(carousel.state), null, 'pedido: el arranque no se corta');
  carousel.dispatch({ type: 'video-playing', session });
  clock.advance(60_000);
  assert.equal(carousel.state.index, SPEED_INDEX);
  carousel.dispatch({ type: 'video-ended', session });
  clock.advance(0);
  assert.equal(carousel.state.index, 0, 'al terminar vuelve a la escena 1');

  const failing = createCarouselHarness(requestedAt(SPEED_INDEX), createClock());
  const failed = getInlineVideoPlan(failing.state).session;
  failing.dispatch({ type: 'video-error', session: failed });
  plan = getInlineVideoPlan(failing.state);
  assert.deepEqual([plan.mount, plan.showPlay], [false, true]);
  assert.equal(getAutoplayDelay(failing.state), 3000);
  failing.dispatch({ type: 'video-request' });
  assert.equal(getInlineVideoPlan(failing.state).mount, true);
  assert.notEqual(getInlineVideoPlan(failing.state).session, failed, 'reintento con un elemento nuevo');

  const ignored = createClock();
  const blocked = createCarouselHarness(requestedAt(SPEED_INDEX), ignored);
  blocked.dispatch({ type: 'video-blocked', session: getInlineVideoPlan(blocked.state).session });
  ignored.advance(3000);
  assert.equal(blocked.state.index, 0, 'sin tocarlo, sigue la rotación');
});

test('Speed: «Pausar video» pausa sólo el video; pausado vuelve a 3 s y «Reproducir video» retoma el mismo elemento', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(requestedAt(SPEED_INDEX), clock);
  const { session } = getInlineVideoPlan(carousel.state);
  carousel.dispatch({ type: 'video-playing', session });
  carousel.dispatch({ type: 'video-paused', session });
  let plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.started, plan.showPlay, plan.session], [true, true, true, session]);
  assert.equal(carousel.state.announcement, '', 'sin anuncio de pausa');
  assert.equal(getAutoplayDelay(carousel.state), 3000);
  clock.advance(2000);
  carousel.dispatch({ type: 'video-request' });
  plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.showPlay, plan.session], [true, false, session]);
  carousel.dispatch({ type: 'video-playing', session });
  clock.advance(60_000);
  assert.equal(carousel.state.index, SPEED_INDEX);
  carousel.dispatch({ type: 'video-paused', session });
  clock.advance(3000);
  assert.equal(carousel.state.index, 0);
});

test('Speed: trabado sin datos no deja la rotación colgada', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(requestedAt(SPEED_INDEX), clock);
  carousel.dispatch({ type: 'video-stalled', session: getInlineVideoPlan(carousel.state).session });
  assert.equal(getAutoplayDelay(carousel.state), 3000);
  clock.advance(3000);
  assert.equal(carousel.state.index, 0);
});

test('Speed: pestaña oculta o fuera de vista liberan; al volver, montaje nuevo y eventos viejos ignorados', () => {
  for (const leave of [{ type: 'page-visible', value: false }, { type: 'in-view', value: false }]) {
    let state = requestedAt(SPEED_INDEX);
    const old = getInlineVideoPlan(state).session;
    state = carouselReducer(state, leave);
    assert.equal(getInlineVideoPlan(state).mount, false, leave.type);
    state = carouselReducer(state, { ...leave, value: true });
    assert.equal(getInlineVideoPlan(state).mount, false, 'al volver no arranca solo');
    state = carouselReducer(state, { type: 'video-request' });
    const fresh = getInlineVideoPlan(state);
    assert.equal(fresh.mount, true, 'un pedido nuevo lo vuelve a montar');
    assert.notEqual(fresh.session, old, 'con una sesión nueva');
    for (const type of ['video-ended', 'video-blocked', 'video-playing', 'video-paused', 'video-stalled']) {
      assert.equal(carouselReducer(state, { type, session: old }), state, `${type} de la sesión vieja se ignora`);
    }
  }
});

// --------------------------------------------- arranque automático (6 s)
// head-2027-verified-pop-video, pedido posterior: al entrar a una escena con
// video, ese video (sólo ese MP4) se pide solo y silenciado; el carrusel
// espera a lo sumo 6 s a que arranque, y si no, quedan la portada y su botón.

function autoPlan(state) {
  const plan = getInlineVideoPlan(state);
  return [plan.mount, plan.autoPending, plan.showPlay, plan.soundControl, plan.sound];
}

test('arranque automático: al entrar a una escena con video (rotación o flecha) se pide sólo ese video, silenciado, con la portada y su botón a la vista', () => {
  assert.equal(heroSlidesModule.HERO_VIDEO_AUTOSTART_MS, 6000);
  const clock = createClock();
  const carousel = createCarouselHarness(readyCarousel(), clock);
  assert.deepEqual(autoPlan(carousel.state), [false, false, false, false, false], 'la carga inicial no pide ningún MP4');
  clock.advance(3000);
  assert.equal(carousel.state.index, COELLO_COLLECTION_INDEX);
  let plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual(
    [plan.kind, plan.mount, plan.autoPending, plan.showPlay, plan.soundControl, plan.sound, plan.started],
    ['paired', true, true, true, false, false, false],
    'pedido solo: el botón queda sobre el hueco hasta que de verdad arranque'
  );
  assert.equal(carousel.state.videoRequested, false, 'no es un pedido del usuario');
  assert.equal(getAutoplayDelay(carousel.state), null, 'la escena espera el arranque');
  carousel.dispatch({ type: 'video-playing', session: plan.session });
  plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual(
    [plan.mount, plan.autoPending, plan.showPlay, plan.soundControl, plan.sound, plan.started],
    [true, false, false, true, false, true],
    'arrancó silenciado: el video reemplaza al botón y aparece «Activar sonido»'
  );
  clock.advance(60_000);
  assert.equal(carousel.state.index, COELLO_COLLECTION_INDEX, 'reproduciendo: la escena espera su fin real');
  carousel.dispatch({ type: 'video-ended', session: plan.session });
  clock.advance(0);
  assert.equal(carousel.state.index, 2);
  assert.deepEqual(autoPlan(carousel.state), [false, false, false, false, false], 'Extreme no tiene video');
  clock.advance(3000);
  assert.equal(carousel.state.index, BALLS_INDEX);
  assert.deepEqual(autoPlan(carousel.state), [true, true, true, false, false], 'Balls también se pide solo');
  const balls = getInlineVideoPlan(carousel.state).session;
  carousel.dispatch({ type: 'next', source: 'user' });
  assert.equal(carousel.state.index, SPEED_INDEX);
  plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.kind, ...autoPlan(carousel.state)], ['inline', true, true, true, false, false], 'la flecha a Speed también: «Reproducir video» sigue');
  assert.notEqual(plan.session, balls, 'el video de Balls se soltó al cambiar de escena');
  assert.equal(getInlineVideoPlan({ ...carousel.state, index: 0 }).mount, false, 'sólo la escena activa monta');
});

test('arranque automático: plazo absoluto de 6 s; si no arranca, se suelta el video, quedan póster y botón, la escena vuelve a 3 s y no se rearma', () => {
  for (const index of [COELLO_COLLECTION_INDEX, BALLS_INDEX, SPEED_INDEX]) {
    const clock = createClock();
    const carousel = createCarouselHarness(atScene(index), clock);
    const { session } = getInlineVideoPlan(carousel.state);
    assert.deepEqual(autoPlan(carousel.state), [true, true, true, false, false], `escena ${index + 1}`);
    assert.equal(clock.pending, 1, 'sólo el plazo del arranque: la rotación espera');
    // Un aviso de sonido o un evento de otro montaje no extienden el plazo.
    clock.advance(3000);
    carousel.dispatch({ type: 'video-sound', session, value: false });
    carousel.dispatch({ type: 'video-playing', session: session - 1 });
    clock.advance(2999);
    assert.equal(getInlineVideoPlan(carousel.state).mount, true, `escena ${index + 1}: 5999 ms todavía espera`);
    assert.equal(carousel.state.index, index);
    clock.advance(1);
    const after = getInlineVideoPlan(carousel.state);
    assert.deepEqual(
      [after.mount, after.autoPending, after.showPlay, after.soundControl, after.sound],
      [false, false, true, false, false],
      `escena ${index + 1}: a los 6 s se desmonta (descarga cancelada) y queda el botón`
    );
    assert.notEqual(after.session, session, 'el montaje viejo se liberó');
    assert.equal(carousel.state.index, index, 'la portada se conserva');
    assert.equal(carousel.state.announcement, '');
    for (const type of ['video-playing', 'video-timeout', 'video-ended']) {
      assert.equal(carouselReducer(carousel.state, { type, session }), carousel.state, `${type} tardío se ignora`);
    }
    for (const [action, back] of [
      [{ type: 'in-view', value: false }, { type: 'in-view', value: true }],
      [{ type: 'page-visible', value: false }, { type: 'page-visible', value: true }],
      [{ type: 'reduced-motion', value: true }, { type: 'reduced-motion', value: false }],
      [{ type: 'save-data', value: true }, { type: 'save-data', value: false }]
    ]) {
      carousel.dispatch(action);
      carousel.dispatch(back);
      assert.deepEqual(autoPlan(carousel.state), [false, false, true, false, false], `${action.type}: no se rearma en la misma escena`);
    }
    assert.equal(getAutoplayDelay(carousel.state), 3000);
    clock.advance(2999);
    assert.equal(carousel.state.index, index);
    clock.advance(1);
    assert.equal(carousel.state.index, (index + 1) % heroSlides.length, 'sin rotación colgada');
  }
});

test('arranque automático: tocar el botón mientras se pide toma el mismo montaje y la misma descarga, sin plazo de 6 s', () => {
  for (const index of [COELLO_COLLECTION_INDEX, SPEED_INDEX]) {
    const clock = createClock();
    const carousel = createCarouselHarness(atScene(index), clock);
    const { session } = getInlineVideoPlan(carousel.state);
    clock.advance(4000);
    carousel.dispatch({ type: 'video-request' });
    const plan = getInlineVideoPlan(carousel.state);
    assert.deepEqual(
      [plan.mount, plan.session, plan.autoPending, plan.showPlay, plan.soundControl, plan.sound],
      [true, session, false, false, true, false],
      `escena ${index + 1}: sin remontar ni volver a pedir`
    );
    assert.equal(carousel.state.videoRequested, true, 'ahora es un pedido del usuario');
    assert.equal(clock.pending, 0, 'el plazo automático se canceló; rige la vigilancia manual');
    clock.advance(60_000);
    assert.deepEqual([carousel.state.index, getInlineVideoPlan(carousel.state).mount], [index, true]);
  }
});

test('arranque automático: cambiar de escena, salir de vista u ocultar la pestaña lo cancela; al volver no se rearma, una escena nueva sí lo intenta', () => {
  for (const [leave, back] of [
    [{ type: 'in-view', value: false }, { type: 'in-view', value: true }],
    [{ type: 'page-visible', value: false }, { type: 'page-visible', value: true }]
  ]) {
    const clock = createClock();
    const carousel = createCarouselHarness(atScene(COELLO_COLLECTION_INDEX), clock);
    const { session } = getInlineVideoPlan(carousel.state);
    carousel.dispatch(leave);
    assert.equal(getInlineVideoPlan(carousel.state).mount, false, `${leave.type}: descarga cancelada en el acto`);
    carousel.dispatch(back);
    assert.deepEqual(autoPlan(carousel.state), [false, false, true, false, false], `${leave.type}: al volver, póster y botón`);
    assert.notEqual(getInlineVideoPlan(carousel.state).session, session);
    carousel.dispatch({ type: 'next', source: 'user' });
    carousel.dispatch({ type: 'next', source: 'user' });
    assert.equal(carousel.state.index, BALLS_INDEX);
    assert.deepEqual(autoPlan(carousel.state), [true, true, true, false, false], 'una escena nueva vuelve a intentarlo');
  }

  // Rotación fuera de vista: entrar a la escena sin verla no pide nada, ni
  // siquiera al volver a la vista.
  const clock = createClock();
  const hidden = createCarouselHarness(readyCarousel(), clock);
  hidden.dispatch({ type: 'in-view', value: false });
  clock.advance(3000);
  assert.equal(hidden.state.index, COELLO_COLLECTION_INDEX);
  hidden.dispatch({ type: 'in-view', value: true });
  assert.deepEqual(autoPlan(hidden.state), [false, false, true, false, false]);

  // Cambiar de escena durante el arranque lo suelta; un evento viejo no mueve la nueva.
  const moving = createCarouselHarness(atScene(SPEED_INDEX), createClock());
  const old = getInlineVideoPlan(moving.state).session;
  moving.dispatch({ type: 'next', source: 'user' });
  assert.deepEqual(autoPlan(moving.state), [false, false, false, false, false]);
  assert.equal(carouselReducer(moving.state, { type: 'video-timeout', session: old }), moving.state);
});

test('arranque automático: con movimiento reducido o ahorro de datos queda manual; un cambio durante el arranque o la reproducción lo suelta', () => {
  assert.equal(createCarouselState({ titles: ['a'] }).saveData, false);
  assert.equal(createCarouselState({ titles: ['a'], saveData: true }).saveData, true);
  for (const flag of ['reducedMotion', 'saveData']) {
    let state = readyCarousel({ [flag]: true });
    state = carouselReducer(state, { type: 'next', source: 'user' });
    assert.deepEqual(autoPlan(state), [false, false, true, false, false], `${flag}: al entrar, sólo el botón`);
    state = carouselReducer(state, { type: 'video-request' });
    assert.deepEqual(autoPlan(state), [true, false, false, true, false], `${flag}: el pedido manual sigue igual`);
  }
  for (const type of ['reduced-motion', 'save-data']) {
    const pending = createCarouselHarness(atScene(BALLS_INDEX), createClock());
    pending.dispatch({ type, value: true });
    assert.deepEqual(autoPlan(pending.state), [false, false, true, false, false], `${type}: suelta el arranque pendiente`);
    pending.dispatch({ type, value: false });
    assert.equal(getInlineVideoPlan(pending.state).mount, false, `${type}: no se rearma`);

    const playing = createCarouselHarness(atScene(SPEED_INDEX), createClock());
    playing.dispatch({ type: 'video-playing', session: getInlineVideoPlan(playing.state).session });
    playing.dispatch({ type, value: true });
    assert.equal(getInlineVideoPlan(playing.state).mount, false, `${type}: un video que arrancó solo se suelta`);

    const requested = createCarouselHarness(requestedAt(SPEED_INDEX), createClock());
    const { session } = getInlineVideoPlan(requested.state);
    requested.dispatch({ type: 'video-playing', session });
    requested.dispatch({ type, value: true });
    assert.deepEqual([getInlineVideoPlan(requested.state).mount, getInlineVideoPlan(requested.state).session], [true, session], `${type}: el pedido del usuario sigue`);
  }
  const intro = carouselReducer(readyCarousel({ introActive: true }), { type: 'next', source: 'user' });
  assert.equal(getInlineVideoPlan(carouselReducer(intro, { type: 'intro', value: false })).mount, false, 'durante la intro no se arma');
});

test('arranque automático: el vencimiento del controlador siempre suelta un montaje automático de su sesión; nunca uno pedido, terminado o viejo', () => {
  for (const status of ['video-playing', 'video-paused', 'video-stalled', 'video-blocked']) {
    let state = atScene(BALLS_INDEX);
    const { session } = getInlineVideoPlan(state);
    state = carouselReducer(state, { type: status, session });
    state = carouselReducer(state, { type: 'video-timeout', session });
    assert.deepEqual(autoPlan(state), [false, false, true, false, false], `${status}: queda la portada con su botón, sin colgar la escena`);
    assert.notEqual(getInlineVideoPlan(state).session, session);
  }
  const requested = carouselReducer(atScene(SPEED_INDEX), { type: 'video-request' });
  assert.equal(carouselReducer(requested, { type: 'video-timeout', session: requested.videoSession }), requested, 'tomado a mano');
  let ended = atScene(SPEED_INDEX);
  ended = carouselReducer(ended, { type: 'video-playing', session: ended.videoSession });
  ended = carouselReducer(ended, { type: 'video-ended', session: ended.videoSession });
  assert.equal(carouselReducer(ended, { type: 'video-timeout', session: ended.videoSession }), ended, 'terminado');
  const manual = requestedAt(SPEED_INDEX);
  assert.equal(carouselReducer(manual, { type: 'video-timeout', session: manual.videoSession }), manual, 'pedido manual');
});

test('arranque automático bloqueado por el navegador: queda el mismo elemento con su botón, sin plazo ni rearmado; el toque reproduce ahí', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(atScene(BALLS_INDEX), clock);
  const { session } = getInlineVideoPlan(carousel.state);
  carousel.dispatch({ type: 'video-blocked', session });
  let plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.autoPending, plan.showPlay, plan.soundControl, plan.session], [true, false, true, false, session]);
  assert.equal(getAutoplayDelay(carousel.state), 3000, 'la escena vuelve a 3 s');
  assert.equal(clock.pending, 1, 'sin plazo automático: sólo la rotación');
  clock.advance(2000);
  carousel.dispatch({ type: 'video-request' });
  plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.showPlay, plan.soundControl, plan.session], [true, false, true, session], 'mismo elemento, dentro del gesto');
});

test('arranque automático: tras el plazo o un error, el botón reproduce con la política manual de siempre', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(atScene(SPEED_INDEX), clock);
  const first = getInlineVideoPlan(carousel.state).session;
  clock.advance(6000);
  assert.equal(getInlineVideoPlan(carousel.state).mount, false);
  carousel.dispatch({ type: 'video-request' });
  const plan = getInlineVideoPlan(carousel.state);
  assert.deepEqual([plan.mount, plan.autoPending, plan.showPlay, plan.sound], [true, false, false, false]);
  assert.notEqual(plan.session, first, 'un montaje nuevo vuelve a descargar y verificar');
  clock.advance(60_000);
  assert.deepEqual([carousel.state.index, getInlineVideoPlan(carousel.state).mount], [SPEED_INDEX, true], 'sin corte a los 6 s');

  const failing = createCarouselHarness(atScene(COELLO_COLLECTION_INDEX), createClock());
  const failed = getInlineVideoPlan(failing.state).session;
  failing.dispatch({ type: 'video-error', session: failed });
  assert.deepEqual(autoPlan(failing.state), [false, false, true, false, false], 'error: queda la portada con su botón');
  failing.dispatch({ type: 'video-request' });
  assert.equal(getInlineVideoPlan(failing.state).mount, true);
  assert.notEqual(getInlineVideoPlan(failing.state).session, failed);
});

// ------------------------------------------------- foco en la acción

test('foco de teclado en la acción de la escena: su destino no cambia mientras la tiene; al salir sigue cada 3 s', () => {
  const clock = createClock();
  const carousel = createCarouselHarness(readyCarousel(), clock);
  clock.advance(2000);
  carousel.dispatch({ type: 'action-focus', value: true });
  assert.equal(getAutoplayDelay(carousel.state), null);
  clock.advance(60_000);
  assert.equal(carousel.state.index, 0);
  assert.equal(carousel.state.announcement, '');
  carousel.dispatch({ type: 'action-focus', value: false });
  clock.advance(2999);
  assert.equal(carousel.state.index, 0);
  clock.advance(1);
  assert.equal(carousel.state.index, 1, 'no es una pausa pegajosa');

  carousel.dispatch({ type: 'action-focus', value: true });
  carousel.dispatch({ type: 'next', source: 'user' });
  assert.equal(carousel.state.index, 2);
  assert.equal(getAutoplayDelay(carousel.state), 3000, 'un cambio de escena reemplaza la acción y suelta la espera');

  const speed = createCarouselHarness(requestedAt(SPEED_INDEX), createClock());
  const { session } = getInlineVideoPlan(speed.state);
  speed.dispatch({ type: 'action-focus', value: true });
  speed.dispatch({ type: 'video-playing', session });
  speed.dispatch({ type: 'video-ended', session });
  assert.equal(getAutoplayDelay(speed.state), null, 'con «Reproducir video» enfocado, espera a que el foco salga');
  speed.dispatch({ type: 'action-focus', value: false });
  assert.equal(getAutoplayDelay(speed.state), 0);

  // El botón del hueco se reemplaza por el video: la espera por foco se suelta.
  let paired = carouselReducer(atScene(COELLO_COLLECTION_INDEX), { type: 'action-focus', value: true });
  paired = carouselReducer(paired, { type: 'video-request' });
  const pairedSession = getInlineVideoPlan(paired).session;
  paired = carouselReducer(paired, { type: 'video-playing', session: pairedSession });
  paired = carouselReducer(paired, { type: 'video-ended', session: pairedSession });
  assert.equal(getAutoplayDelay(paired), 0, 'al terminar avanza aunque el botón tuviera foco');
});

test('scheduleAutoplay sin demora no agenda nada', () => {
  const clock = createClock();
  assert.equal(scheduleAutoplay(null, () => {}, clock), undefined);
  assert.equal(clock.pending, 0);
});

// ------------------------------------------------------------------ intro

test('getIntroBlocker: deep link, movimiento reducido, soporte, pestaña, scroll e input', () => {
  const ok = { hash: '', reducedMotion: false, supportsAnimate: true, hidden: false, scrollY: 0, interacted: false };
  assert.equal(getIntroBlocker(ok), null);
  assert.equal(getIntroBlocker({ ...ok, hash: '#' }), null);
  assert.equal(getIntroBlocker({ ...ok, hash: '#inicio' }), null);
  assert.equal(getIntroBlocker({ ...ok, hash: '#categoria-pelotas' }), 'deep-link');
  assert.equal(getIntroBlocker({ ...ok, reducedMotion: true }), 'reduced-motion');
  assert.equal(getIntroBlocker({ ...ok, supportsAnimate: false }), 'unsupported');
  assert.equal(getIntroBlocker({ ...ok, hidden: true }), 'hidden');
  assert.equal(getIntroBlocker({ ...ok, scrollY: 40 }), 'scrolled');
  assert.equal(getIntroBlocker({ ...ok, interacted: true }), 'interacted');
});

test('parseObjectPosition admite porcentajes y cae al centro', () => {
  assert.deepEqual(parseObjectPosition('47% 16%'), [0.47, 0.16]);
  assert.deepEqual(parseObjectPosition('10px 20px'), [0.5, 0.5]);
  assert.deepEqual(parseObjectPosition(''), [0.5, 0.5]);
});

function fakeElement(name, extra = {}) {
  const classes = new Set();
  const element = {
    name,
    style: {},
    dataset: {},
    animations: [],
    classList: {
      add: (value) => classes.add(value),
      remove: (value) => classes.delete(value),
      contains: (value) => classes.has(value)
    },
    closest: () => null,
    animate(keyframes, options) {
      if (element.animateError) throw element.animateError;
      let finish;
      const animation = {
        keyframes,
        options,
        cancelled: false,
        cancel() {
          animation.cancelled = true;
        },
        finished: new Promise((resolve) => {
          finish = resolve;
        })
      };
      animation.finish = () => finish(animation);
      element.animations.push(animation);
      return animation;
    },
    ...extra
  };
  return element;
}

function fakeEnvironment({ reducedMotion = false, hidden = false, hash = '', supportsAnimate = true } = {}) {
  const clock = createClock();
  const listeners = new Map();
  const motionListeners = new Set();
  const on = (target) => ({
    addEventListener(type, listener) {
      const key = `${target}:${type}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(`${target}:${type}`)?.delete(listener);
    }
  });
  const mq = {
    matches: reducedMotion,
    addEventListener: (type, listener) => motionListeners.add(listener),
    removeEventListener: (type, listener) => motionListeners.delete(listener)
  };
  const win = {
    ...on('win'),
    ...clock,
    innerWidth: 390,
    innerHeight: 844,
    scrollY: 0,
    location: { hash },
    Element: { prototype: supportsAnimate ? { animate() {} } : {} },
    matchMedia: () => mq,
    getComputedStyle: () => ({ objectPosition: '47% 16%' })
  };
  const doc = { ...on('doc'), visibilityState: hidden ? 'hidden' : 'visible', activeElement: null };
  const emit = (target, type, event = {}) => {
    const all = [...(listeners.get(`${target}:${type}`) || [])];
    all.forEach((listener) => listener({ type, target: fakeElement('target'), preventDefault() { this.defaultPrevented = true; }, ...event }));
  };
  const listenerCount = () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0) + motionListeners.size;
  return { win, doc, clock, emit, mq, motionListeners, listenerCount };
}

function fakeIntroNodes({ imageReady = true } = {}) {
  const heroImg = fakeElement('heroImg', {
    complete: imageReady,
    naturalWidth: imageReady ? 1600 : 0,
    naturalHeight: imageReady ? 900 : 0,
    currentSrc: 'http://127.0.0.1/assets/2026-padel-coello-heroHeader-1600-abc.webp',
    src: 'http://127.0.0.1/assets/2026-padel-coello-heroHeader-960-abc.webp',
    decode: () => Promise.resolve(),
    addEventListener(type, listener) {
      heroImg.loadListener = listener;
    },
    removeEventListener() {
      heroImg.loadListener = null;
    }
  });
  return {
    overlay: fakeElement('overlay'),
    bg: fakeElement('bg'),
    frame: fakeElement('frame'),
    frameImg: fakeElement('frameImg', { src: '' }),
    light: fakeElement('light'),
    shutters: ['top', 'bottom', 'left', 'right'].map((side) => fakeElement(`shutter-${side}`)),
    runway: fakeElement('runway'),
    type: fakeElement('type'),
    typeLetters: [...'HEAD'].map((letter) => fakeElement(`type-${letter}`)),
    rule: fakeElement('rule'),
    meta: fakeElement('meta'),
    heroMedia: fakeElement('heroMedia', {
      dataset: { focal: '0.485,0.205' },
      getBoundingClientRect: () => ({ left: 0, top: 124, width: 390, height: 388 })
    }),
    heroImg,
    heroShade: fakeElement('heroShade'),
    heroTitleLetters: [...'HEAD'].map((letter) => fakeElement(`title-${letter}`)),
    heroRunway: fakeElement('heroRunway'),
    heroFades: [fakeElement('fade-ey'), fakeElement('fade-bar')]
  };
}

function allAnimations(nodes) {
  return Object.values(nodes)
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .flatMap((element) => element.animations || []);
}

test('computeIntroGeometry centra el foco y la última toma coincide con la portada', () => {
  const geometry = computeIntroGeometry({
    viewport: { width: 390, height: 844 },
    rect: { left: 0, top: 124, width: 390, height: 388 },
    natural: { width: 1600, height: 900 },
    objectPosition: [0.47, 0.16],
    focal: [0.485, 0.205]
  });
  assert.equal(geometry.x0, 0);
  assert.equal(geometry.y0, 124);
  assert.ok(geometry.s > 2, 'la apertura arranca con un recorte cerrado sobre Coello');
  assert.ok(geometry.ey > 0 && geometry.ey < 844, 'la ranura queda dentro de la pantalla');
  assert.ok(geometry.runwayTop <= 836);

  const tracks = buildIntroTracks(geometry, fakeIntroNodes());
  const frame = tracks.find((track) => track.el.name === 'frame');
  assert.equal(frame.keyframes.at(-1).transform, 'translate(0px, 0px) scale(1)');
  for (const track of tracks) {
    for (const keyframe of track.keyframes) {
      for (const key of Object.keys(keyframe)) {
        assert.ok(['offset', 'easing', 'transform', 'opacity'].includes(key), `${track.el.name}: ${key}`);
      }
    }
    const offsets = track.keyframes.map((keyframe) => keyframe.offset);
    assert.deepEqual(offsets, [...offsets].sort((a, b) => a - b), `${track.el.name}: offsets ordenados`);
  }
  const heroTitle = tracks.find((track) => track.el.name === 'title-H');
  assert.equal(heroTitle.keyframes.at(-1).transform, 'translateY(0%)');
  const fade = tracks.find((track) => track.el.name === 'fade-bar');
  assert.equal(fade.keyframes.at(-1).opacity, 1);
});

test('play reutiliza la foto ya cargada de la portada y anima sólo transform/opacity', () => {
  const env = fakeEnvironment();
  const nodes = fakeIntroNodes();
  const stop = playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd() {} });
  assert.equal(typeof stop, 'function');
  assert.equal(nodes.frameImg.src, nodes.heroImg.currentSrc, 'sin solicitud de media nueva');
  assert.equal(nodes.overlay.classList.contains('is-playing'), true);
  const animations = allAnimations(nodes);
  assert.ok(animations.length >= 20);
  assert.ok(animations.every((animation) => animation.options.duration === INTRO_DURATION_MS));
  assert.ok(animations.every((animation) => animation.options.fill === 'both'));
  assert.equal(nodes.frame.style.top, '124px');
  stop('cancel');
});

test('Escape salta la intro, cancela las animaciones y suelta los listeners', () => {
  const env = fakeEnvironment();
  const nodes = fakeIntroNodes();
  const ends = [];
  playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd: (reason) => ends.push(reason) });
  assert.ok(env.listenerCount() > 0);
  let prevented = false;
  env.emit('doc', 'keydown', { key: 'Escape', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(ends, ['skip']);
  assert.ok(allAnimations(nodes).every((animation) => animation.cancelled));
  assert.equal(nodes.overlay.classList.contains('is-playing'), false);
  assert.equal(env.listenerCount(), 0);
  assert.equal(env.clock.pending, 0);
});

test('Tab no corta la intro (no hay trampa de foco) y cualquier otra tecla sí', () => {
  const env = fakeEnvironment();
  const ends = [];
  playImpactFrameIntro({ nodes: fakeIntroNodes(), win: env.win, doc: env.doc, onEnd: (reason) => ends.push(reason) });
  env.emit('doc', 'keydown', { key: 'Tab' });
  assert.deepEqual(ends, []);
  env.emit('doc', 'keydown', { key: 'ArrowDown' });
  assert.deepEqual(ends, ['input']);
});

test('un toque fuera del botón de saltar corta la intro; sobre el botón no', () => {
  const env = fakeEnvironment();
  const ends = [];
  playImpactFrameIntro({ nodes: fakeIntroNodes(), win: env.win, doc: env.doc, onEnd: (reason) => ends.push(reason) });
  env.emit('doc', 'pointerdown', { target: fakeElement('skip', { closest: () => ({}) }) });
  assert.deepEqual(ends, []);
  env.emit('doc', 'pointerdown');
  assert.deepEqual(ends, ['input']);
});

test('pestaña oculta, cambio a movimiento reducido y navegación cortan la intro', () => {
  for (const [emit, reason] of [
    [(env) => { env.doc.visibilityState = 'hidden'; env.emit('doc', 'visibilitychange'); }, 'hidden'],
    [(env) => { env.mq.matches = true; env.motionListeners.forEach((listener) => listener({ matches: true })); }, 'reduced-motion'],
    [(env) => env.emit('win', 'hashchange'), 'navigation'],
    [(env) => { env.win.innerHeight -= 56; env.emit('win', 'resize'); }, 'resize']
  ]) {
    const env = fakeEnvironment();
    const ends = [];
    playImpactFrameIntro({ nodes: fakeIntroNodes(), win: env.win, doc: env.doc, onEnd: (value) => ends.push(value) });
    emit(env);
    assert.deepEqual(ends, [reason]);
    assert.equal(env.listenerCount(), 0, reason);
  }
});

// head-2027-mobile-impact-frame T2 (S1, S2, S4): en Chrome 158 Android (360×674)
// llegó un `resize` sin cambio de tamaño a los 26 ms de arrancar, y otro igual
// después; cortaba la intro aunque la geometría seguía siendo válida.
test('un resize sin cambio de tamaño no corta la intro y termina sola', async () => {
  const env = fakeEnvironment();
  env.win.innerWidth = 360;
  env.win.innerHeight = 674;
  const nodes = fakeIntroNodes();
  const ends = [];
  playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd: (reason) => ends.push(reason) });
  const listeners = env.listenerCount();
  env.clock.advance(26);
  env.emit('win', 'resize');
  env.clock.advance(17);
  env.emit('win', 'resize');
  assert.deepEqual(ends, []);
  assert.equal(nodes.overlay.classList.contains('is-playing'), true);
  assert.ok(allAnimations(nodes).every((animation) => !animation.cancelled));
  assert.equal(env.listenerCount(), listeners, 'sigue escuchando input, scroll y resize reales');

  allAnimations(nodes).forEach((animation) => animation.finish());
  await flush();
  assert.deepEqual(ends, ['complete']);
  assert.ok(allAnimations(nodes).every((animation) => animation.cancelled), 'vuelve al estado natural');
  assert.equal(nodes.overlay.classList.contains('is-playing'), false);
  assert.equal(env.listenerCount(), 0);
  assert.equal(env.clock.pending, 0);
});

test('un cambio real de ancho o de alto durante la intro la sigue cortando', () => {
  for (const [width, height] of [[360, 618], [412, 674], [674, 360]]) {
    const env = fakeEnvironment();
    env.win.innerWidth = 360;
    env.win.innerHeight = 674;
    const nodes = fakeIntroNodes();
    const ends = [];
    playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd: (reason) => ends.push(reason) });
    env.emit('win', 'resize');
    env.win.innerWidth = width;
    env.win.innerHeight = height;
    env.emit('win', 'resize');
    assert.deepEqual(ends, ['resize'], `${width}×${height}`);
    assert.ok(allAnimations(nodes).every((animation) => animation.cancelled), `${width}×${height}`);
    assert.equal(nodes.overlay.classList.contains('is-playing'), false);
    assert.equal(env.listenerCount(), 0);
    assert.equal(env.clock.pending, 0);
  }
});

test('la intro termina sola al completarse y, si no, por el timeout de seguridad', async () => {
  const env = fakeEnvironment();
  const nodes = fakeIntroNodes();
  const ends = [];
  playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd: (reason) => ends.push(reason) });
  allAnimations(nodes).forEach((animation) => animation.finish());
  await flush();
  assert.deepEqual(ends, ['complete']);
  assert.ok(allAnimations(nodes).every((animation) => animation.cancelled), 'vuelve al estado natural');

  const stalled = fakeEnvironment();
  const stalledEnds = [];
  playImpactFrameIntro({ nodes: fakeIntroNodes(), win: stalled.win, doc: stalled.doc, onEnd: (reason) => stalledEnds.push(reason) });
  stalled.clock.advance(INTRO_SAFETY_TIMEOUT_MS - 1);
  assert.deepEqual(stalledEnds, []);
  stalled.clock.advance(1);
  assert.deepEqual(stalledEnds, ['timeout']);
  assert.ok(INTRO_SAFETY_TIMEOUT_MS > INTRO_DURATION_MS);
});

test('falla segura: sin soporte, con movimiento reducido, sin foto lista o si animate falla', () => {
  const cases = [
    [fakeEnvironment({ supportsAnimate: false }), fakeIntroNodes()],
    [fakeEnvironment({ reducedMotion: true }), fakeIntroNodes()],
    [fakeEnvironment({ hidden: true }), fakeIntroNodes()],
    [fakeEnvironment(), fakeIntroNodes({ imageReady: false })]
  ];
  for (const [env, nodes] of cases) {
    assert.equal(playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd() {} }), null);
    assert.equal(allAnimations(nodes).length, 0);
    assert.equal(nodes.overlay.classList.contains('is-playing'), false);
  }

  const env = fakeEnvironment();
  const nodes = fakeIntroNodes();
  nodes.heroRunway.animateError = new Error('boom');
  const ends = [];
  assert.equal(playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd: (reason) => ends.push(reason) }), null);
  assert.ok(allAnimations(nodes).every((animation) => animation.cancelled), 'no deja la portada oculta');
  assert.equal(nodes.overlay.classList.contains('is-playing'), false);
  assert.equal(env.listenerCount(), 0);
  assert.deepEqual(ends, []);
});

// Destello del catálogo antes de la intro (pedido posterior): un telón negro,
// el mismo negro del primer cuadro de la intro, tapa el catálogo (que carga
// debajo) desde el primer render y durante la entrada 0→1 de la capa; cede
// sobre la misma línea de tiempo de 2100 ms y nunca vuelve.
const withCover = (options) => ({ ...fakeIntroNodes(options), cover: fakeElement('cover', { hidden: false }) });

test('telón: cubre durante la entrada de la capa y cede justo cuando ésta llega a opacidad plena, sin cambiar la capa', () => {
  const env = fakeEnvironment();
  const nodes = withCover();
  const stop = playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd() {} });
  const [overlay] = nodes.overlay.animations;
  assert.deepEqual(
    overlay.keyframes,
    [{ offset: 0, opacity: 0 }, { offset: 0.04, opacity: 1 }, { offset: 1, opacity: 1 }],
    'la entrada de la capa no cambia'
  );
  assert.equal(nodes.cover.animations.length, 1);
  const [cover] = nodes.cover.animations;
  assert.deepEqual(cover.options, { duration: INTRO_DURATION_MS, fill: 'both' }, 'misma línea de tiempo, sin espera propia');
  const full = overlay.keyframes.find((keyframe) => keyframe.opacity === 1).offset;
  assert.deepEqual(cover.keyframes, [
    { offset: 0, opacity: 1 },
    { offset: full, opacity: 1 },
    { offset: full, opacity: 0 },
    { offset: 1, opacity: 0 }
  ]);
  assert.equal(nodes.cover.hidden, false, 'mientras corre, el telón sigue debajo de la capa');
  stop('cancel');
});

test('telón: se suelta en el mismo instante en que termina la intro, por cualquier motivo', async () => {
  const endings = {
    skip: (env) => env.emit('doc', 'keydown', { key: 'Escape' }),
    input: (env) => env.emit('doc', 'pointerdown'),
    resize: (env) => {
      env.win.innerWidth += 10;
      env.emit('win', 'resize');
    },
    timeout: (env) => env.clock.advance(INTRO_SAFETY_TIMEOUT_MS),
    unmount: (env, stop) => stop('unmount'),
    complete: async (env, stop, nodes) => {
      allAnimations(nodes).forEach((animation) => animation.finish());
      await flush();
    }
  };
  for (const [reason, end] of Object.entries(endings)) {
    const env = fakeEnvironment();
    const nodes = withCover();
    let seen = null;
    const stop = playImpactFrameIntro({
      nodes,
      win: env.win,
      doc: env.doc,
      onEnd: (value) => {
        seen = { value, hidden: nodes.cover.hidden, cancelled: nodes.cover.animations.every((a) => a.cancelled) };
      }
    });
    await end(env, stop, nodes);
    assert.deepEqual(seen, { value: reason, hidden: true, cancelled: true }, reason);
    assert.equal(env.listenerCount(), 0, reason);
  }
});

test('telón: si la intro no puede reproducirse, se suelta y queda el catálogo', () => {
  const cases = [
    ['unsupported', fakeEnvironment({ supportsAnimate: false }), withCover()],
    ['reduced-motion', fakeEnvironment({ reducedMotion: true }), withCover()],
    ['hidden', fakeEnvironment({ hidden: true }), withCover()],
    ['image', fakeEnvironment(), withCover({ imageReady: false })],
    ['animate', fakeEnvironment(), withCover()]
  ];
  cases[4][2].heroRunway.animateError = new Error('boom');
  for (const [label, env, nodes] of cases) {
    assert.equal(playImpactFrameIntro({ nodes, win: env.win, doc: env.doc, onEnd() {} }), null, label);
    assert.equal(nodes.cover.hidden, true, label);
    assert.equal(nodes.overlay.classList.contains('is-playing'), false, label);
    assert.equal(env.listenerCount(), 0, label);
  }
});

test('telón en el primer render: ImpactFrameIntro lo pinta sólo si la intro es elegible, fijo, negro, debajo de la capa y sin bloquear', async () => {
  const intro = (await readFile(path.join(repoRoot, 'src/components/layout/ImpactFrameIntro.jsx'), 'utf8')).replace(/\r\n/g, '\n');
  const css = await readFile(path.join(repoRoot, 'src/styles/hero.css'), 'utf8');
  assert.match(intro, /const \[covered\] = useState\(\(\) => getIntroBlocker\(readIntroEnvironment\(\)\) === null\);/);
  assert.match(intro, /<div className="impact-intro-cover" ref=\{coverRef\} aria-hidden="true" hidden=\{!covered\} \/>/);
  assert.ok(
    intro.indexOf('className="impact-intro-cover"') < intro.indexOf('className="impact-intro"'),
    'el telón queda debajo de la capa (mismo z-index, antes en el DOM)'
  );
  assert.match(intro, /collectIntroNodes\(overlayRef\.current, heroRef\.current, coverRef\.current\)/);
  const rule = css.match(/\.impact-intro-cover\{([^}]*)\}/)?.[1] ?? '';
  for (const declaration of ['position:fixed', 'inset:0', 'z-index:100', 'background:var(--b)', 'pointer-events:none']) {
    assert.ok(rule.includes(declaration), declaration);
  }
  assert.doesNotMatch(rule, /display|opacity|transition|animation/, 'visible desde el primer pintado, sin rampa propia');
  assert.match(css, /\.impact-intro-cover\[hidden\]\{display:none\}/);
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced, /\.impact-intro-cover[\s\S]*display:\s*none\s*!important/);
});

test('telón: ImpactFrameIntro lo suelta al declinar el arranque y si play no arranca o lanza, liberando también la portada', async () => {
  const intro = (await readFile(path.join(repoRoot, 'src/components/layout/ImpactFrameIntro.jsx'), 'utf8')).replace(/\r\n/g, '\n');
  const boot = intro.slice(intro.indexOf('bootImpactFrameIntro({'));
  assert.match(boot, /onDecline: \(\) => \{\s*releaseIntroCover\(coverRef\.current\);\s*onActiveChange\(false\);\s*\}/);
  const play = intro.slice(intro.indexOf('const play = useCallback'), intro.indexOf('useEffect('));
  assert.match(play, /try \{[\s\S]*playImpactFrameIntro\([\s\S]*\} catch \{/, 'un play que lanza no deja el telón');
  assert.match(
    play,
    /\} else \{\s*releaseIntroCover\(coverRef\.current\);\s*onActiveChange\(false\);\s*\}/,
    'play nulo: telón suelto y la portada deja de esperar la intro'
  );
});

test('boot: arranca una vez tras el primer pintado con la foto lista', async () => {
  const env = fakeEnvironment();
  const nodes = fakeIntroNodes();
  let starts = 0;
  bootImpactFrameIntro({ img: nodes.heroImg, hash: '', win: env.win, doc: env.doc, start: () => { starts += 1; } });
  await flush();
  assert.equal(starts, 0, 'no arranca antes del primer pintado');
  env.clock.frame();
  await flush();
  assert.equal(starts, 0);
  env.clock.frame();
  await flush();
  assert.equal(starts, 1);
  env.clock.advance(INTRO_START_CUTOFF_MS * 2);
  assert.equal(starts, 1);
  assert.equal(env.listenerCount(), 0);
});

// El telón tapa el catálogo desde el primer render: esperar su FCP sería un
// bloqueo (o un destello) y ya no protege nada. Sigue el doble rAF.
test('boot: no espera el first-contentful-paint; arranca tras el doble rAF con la foto lista', async () => {
  const env = fakeEnvironment();
  let observers = 0;
  env.win.PerformanceObserver = class {
    static supportedEntryTypes = ['paint'];
    constructor() {
      observers += 1;
    }
    observe() {}
    disconnect() {}
  };
  let starts = 0;
  bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '', win: env.win, doc: env.doc, start: () => { starts += 1; } });
  env.clock.frame();
  await flush();
  assert.equal(starts, 0, 'sigue esperando el doble rAF');
  env.clock.frame();
  await flush();
  assert.equal(starts, 1, 'sin FCP reportado igual arranca');
  assert.equal(observers, 0);
  assert.equal(env.listenerCount(), 0);
  assert.equal(env.clock.pending, 0);
});

test('boot: deep link, movimiento reducido o pestaña oculta aterrizan en el contenido', async () => {
  for (const options of [{ hash: '#categoria-pelotas' }, { reducedMotion: true }, { hidden: true }, { supportsAnimate: false }]) {
    const env = fakeEnvironment(options);
    let starts = 0;
    bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: options.hash ?? '', win: env.win, doc: env.doc, start: () => { starts += 1; } });
    env.clock.frame();
    env.clock.frame();
    await flush();
    assert.equal(starts, 0, JSON.stringify(options));
    assert.equal(env.listenerCount(), 0);
  }
});

test('boot: un input del usuario antes de arrancar la cancela', async () => {
  const env = fakeEnvironment();
  let starts = 0;
  bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '', win: env.win, doc: env.doc, start: () => { starts += 1; } });
  env.emit('win', 'pointerdown');
  env.clock.frame();
  env.clock.frame();
  await flush();
  assert.equal(starts, 0);
  assert.equal(env.listenerCount(), 0);
});

test('boot: si la foto no está lista antes del corte, no hay intro aunque cargue después', async () => {
  const env = fakeEnvironment();
  const nodes = fakeIntroNodes({ imageReady: false });
  let starts = 0;
  bootImpactFrameIntro({ img: nodes.heroImg, hash: '', win: env.win, doc: env.doc, start: () => { starts += 1; } });
  env.clock.frame();
  env.clock.frame();
  env.clock.advance(INTRO_START_CUTOFF_MS);
  Object.assign(nodes.heroImg, { complete: true, naturalWidth: 1600 });
  nodes.heroImg.loadListener?.();
  await flush();
  assert.equal(starts, 0);

  const onTime = fakeEnvironment();
  const late = fakeIntroNodes({ imageReady: false });
  let onTimeStarts = 0;
  bootImpactFrameIntro({ img: late.heroImg, hash: '', win: onTime.win, doc: onTime.doc, start: () => { onTimeStarts += 1; } });
  onTime.clock.frame();
  onTime.clock.frame();
  onTime.clock.advance(INTRO_START_CUTOFF_MS - 200);
  Object.assign(late.heroImg, { complete: true, naturalWidth: 1600 });
  late.heroImg.loadListener();
  await flush();
  assert.equal(onTimeStarts, 1);
});

test('boot: avisa una sola vez cuando decide no reproducir; no avisa si arranca o si se cancela desde fuera', async () => {
  const outcomes = [];
  const blocked = fakeEnvironment({ hash: '#categoria-pelotas' });
  bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '#categoria-pelotas', win: blocked.win, doc: blocked.doc, start() {}, onDecline: () => outcomes.push('blocked') });

  const late = fakeEnvironment();
  bootImpactFrameIntro({ img: fakeIntroNodes({ imageReady: false }).heroImg, hash: '', win: late.win, doc: late.doc, start() {}, onDecline: () => outcomes.push('cutoff') });
  late.clock.advance(INTRO_START_CUTOFF_MS);
  late.clock.advance(INTRO_START_CUTOFF_MS);

  const input = fakeEnvironment();
  bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '', win: input.win, doc: input.doc, start() {}, onDecline: () => outcomes.push('input') });
  input.emit('win', 'keydown');

  const scrolled = fakeEnvironment();
  bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '', win: scrolled.win, doc: scrolled.doc, start() {}, onDecline: () => outcomes.push('scrolled') });
  scrolled.win.scrollY = 300;
  scrolled.clock.frame();
  scrolled.clock.frame();
  await flush();

  const started = fakeEnvironment();
  bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '', win: started.win, doc: started.doc, start() {}, onDecline: () => outcomes.push('started') });
  started.clock.frame();
  started.clock.frame();
  await flush();

  const external = fakeEnvironment();
  const cancel = bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '', win: external.win, doc: external.doc, start() {}, onDecline: () => outcomes.push('external') });
  cancel();

  assert.deepEqual(outcomes, ['blocked', 'cutoff', 'input', 'scrolled']);
});

test('boot: el scroll del usuario antes de arrancar deja el contenido como está', async () => {
  const env = fakeEnvironment();
  let starts = 0;
  bootImpactFrameIntro({ img: fakeIntroNodes().heroImg, hash: '', win: env.win, doc: env.doc, start: () => { starts += 1; } });
  env.win.scrollY = 300;
  env.clock.frame();
  env.clock.frame();
  await flush();
  assert.equal(starts, 0);
});

// --------------------------------------------------------- integración

test('Hero integra la portada real: section #inicio, navegación T6 y sin HTML crudo', async () => {
  const source = await readFile(path.join(repoRoot, 'src/components/layout/Hero.jsx'), 'utf8');
  assert.match(source, /<section className="hero" id="inicio"[\s>]/);
  assert.match(source, /scrollToHashTarget\(/);
  assert.match(source, /<ImpactFrameIntro/);
  assert.match(source, /aria-roledescription="carrusel"/);
  assert.match(source, /aria-live="polite"/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML|data:image|https?:\/\//);
  assert.doesNotMatch(source, /['"]smooth['"]/);
});

test('Hero: plazo absoluto de 6 s del arranque automático en el controlador del video y ahorro de datos del navegador, con su listener soltado al desmontar', async () => {
  const hero = (await readFile(path.join(repoRoot, 'src/components/layout/Hero.jsx'), 'utf8')).replace(/\r\n/g, '\n');
  assert.match(hero, /HERO_VIDEO_AUTOSTART_MS,/, 'importa el plazo de heroSlides.js');
  assert.doesNotMatch(hero, /scheduleAutoplay\(HERO_VIDEO_AUTOSTART_MS/, 'un único plazo: el del controlador, no un segundo temporizador');
  const effect = hero.slice(hero.indexOf('useLayoutEffect(() => {'), hero.indexOf('useEffect(() => {\n    const section'));
  assert.match(effect, /autoStartMs: videoPlan\.autoPending \? HERO_VIDEO_AUTOSTART_MS : null/, 'plazo sólo para un montaje automático');
  assert.match(effect, /onExpired: \(\) => dispatch\(\{ type: 'video-timeout', session \}\)/, 'vencido: el mismo cierre que suelta el montaje');
  assert.match(effect, /inlineControlRef\.current = control;/);
  assert.match(effect, /inlineControlRef\.current = null;\s*control\(\);/);
  const play = hero.slice(hero.indexOf('const playInline'), hero.indexOf('const toggleSound'));
  assert.ok(
    play.indexOf('inlineControlRef.current?.cancelAutoStart()') !== -1 &&
      play.indexOf('inlineControlRef.current?.cancelAutoStart()') < play.indexOf("dispatch({ type: 'video-request' })"),
    'el toque cancela el plazo dentro del gesto, antes del pedido'
  );
  assert.match(hero, /saveData: readSaveData\(\)/, 'estado inicial del ahorro de datos');
  assert.match(hero, /navigator\.connection\?\.saveData === true/);
  assert.match(hero, /connection\?\.addEventListener\?\.\('change', onConnection\)/);
  assert.match(hero, /connection\?\.removeEventListener\?\.\('change', onConnection\)/);
  assert.match(hero, /dispatch\(\{ type: 'save-data', value: readSaveData\(\) \}\)/);
});

test('portada S2: sin pausa global, sin anuncio de pausa ni hover; sin «Repetir intro»; la intro conserva Saltar/Escape', async () => {
  const hero = await readFile(path.join(repoRoot, 'src/components/layout/Hero.jsx'), 'utf8');
  const slides = await readFile(path.join(repoRoot, 'src/components/layout/heroSlides.js'), 'utf8');
  const intro = await readFile(path.join(repoRoot, 'src/components/layout/ImpactFrameIntro.jsx'), 'utf8');
  const introModule = await readFile(path.join(repoRoot, 'src/components/layout/heroIntro.js'), 'utf8');
  const css = await readFile(path.join(repoRoot, 'src/styles/hero.css'), 'utf8');
  const responsive = await readFile(path.join(repoRoot, 'src/styles/responsive.css'), 'utf8');
  assert.doesNotMatch(hero, /hero-toggle|type: 'pause'|type: 'play'/);
  assert.doesNotMatch(
    `${hero}\n${slides}`,
    /hero-motion|motionToggleRef|stop-motion|resume-motion|focus-enter|isMotionRunning|Pausar el movimiento|Reanudar el movimiento|Movimiento automático (detenido|reanudado)/,
    'no queda la pausa global ni su anuncio'
  );
  assert.doesNotMatch(hero, /onPointerEnter|onPointerLeave|type: 'hover'/, 'el hover no detiene nada');
  const controls = hero.slice(hero.indexOf('className="hero-controls"'), hero.indexOf('className="hero-cta"'));
  assert.equal((controls.match(/<button/g) || []).length, 2, 'sólo las flechas junto al contador');
  assert.doesNotMatch(`${css}\n${responsive}`, /hero-motion/);
  assert.doesNotMatch(responsive, /\.hero-controls button\{width:36px\}/, 'sin la pausa, las flechas conservan 44 px');
  assert.doesNotMatch(hero, /Repetir intro|data-intro-replay|hero-replay|replayRequest|handleReplay/);
  assert.doesNotMatch(hero, /hero-racket|resolveProductImageSources/);
  assert.doesNotMatch(`${intro}\n${introModule}`, /replay/i);
  assert.doesNotMatch(`${css}\n${responsive}`, /hero-replay|hero-toggle|hero-racket|hero-note/);
  assert.match(intro, /Saltar intro/);
  assert.match(intro, /data-intro-skip=""/);
  assert.doesNotMatch(hero, /\.focus\(/, 'la portada nunca mueve el foco');
});

test('portada: flechas con nombre y una nota que describe el avance continuo; swipe como acción del usuario', async () => {
  const hero = await readFile(path.join(repoRoot, 'src/components/layout/Hero.jsx'), 'utf8');
  for (const label of ['Escena anterior', 'Escena siguiente']) {
    assert.match(hero, new RegExp(`aria-label="${label}"\\s+aria-describedby="hero-autoplay-note"`), label);
  }
  assert.match(
    hero,
    /id="hero-autoplay-note"[^>]*>\s*Las escenas avanzan solas cada 3 segundos; mientras se reproduce un video, su escena espera a que termine\. Los videos arrancan sin sonido; «Activar sonido» lo enciende sólo para ese video\.\s*</
  );
  assert.doesNotMatch(hero, /detiene el avance/);
  assert.match(hero, /dispatch\(\{ type: dx < 0 \? 'next' : 'prev', source: 'user' \}\)/);
  assert.equal((hero.match(/source: 'user'/g) || []).length, 3, 'flecha anterior, flecha siguiente y swipe');
  assert.match(hero, /event\.target\.closest\('a, button, video'\)/, 'tocar los controles del video no es un swipe');
});

test('portada: cada escena tiene su propia acción (key) marcada data-scene-action; el foco de teclado se mide con :focus-visible', async () => {
  const hero = await readFile(path.join(repoRoot, 'src/components/layout/Hero.jsx'), 'utf8');
  const band = hero.slice(hero.indexOf('let sceneAction = null'), hero.indexOf('return (', hero.indexOf('let sceneAction = null')));
  assert.equal((band.match(/key=\{activeSlide\.id\}/g) || []).length, 2, 'enlace y botón de Speed, uno por escena');
  assert.equal((band.match(/data-scene-action=""/g) || []).length, 2);
  const focus = hero.slice(hero.indexOf('const handleFocus'), hero.indexOf('const handlePointerDown'));
  assert.match(focus, /closest\('\[data-scene-action\]'\)/);
  assert.match(focus, /matches\(':focus-visible'\)/);
  assert.match(focus, /type: 'action-focus'/);
  assert.match(hero, /onBlur=\{handleBlur\}/);
});

test('portada T11: foto y banda editorial en zonas separadas, con alto reservado en mobile', async () => {
  const hero = await readFile(path.join(repoRoot, 'src/components/layout/Hero.jsx'), 'utf8');
  const css = await readFile(path.join(repoRoot, 'src/styles/hero.css'), 'utf8');
  const responsive = await readFile(path.join(repoRoot, 'src/styles/responsive.css'), 'utf8');
  assert.doesNotMatch(hero, /hero-slide-cap|hero-shade/, 'nada se monta encima de la foto');
  assert.match(hero, /className="hero-scene"/);
  assert.match(css, /\.hero-carousel\{[^}]*display:grid/);
  const mobile = responsive.slice(responsive.indexOf('@media(max-width:768px)'));
  assert.match(mobile, /\.hero-stage\{[^}]*height:clamp\(/, 'alto de la foto reservado en mobile');
  const stage = hero.slice(hero.indexOf('className="hero-stage"'), hero.indexOf('className="hero-copy"'));
  assert.doesNotMatch(stage, /<button|<a /, 'nada interactivo sobre la foto: el único control vive en el hueco del video');
  assert.match(stage, /<PromoInlineVideo/);
});

test('el CSS oculta la intro con movimiento reducido y no usa transiciones de layout en la portada', async () => {
  const css = await readFile(path.join(repoRoot, 'src/styles/hero.css'), 'utf8');
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced, /\.impact-intro[\s\S]*display:\s*none\s*!important/);
  const transitions = [...css.matchAll(/transition:([^;]+);/g)].map((match) => match[1]);
  assert.ok(transitions.length > 0);
  for (const value of transitions) {
    assert.doesNotMatch(value, /\b(width|height|top|left|right|bottom|margin|padding)\b/, value);
  }
  assert.doesNotMatch(css, /data:image|url\(\s*['"]?https?:/);
});

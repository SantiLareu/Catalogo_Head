// head-2027-pop T2 (S5, S7–S9, S14–S22): reproductor modal reutilizable para
// los videos promocionales y ciclo de vida del video de Speed en la portada.
// head-2027-pop-refinement T1 (S3, S7, S8): Coello y Balls se reproducen en la
// escena, junto a su póster, con el mismo controlador que Speed (con sonido,
// pausa y vigilancia de arranque). Pedido posterior: todos arrancan solos y
// silenciados; el sonido sólo cambia el `muted` del mismo elemento. Los
// controladores de heroPromoMedia.js se
// prueban con un <video> falso; el componente y su integración, por su
// contrato en el código fuente. head-2027-verified-pop-video T1 (S2, S3, S5):
// el video de la portada recibe sólo el Blob URL de los bytes verificados por
// verifiedMedia.js; si la verificación o la descarga fallan, queda la portada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HERO_VIDEO_STALL_MS,
  isVideoAudible,
  playVideo,
  releaseVideo,
  setVideoSound,
  startDialogVideo,
  startInlineVideo
} from '../../src/components/layout/heroPromoMedia.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const flush = () => new Promise((resolve) => setImmediate(resolve));
const read = (relativePath) => readFile(path.join(repoRoot, relativePath), 'utf8');

// <video> mínimo: atributos, listeners y un play() que se resuelve o rechaza
// cuando la prueba lo decide.
function fakeVideo() {
  const attributes = new Map();
  const listeners = new Map();
  const log = [];
  let pending = null;
  const video = {
    log,
    muted: false,
    defaultMuted: false,
    volume: 1,
    playsInline: false,
    paused: true,
    ended: false,
    setAttribute(name, value) {
      attributes.set(name, String(value));
      if (name === 'src') log.push(`src:${value}`);
    },
    removeAttribute(name) {
      attributes.delete(name);
      log.push(`remove:${name}`);
    },
    hasAttribute: (name) => attributes.has(name),
    getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
    get src() {
      return attributes.get('src') ?? '';
    },
    set src(value) {
      video.setAttribute('src', value);
    },
    load() {
      log.push('load');
    },
    pause() {
      video.paused = true;
      log.push('pause');
    },
    play() {
      log.push(`play:muted=${video.muted}`);
      return new Promise((resolve, reject) => {
        pending = {
          resolve: () => {
            video.paused = false;
            resolve();
          },
          reject: () => reject(new DOMException('blocked', 'NotAllowedError'))
        };
      });
    },
    get pending() {
      return pending;
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(type) {
      [...(listeners.get(type) || [])].forEach((listener) => listener({ type }));
    },
    get listenerCount() {
      return [...listeners.values()].reduce((sum, set) => sum + set.size, 0);
    }
  };
  return video;
}

// Fuente verificada falsa (contrato de verifiedMedia.js): `verified` entrega
// el Blob URL al instante; `manualSource` deja que la prueba decida el
// resultado y registra cada pedido, su progreso y su liberación.
function verified(src) {
  return { ready: Promise.resolve({ status: 'verified', url: `blob:${src}` }), release() {} };
}

function manualSource() {
  const leases = [];
  const acquire = (src, { onProgress } = {}) => {
    let settle;
    const lease = {
      src,
      onProgress,
      released: 0,
      ready: new Promise((resolve) => {
        settle = resolve;
      }),
      release() {
        lease.released += 1;
      },
      verify: (url = `blob:${src}`) => settle({ status: 'verified', url }),
      fail: (status) => settle({ status })
    };
    leases.push(lease);
    return lease;
  };
  return { acquire, leases };
}

// Arranca con la fuente ya verificada y espera a que se asigne.
async function startVerified(video, options) {
  const release = startInlineVideo(video, { acquire: verified, ...options });
  await flush();
  return release;
}

// ------------------------------------------------------- video en portada

test('startInlineVideo: silencia antes de asignar la fuente verificada, playsinline y reproduce', async () => {
  const video = fakeVideo();
  const events = [];
  startInlineVideo(video, {
    src: '/assets/speed.mp4',
    acquire: verified,
    onPlaying: () => events.push('playing'),
    onBlocked: () => events.push('blocked'),
    onEnded: () => events.push('ended'),
    timers: fakeTimers()
  });
  assert.equal(video.muted, true);
  assert.equal(video.defaultMuted, true);
  assert.equal(video.playsInline, true);
  assert.equal(video.getAttribute('playsinline'), '');
  assert.deepEqual(video.log, [], 'nada se asigna antes de verificar');
  await flush();
  assert.deepEqual(video.log, ['src:blob:/assets/speed.mp4', 'play:muted=true'], 'muted antes de src y de play()');
  video.pending.resolve();
  await flush();
  video.emit('playing');
  video.emit('ended');
  assert.deepEqual(events, ['playing', 'ended'], 'avisa recién con el evento real, no al resolver play()');
});

test('startInlineVideo: un rechazo de play() es bloqueo; un fallo del archivo es error', async () => {
  const video = fakeVideo();
  const events = [];
  await startVerified(video, { src: '/s.mp4', onBlocked: () => events.push('blocked'), onError: () => events.push('error'), timers: fakeTimers() });
  video.pending.reject();
  await flush();
  assert.deepEqual(events, ['blocked'], 'política del navegador: queda el mismo elemento para reproducir');
  video.emit('error');
  assert.deepEqual(events, ['blocked', 'error']);

  const broken = fakeVideo();
  const brokenEvents = [];
  await startVerified(broken, { src: '/s.mp4', onBlocked: () => brokenEvents.push('blocked'), onError: () => brokenEvents.push('error'), timers: fakeTimers() });
  broken.error = { code: 4 };
  broken.emit('error');
  broken.pending.reject();
  await flush();
  assert.deepEqual(brokenEvents, ['error', 'error'], 'el rechazo por un archivo fallido no se toma como bloqueo');
});

test('startInlineVideo: liberar pausa, quita la fuente, corta la descarga y suelta los listeners', async () => {
  const video = fakeVideo();
  const release = await startVerified(video, { src: '/s.mp4', onEnded() {}, timers: fakeTimers() });
  assert.ok(video.listenerCount >= 3);
  video.log.length = 0;
  release();
  assert.deepEqual(video.log, ['pause', 'remove:src', 'load'], 'load() sin src libera decodificador y red');
  assert.equal(video.hasAttribute('src'), false);
  assert.equal(video.listenerCount, 0);
});

test('startInlineVideo: tras liberar, un play() rechazado o eventos tardíos no avisan a la escena nueva', async () => {
  const video = fakeVideo();
  const events = [];
  const release = await startVerified(video, {
    src: '/s.mp4',
    onPlaying: () => events.push('playing'),
    onBlocked: () => events.push('blocked'),
    onEnded: () => events.push('ended'),
    timers: fakeTimers()
  });
  const late = video.pending;
  release();
  late.reject(); // AbortError del load() de la liberación
  await flush();
  video.emit('ended');
  video.emit('playing');
  assert.deepEqual(events, []);
});

test('startInlineVideo y startDialogVideo sin elemento o sin fuente no hacen nada', () => {
  for (const start of [startInlineVideo, startDialogVideo]) {
    assert.equal(typeof start(null, { src: '/s.mp4' }), 'function');
    const video = fakeVideo();
    start(video, {})();
    assert.deepEqual(video.log, [], 'sin fuente no toca el elemento');
  }
  const source = manualSource();
  startInlineVideo(null, { src: '/s.mp4', acquire: source.acquire }).cancelAutoStart();
  startInlineVideo(fakeVideo(), { acquire: source.acquire }).cancelAutoStart();
  assert.deepEqual(source.leases, [], 'sin elemento o sin fuente no se pide nada');
});

test('startInlineVideo: nunca asigna la URL del MP4; pide la fuente verificada y usa sólo su Blob URL', async () => {
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  startInlineVideo(video, { src: '/assets/coello.mp4', acquire: source.acquire, onPlaying: () => events.push('playing'), timers: fakeTimers() });
  assert.deepEqual(source.leases.map((lease) => lease.src), ['/assets/coello.mp4']);
  await flush();
  assert.deepEqual(video.log, [], 'mientras verifica: sin src ni play()');
  assert.equal(video.hasAttribute('src'), false);
  source.leases[0].verify('blob:https://catalog.example/1');
  await flush();
  assert.deepEqual(video.log, ['src:blob:https://catalog.example/1', 'play:muted=true']);
  assert.equal(video.log.some((entry) => entry.includes('.mp4')), false, 'ninguna solicitud cruda del MP4');
  video.emit('playing');
  assert.deepEqual(events, ['playing']);
});

for (const status of ['invalid', 'error', 'unavailable']) {
  test(`startInlineVideo: verificación ${status} avisa error, deja la portada (sin src ni play) y libera la fuente`, async () => {
    const timers = fakeTimers();
    const video = fakeVideo();
    const source = manualSource();
    const events = [];
    const release = startInlineVideo(video, {
      src: '/assets/balls.mp4',
      acquire: source.acquire,
      onError: () => events.push('error'),
      onBlocked: () => events.push('blocked'),
      onStalled: () => events.push('stalled'),
      timers
    });
    source.leases[0].fail(status);
    await flush();
    assert.deepEqual(events, ['error'], 'Hero desmonta el video y vuelve a ofrecer reproducir');
    assert.deepEqual(video.log, [], 'sin URL cruda de respaldo');
    assert.equal(timers.pending, 0, 'sin vigilancia colgada');
    timers.advance(60_000);
    assert.deepEqual(events, ['error']);
    release();
    assert.equal(source.leases[0].released, 1);
    assert.equal(video.hasAttribute('src'), false);
  });
}

test('startInlineVideo: liberar antes de verificar suelta la fuente y descarta el Blob URL tardío', async () => {
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  const release = startInlineVideo(video, {
    src: '/assets/speed.mp4',
    acquire: source.acquire,
    onError: () => events.push('error'),
    onPlaying: () => events.push('playing'),
    timers: fakeTimers()
  });
  release();
  assert.equal(source.leases[0].released, 1, 'cancela la descarga en curso');
  assert.deepEqual(video.log, ['pause', 'remove:src', 'load']);
  source.leases[0].verify();
  await flush();
  assert.deepEqual(video.log, ['pause', 'remove:src', 'load'], 'el elemento liberado no recibe la fuente');
  assert.deepEqual(events, []);
  release();
  assert.equal(source.leases[0].released, 1, 'liberar es idempotente');
});

test('startInlineVideo: al liberar quita el Blob URL del elemento antes de soltar la fuente', async () => {
  const video = fakeVideo();
  const order = [];
  const acquire = (src) => ({
    ready: Promise.resolve({ status: 'verified', url: `blob:${src}` }),
    release: () => order.push(`revoke:hasSrc=${video.hasAttribute('src')}`)
  });
  const release = startInlineVideo(video, { src: '/s.mp4', acquire, timers: fakeTimers() });
  await flush();
  release();
  assert.deepEqual(order, ['revoke:hasSrc=false']);
});

test('startInlineVideo: mientras llegan datos de la descarga verificada, el arranque lento no se corta', async () => {
  const timers = fakeTimers();
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  startInlineVideo(video, { src: '/s.mp4', acquire: source.acquire, onStalled: () => events.push('stalled'), timers });
  const [lease] = source.leases;
  assert.equal(typeof lease.onProgress, 'function');
  timers.advance(HERO_VIDEO_STALL_MS - 1);
  lease.onProgress();
  timers.advance(HERO_VIDEO_STALL_MS - 1);
  assert.deepEqual(events, []);
  timers.advance(1);
  assert.deepEqual(events, ['stalled'], 'una descarga colgada no retiene la escena');
  lease.onProgress();
  timers.advance(60_000);
  assert.deepEqual(events, ['stalled'], 'el progreso no rearma una vigilancia ya vencida');
});

test('startInlineVideo: sin manifiesto configurado falla cerrado, sin URL cruda ni modo permisivo', async () => {
  const video = fakeVideo();
  const events = [];
  startInlineVideo(video, { src: 'https://catalog.example/assets/speed.mp4', onError: () => events.push('error'), timers: fakeTimers() });
  for (let attempt = 0; attempt < 20 && events.length === 0; attempt += 1) await flush();
  assert.deepEqual(events, ['error']);
  assert.deepEqual(video.log, []);
});

test('playVideo tolera play() sin promesa o que lanza', async () => {
  await playVideo({ play: () => undefined });
  await assert.rejects(playVideo({ play: () => { throw new Error('x'); } }));
});

test('releaseVideo es idempotente y acepta null', () => {
  releaseVideo(null);
  const video = fakeVideo();
  releaseVideo(video);
  releaseVideo(video);
  assert.deepEqual(video.log, ['pause', 'remove:src', 'load', 'pause', 'remove:src', 'load']);
});

// Temporizadores falsos para la vigilancia de arranque.
function fakeTimers() {
  let now = 0;
  let seq = 0;
  const timers = new Map();
  return {
    setTimeout(callback, delay) {
      seq += 1;
      timers.set(seq, { callback, at: now + delay });
      return seq;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].callback();
      }
      now = end;
    },
    // Reloj monótono del mismo tiempo falso (performance.now()).
    now: () => now,
    get pending() {
      return timers.size;
    }
  };
}

// --------------------------------------- arranque automático (plazo 6 s)
// Un único plazo absoluto y monótono por intento automático: se comprueba
// antes de asignar el Blob URL verificado (y de play()) y ante un `playing`
// tardío, no sólo cuando corre el temporizador (que el navegador puede
// demorar). El temporizador y la comprobación terminan en el mismo cierre.

const hasSrcOrPlay = (video) => video.log.some((entry) => entry.startsWith('src:') || entry.startsWith('play'));

test('startInlineVideo automático: a 6100 ms con el temporizador de 6 s todavía en cola, el Blob verificado no se asigna ni se reproduce; suelta todo y avisa el vencimiento una vez', async () => {
  const timers = fakeTimers();
  let clock = 0;
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  const release = startInlineVideo(video, {
    src: '/assets/speed.mp4',
    acquire: source.acquire,
    autoStartMs: 6000,
    now: () => clock,
    onExpired: () => events.push('expired'),
    onPlaying: () => events.push('playing'),
    onBlocked: () => events.push('blocked'),
    onError: () => events.push('error'),
    timers
  });
  // El reloj monótono pasa el plazo, pero el callback agendado no corrió.
  clock = 6100;
  source.leases[0].verify('blob:https://catalog.example/late');
  await flush();
  assert.equal(hasSrcOrPlay(video), false, 'ni src ni play() después del plazo');
  assert.equal(video.hasAttribute('src'), false);
  assert.deepEqual(events, ['expired']);
  assert.equal(source.leases[0].released, 1, 'el Blob URL se suelta en el acto (falla cerrado)');
  assert.equal(video.listenerCount, 0, 'sin eventos tardíos');
  video.emit('playing');
  timers.advance(60_000);
  assert.deepEqual(events, ['expired'], 'el temporizador demorado no vuelve a avisar');
  assert.equal(timers.pending, 0);
  release();
  assert.equal(source.leases[0].released, 1, 'liberar después es idempotente');
  assert.equal(hasSrcOrPlay(video), false);
});

test('startInlineVideo automático: un `playing` que llega después del plazo (temporizador en cola) no cuenta como arranque: se suelta el video', async () => {
  const timers = fakeTimers();
  let clock = 0;
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  startInlineVideo(video, {
    src: '/assets/balls.mp4',
    acquire: source.acquire,
    autoStartMs: 6000,
    now: () => clock,
    onExpired: () => events.push('expired'),
    onPlaying: () => events.push('playing'),
    timers
  });
  clock = 5990;
  source.leases[0].verify();
  await flush();
  assert.deepEqual(video.log, ['src:blob:/assets/balls.mp4', 'play:muted=true'], 'antes del plazo asigna y reproduce');
  clock = 6050;
  video.emit('playing');
  assert.deepEqual(events, ['expired'], 'no avisa playing: el arranque llegó tarde');
  assert.deepEqual(video.log.slice(2), ['pause', 'remove:src', 'load'], 'se detiene y se quita la fuente');
  assert.equal(source.leases[0].released, 1);
  timers.advance(60_000);
  assert.deepEqual(events, ['expired']);
});

test('startInlineVideo automático: el temporizador vence a los 6 s aunque llegue progreso; aborta la descarga y descarta el Blob tardío', async () => {
  const timers = fakeTimers();
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  startInlineVideo(video, {
    src: '/assets/coello.mp4',
    acquire: source.acquire,
    autoStartMs: 6000,
    now: timers.now,
    onExpired: () => events.push('expired'),
    onStalled: () => events.push('stalled'),
    onError: () => events.push('error'),
    timers
  });
  const [lease] = source.leases;
  timers.advance(3000);
  lease.onProgress();
  timers.advance(2999);
  lease.onProgress();
  assert.deepEqual(events, []);
  assert.equal(lease.released, 0);
  timers.advance(1);
  assert.deepEqual(events, ['expired'], 'el progreso no extiende el plazo');
  assert.equal(lease.released, 1, 'descarga cancelada');
  lease.verify();
  await flush();
  assert.equal(hasSrcOrPlay(video), false, 'el Blob tardío no se asigna');
  timers.advance(60_000);
  assert.deepEqual(events, ['expired'], 'ni vigilancia ni plazo vuelven a avisar');
  assert.equal(timers.pending, 0);
});

test('startInlineVideo automático: tomarlo a mano cancela el plazo en el mismo montaje y la misma descarga, aunque verifique después de 6 s', async () => {
  const timers = fakeTimers();
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  const control = startInlineVideo(video, {
    src: '/assets/speed.mp4',
    acquire: source.acquire,
    autoStartMs: 6000,
    now: timers.now,
    onExpired: () => events.push('expired'),
    onPlaying: () => events.push('playing'),
    onStalled: () => events.push('stalled'),
    timers
  });
  timers.advance(4000);
  control.cancelAutoStart();
  timers.advance(3000);
  assert.deepEqual(events, [], 'sin vencimiento: rige la vigilancia manual de 8 s, rearmada con progreso');
  source.leases[0].onProgress();
  source.leases[0].verify();
  await flush();
  assert.deepEqual(video.log, ['src:blob:/assets/speed.mp4', 'play:muted=true'], 'reproduce el mismo elemento');
  assert.equal(source.leases.length, 1, 'sin una segunda descarga');
  assert.equal(source.leases[0].released, 0);
  video.emit('playing');
  timers.advance(60_000);
  assert.deepEqual(events, ['playing']);
});

test('startInlineVideo automático: arrancar, bloquearse o fallar antes del plazo lo cierra; sin plazo (pedido manual) nunca vence', async () => {
  for (const settle of ['playing', 'blocked', 'error']) {
    const timers = fakeTimers();
    const video = fakeVideo();
    const source = manualSource();
    const events = [];
    startInlineVideo(video, {
      src: '/s.mp4',
      acquire: source.acquire,
      autoStartMs: 6000,
      now: timers.now,
      onExpired: () => events.push('expired'),
      onPlaying: () => events.push('playing'),
      onBlocked: () => events.push('blocked'),
      onError: () => events.push('error'),
      timers
    });
    timers.advance(2000);
    source.leases[0].verify();
    await flush();
    if (settle === 'playing') video.emit('playing');
    if (settle === 'blocked') video.pending.reject();
    if (settle === 'error') video.emit('error');
    await flush();
    timers.advance(60_000);
    assert.deepEqual(events, [settle], settle);
    assert.equal(source.leases[0].released, 0, `${settle}: el elemento queda para la escena`);
  }

  const timers = fakeTimers();
  const video = fakeVideo();
  const source = manualSource();
  const events = [];
  startInlineVideo(video, { src: '/s.mp4', acquire: source.acquire, now: () => 60_000, onExpired: () => events.push('expired'), timers });
  source.leases[0].verify();
  await flush();
  assert.deepEqual(video.log, ['src:blob:/s.mp4', 'play:muted=true'], 'pedido manual: asigna aunque haya pasado el tiempo');
  assert.deepEqual(events, []);
});

test('startInlineVideo: Coello y Balls también arrancan silenciados, antes de la fuente; ya no hay arranque con sonido', async () => {
  const video = fakeVideo();
  const events = [];
  await startVerified(video, { src: '/coello.mp4', sound: true, onPlaying: () => events.push('playing'), timers: fakeTimers() });
  assert.equal(video.muted, true, 'el sonido es una elección posterior del usuario');
  assert.equal(video.defaultMuted, true);
  assert.equal(video.playsInline, true);
  assert.equal(video.getAttribute('playsinline'), '');
  assert.deepEqual(video.log, ['src:blob:/coello.mp4', 'play:muted=true']);
  video.pending.resolve();
  await flush();
  video.emit('playing');
  assert.deepEqual(events, ['playing']);
});

test('startInlineVideo: avisa el sonido real del elemento en cada volumechange (botón o controles nativos) y nunca tras liberar', async () => {
  const video = fakeVideo();
  const events = [];
  const release = await startVerified(video, { src: '/balls.mp4', onSoundChange: (value) => events.push(value), timers: fakeTimers() });
  video.emit('volumechange');
  video.muted = false;
  video.emit('volumechange');
  video.volume = 0;
  video.emit('volumechange');
  video.volume = 0.5;
  video.emit('volumechange');
  assert.deepEqual(events, [false, true, false, true], 'sin silencio y con volumen: suena');
  release();
  video.muted = true;
  video.emit('volumechange');
  assert.deepEqual(events, [false, true, false, true]);
  assert.equal(video.listenerCount, 0);
});

test('setVideoSound e isVideoAudible: sólo cambian el silencio del mismo elemento; sin recargar, reproducir ni tocar la fuente', async () => {
  const timers = fakeTimers();
  const video = fakeVideo();
  await startVerified(video, { src: '/balls.mp4', timers });
  video.pending.resolve();
  await flush();
  video.log.length = 0;
  assert.equal(isVideoAudible(video), false);
  setVideoSound(video, true);
  assert.deepEqual([video.muted, video.volume, isVideoAudible(video)], [false, 1, true]);
  assert.deepEqual(video.log, [], 'ni load(), ni play(), ni src');
  assert.equal(video.src, 'blob:/balls.mp4');
  assert.equal(video.paused, false, 'sigue reproduciendo');
  setVideoSound(video, false);
  assert.deepEqual([video.muted, isVideoAudible(video)], [true, false]);
  video.volume = 0;
  setVideoSound(video, true);
  assert.deepEqual([video.muted, video.volume, isVideoAudible(video)], [false, 1, true], 'con el volumen nativo en 0, activar sonido lo devuelve');
  assert.deepEqual(video.log, []);
  assert.equal(timers.pending, 1, 'la vigilancia sigue como estaba');
  setVideoSound(null, true);
  assert.equal(isVideoAudible(null), false);
});

test('startInlineVideo: avisa la pausa del usuario, pero no la pausa que acompaña al final', async () => {
  const video = fakeVideo();
  const events = [];
  await startVerified(video, {
    src: '/s.mp4',
    onPaused: () => events.push('paused'),
    onEnded: () => events.push('ended'),
    timers: fakeTimers()
  });
  video.emit('pause');
  assert.deepEqual(events, ['paused']);
  video.ended = true;
  video.emit('pause');
  video.emit('ended');
  assert.deepEqual(events, ['paused', 'ended'], 'al terminar sólo cuenta ended');
});

test('startInlineVideo: sin datos ni reproducción durante HERO_VIDEO_STALL_MS avisa que se trabó, una vez', async () => {
  assert.equal(HERO_VIDEO_STALL_MS, 8000);
  const timers = fakeTimers();
  const video = fakeVideo();
  const events = [];
  await startVerified(video, { src: '/s.mp4', onStalled: () => events.push('stalled'), timers });
  timers.advance(HERO_VIDEO_STALL_MS - 1);
  assert.deepEqual(events, []);
  video.emit('progress');
  timers.advance(HERO_VIDEO_STALL_MS - 1);
  assert.deepEqual(events, [], 'mientras llegan datos, el arranque lento no se corta');
  timers.advance(1);
  assert.deepEqual(events, ['stalled'], 'medio inalcanzable: no cuelga la rotación');
  timers.advance(60_000);
  assert.deepEqual(events, ['stalled']);
});

test('startInlineVideo: reproducir o pausar desarma la vigilancia; un trabón a mitad del video la rearma', async () => {
  const timers = fakeTimers();
  const video = fakeVideo();
  const events = [];
  const release = await startVerified(video, { src: '/s.mp4', onStalled: () => events.push('stalled'), timers });
  video.emit('playing');
  timers.advance(60_000);
  assert.deepEqual(events, [], 'reproduciendo no hay plazo');
  video.emit('waiting');
  timers.advance(HERO_VIDEO_STALL_MS);
  assert.deepEqual(events, ['stalled']);
  video.emit('playing');
  video.emit('pause');
  timers.advance(60_000);
  assert.deepEqual(events, ['stalled'], 'pausado por el usuario no se vigila');
  video.emit('play');
  assert.equal(timers.pending, 1, 'reanudar vuelve a vigilar el arranque');
  release();
  assert.equal(timers.pending, 0, 'liberar cancela la vigilancia');
  timers.advance(60_000);
  assert.deepEqual(events, ['stalled']);
});

test('startInlineVideo: un play() bloqueado desarma la vigilancia (el bloqueo ya vuelve a 3 s)', async () => {
  const timers = fakeTimers();
  const video = fakeVideo();
  const events = [];
  await startVerified(video, { src: '/s.mp4', onBlocked: () => events.push('blocked'), onStalled: () => events.push('stalled'), timers });
  video.pending.reject();
  await flush();
  timers.advance(60_000);
  assert.deepEqual(events, ['blocked']);
});

// ------------------------------------------------------ video del modal

test('startDialogVideo: pide el video recién al abrir, con sonido, y lo detiene al cerrar', async () => {
  const video = fakeVideo();
  const release = startDialogVideo(video, { src: '/coello.mp4' });
  assert.equal(video.muted, false, 'el modal es una reproducción pedida: con sonido');
  assert.deepEqual(video.log, ['src:/coello.mp4', 'play:muted=false']);
  video.pending.reject(); // si el navegador no deja, quedan los controles nativos
  await flush();
  video.log.length = 0;
  release();
  assert.deepEqual(video.log, ['pause', 'remove:src', 'load']);
});

// ------------------------------------------------ componente e integración

test('PromoVideoDialog: diálogo modal reutilizable con controles nativos, Escape, foco y scroll del proyecto', async () => {
  const source = await read('src/components/layout/PromoVideoDialog.jsx');
  assert.match(source, /createPortal\(/);
  assert.match(source, /role="dialog"/);
  assert.match(source, /aria-modal="true"/);
  assert.match(source, /aria-label=\{title\}/);
  assert.match(source, /useBodyScrollLock\(true\)/, 'inert en #root, sin scroll de fondo y sin salto de posición');
  assert.match(source, /useFocusTrap\(rootRef, true, onClose\)/, 'Escape cierra y Tab queda dentro');
  assert.match(source, /closeRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(source, /return \(\) => originRef\.current\?\.focus\(\{ preventScroll: true \}\)/, 'devuelve el foco al botón exacto');
  assert.match(source, /useLayoutEffect\(\s*\(\) => startDialogVideo\(videoRef\.current, \{ src \}\)/, 'libera el video en el mismo commit del cierre');
  const video = source.slice(source.indexOf('<video'), source.indexOf('/>', source.indexOf('<video')));
  for (const attribute of [/\bcontrols\b/, /\bplaysInline\b/, /preload="none"/, /width=\{width\}/, /height=\{height\}/, /poster=\{poster\}/, /tabIndex=\{0\}/]) {
    assert.match(video, attribute);
  }
  assert.doesNotMatch(video, /\bsrc=|autoPlay|\bmuted\b/, 'la fuente la pone el controlador; sonido y pantalla completa nativos');
  assert.doesNotMatch(video, /controlsList|disablePictureInPicture/, 'no recorta los controles nativos');
  assert.match(source, /aria-label="Cerrar video"/);
  assert.match(source, /event\.target === event\.currentTarget\) onClose\(\)/, 'clic en el fondo cierra');
  assert.doesNotMatch(source, /dangerouslySetInnerHTML|https?:\/\/|scrollIntoView|scrollTo\(|['"]smooth['"]/);
});

test('Hero: Coello y Balls ya no abren el modal; sus videos se reproducen en la escena', async () => {
  const hero = await read('src/components/layout/Hero.jsx');
  assert.doesNotMatch(hero, /PromoVideoDialog|dialogSlide|dialogTriggerRef|open-dialog|close-dialog|aria-haspopup="dialog"/);
  assert.match(hero, /import PromoInlineVideo, \{ PlayIcon, SoundToggle \} from '\.\/PromoInlineVideo\.jsx'/);
  assert.match(hero, /<PlayIcon \/>/, 'icono de reproducción compartido');
  assert.doesNotMatch(hero, /▶/, 'sin glifo que iOS pinta como emoji');
});

test('Hero: el video de Speed se monta sólo según el plan, silenciado, sin fuente en el HTML ni controles', async () => {
  const hero = await read('src/components/layout/Hero.jsx');
  const video = hero.slice(hero.indexOf('<video'), hero.indexOf('/>', hero.indexOf('<video')));
  assert.match(hero, /isInline && isActive && videoPlan\.mount \? \(\s*<video/, 'sólo en la escena de Speed activa');
  for (const attribute of [/key=\{videoPlan\.session\}/, /\bmuted\b/, /\bplaysInline\b/, /preload="metadata"/, /aria-hidden="true"/, /tabIndex=\{-1\}/]) {
    assert.match(video, attribute);
  }
  assert.doesNotMatch(video, /\bsrc=|\bcontrols\b|autoPlay|\bposter=|\bloop\b/);
  assert.match(hero, /videoPlan\.showPlay \? activeSlide\.video\.label : 'Pausar video'/, '«Reproducir video» con el texto de la escena');
  assert.match(hero, /playVideo\(video\)\.catch\(/, '«Reproducir video» reproduce dentro del gesto si el autoplay se bloqueó o se pausó');
  assert.match(hero, /'Pausar video'/);
  assert.match(hero, /inlineVideoRef\.current\?\.pause\(\)/, '«Pausar video» pausa sólo el video, no la rotación');
});

test('Hero: un único ciclo de vida para el video de la escena activa, siempre silenciado al arrancar', async () => {
  // Fin de línea normalizado: con CRLF (checkout en Windows) el corte debe
  // abarcar el mismo efecto, no el resto del archivo.
  const hero = (await read('src/components/layout/Hero.jsx')).replace(/\r\n/g, '\n');
  const start = hero.indexOf('useLayoutEffect(() => {');
  const end = hero.indexOf('useEffect(() => {\n    const section');
  assert.ok(start !== -1 && end > start, 'el efecto del video se delimita en Hero.jsx');
  const effect = hero.slice(start, end);
  assert.match(effect, /startInlineVideo\(inlineVideoRef\.current, \{/);
  assert.doesNotMatch(effect, /\bsound:/, 'ningún arranque con sonido');
  assert.match(effect, /onSoundChange: \(value\) => dispatch\(\{ type: 'video-sound', session, value \}\)/, 'el rótulo sigue al elemento');
  for (const [option, type] of [
    ['onPlaying', 'video-playing'],
    ['onPaused', 'video-paused'],
    ['onBlocked', 'video-blocked'],
    ['onError', 'video-error'],
    ['onEnded', 'video-ended'],
    ['onStalled', 'video-stalled']
  ]) {
    assert.match(effect, new RegExp(`${option}: \\(\\) => dispatch\\(\\{ type: '${type}', session \\}\\)`), option);
  }
  assert.match(effect, /\[videoPlan\.mount, videoPlan\.session, activeVideoSrc\]/, 'el sonido no es dependencia: cambiarlo no reinicia el video');
  assert.doesNotMatch(effect, /videoPlan\.sound/);
  assert.equal((hero.match(/startInlineVideo\(/g) || []).length, 1);
});

test('heroPromoMedia: el video de la portada usa por defecto la fuente verificada del manifiesto firmado, nunca la URL del MP4', async () => {
  const media = await read('src/components/layout/heroPromoMedia.js');
  assert.match(media, /import \{ acquireVerifiedMedia \} from '\.\.\/\.\.\/security\/verifiedMedia\.js'/);
  assert.match(media, /acquire = acquireVerifiedMedia/);
  const inline = media.slice(media.indexOf('export function startInlineVideo'), media.indexOf('export function startDialogVideo'));
  assert.doesNotMatch(inline, /video\.src = src|setAttribute\('src', src\)/, 'sin respaldo con la URL cruda');
  assert.match(inline, /video\.src = result\.url/);
});

test('reproductor: el cierre no es position:fixed, para que useFocusTrap lo incluya en el ciclo de Tab', async () => {
  const css = await read('src/styles/hero.css');
  const close = css.match(/\.promo-video-close\{([^}]*)\}/);
  assert.ok(close, 'regla .promo-video-close');
  assert.match(close[1], /position:absolute/);
  assert.doesNotMatch(close[1], /position:fixed/, 'offsetParent null lo saca del ciclo de foco');
  assert.match(css, /\.promo-video\{[^}]*position:fixed/, 'el diálogo cubre la pantalla');
});
